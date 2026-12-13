import { Worker, Job } from 'bullmq';
import crypto from 'crypto';
import { redisConnectionOptions } from '../config/redis';
import { DOCUMENT_QUEUE_NAME, DocumentJobData } from './document.queue';
import { prisma } from '../config/prisma';
import { TextExtractor } from '../utils/textExtractor';
import { RecursiveCharacterTextSplitter } from '../utils/textSplitter';
import { geminiService } from '../services/gemini.service';
import { DocumentStatus } from '@prisma/client';

/**
 * Hàm xử lý chính quá trình nạp và tạo vector cho tài liệu
 * Có thể được gọi bởi BullMQ Worker hoặc bởi Fallback ngầm
 */
export async function processDocumentJob(
  data: DocumentJobData,
  updateProgress?: (progress: number) => Promise<any>
) {
  const { documentId, filePath, fileType } = data;
  console.log(`[Document Pipeline] Bắt đầu xử lý Document: ${documentId} (${filePath})`);

  try {
    // 1. Cập nhật trạng thái thành PROCESSING
    await prisma.document.update({
      where: { id: documentId },
      data: { status: DocumentStatus.PROCESSING },
    });

    // 2. Trích xuất nội dung văn bản từ file (PDF hoặc DOCX)
    console.log(`[Document Pipeline] Đang trích xuất nội dung file ${fileType}...`);
    const extracted = await TextExtractor.extract(filePath, fileType);

    if (!extracted.fullText || extracted.fullText.trim().length === 0) {
      throw new Error('Tài liệu không có nội dung chữ hoặc không thể trích xuất.');
    }

    // 3. Chia nhỏ văn bản thành các Chunk (Chunking)
    console.log(`[Document Pipeline] Đang chia nhỏ văn bản (Chunking)...`);
    const splitter = new RecursiveCharacterTextSplitter({
      chunkSize: 800,
      chunkOverlap: 150,
    });
    const chunks = splitter.splitPages(extracted.pages);

    if (chunks.length === 0) {
      throw new Error('Không tạo được đoạn văn bản (chunk) nào từ tài liệu.');
    }

    console.log(`[Document Pipeline] Đã tạo ${chunks.length} chunks. Đang tạo Vector Embeddings qua Gemini...`);

    // 4. Tạo Embedding và lưu vào cơ sở dữ liệu PostgreSQL (pgvector)
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const embedding = await geminiService.generateEmbedding(chunk.content);
      const vectorString = `[${embedding.join(',')}]`;
      const chunkId = crypto.randomUUID();
      const metadataJson = JSON.stringify({
        ...(chunk.metadata || {}),
        fileType,
      });

      // Lưu trực tiếp vào bảng document_chunks với tên cột chuẩn hóa
      await prisma.$executeRaw`
        INSERT INTO "document_chunks" (
          "chunk_id",
          "document_id",
          "content",
          "embedding",
          "chunk_index",
          "token_count",
          "page_number",
          "metadata",
          "created_at"
        ) VALUES (
          ${chunkId},
          ${documentId},
          ${chunk.content},
          ${vectorString}::vector,
          ${chunk.chunkIndex},
          ${chunk.tokenCount},
          ${chunk.pageNumber ?? null},
          ${metadataJson}::jsonb,
          NOW()
        )
      `;

      // Cập nhật tiến độ xử lý nếu có
      if (updateProgress) {
        const progress = Math.round(((i + 1) / chunks.length) * 100);
        await updateProgress(progress);
      }
    }

    // 5. Cập nhật trạng thái Document hoàn thành (COMPLETED)
    await prisma.document.update({
      where: { id: documentId },
      data: {
        status: DocumentStatus.COMPLETED,
        totalChunks: chunks.length,
      },
    });

    console.log(`[Document Pipeline] Xử lý tài liệu ${documentId} thành công với ${chunks.length} chunks.`);
  } catch (error: any) {
    console.error(`[Document Pipeline] Lỗi khi xử lý tài liệu ${documentId}:`, error.message);

    await prisma.document.update({
      where: { id: documentId },
      data: {
        status: DocumentStatus.FAILED,
        errorMessage: error.message || 'Lỗi không xác định khi xử lý tài liệu.',
      },
    });

    throw error;
  }
}

export const initDocumentWorker = () => {
  try {
    const worker = new Worker<DocumentJobData>(
      DOCUMENT_QUEUE_NAME,
      async (job: Job<DocumentJobData>) => {
        await processDocumentJob(job.data, (p) => job.updateProgress(p));
      },
      {
        connection: redisConnectionOptions,
        concurrency: 2,
      }
    );

    worker.on('failed', (job, err) => {
      console.error(`[BullMQ Worker] Job ${job?.id} thất bại:`, err.message);
    });

    return worker;
  } catch (err: any) {
    console.warn(`[BullMQ Worker] Không thể khởi tạo BullMQ Worker:`, err.message);
    return null;
  }
};
