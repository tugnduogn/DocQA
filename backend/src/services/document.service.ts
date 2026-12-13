import fs from 'fs';
import path from 'path';
import { prisma } from '../config/prisma';
import { documentQueue } from '../queues/document.queue';
import { processDocumentJob } from '../queues/document.worker';
import { AppError } from '../utils/apiResponse';
import { DocumentStatus } from '@prisma/client';

export class DocumentService {
  async uploadDocument(userId: string, file: Express.Multer.File, conversationId?: string) {
    if (!file) {
      throw new AppError('Vui lòng chọn file để tải lên.', 400);
    }

    if (conversationId) {
      const conversation = await prisma.conversation.findFirst({
        where: { id: conversationId, userId },
      });
      if (!conversation) {
        if (fs.existsSync(file.path)) {
          try {
            fs.unlinkSync(file.path);
          } catch {}
        }
        throw new AppError('Không tìm thấy cuộc trò chuyện hoặc bạn không có quyền truy cập.', 404);
      }
    }

    const fileType = path.extname(file.originalname).toLowerCase().replace('.', '');
    const title = path.basename(file.originalname, path.extname(file.originalname));

    // 1. Tạo bản ghi Document trong CSDL với trạng thái PENDING (và gắn vào cuộc trò chuyện nếu có)
    const document = await prisma.$transaction(async (tx) => {
      const createdDoc = await tx.document.create({
        data: {
          userId,
          title,
          fileName: file.originalname,
          fileSize: file.size,
          fileType,
          filePath: file.path,
          status: DocumentStatus.PENDING,
        },
      });

      if (conversationId) {
        await tx.conversationDocument.create({
          data: {
            conversationId,
            documentId: createdDoc.id,
          },
        });
        await tx.conversation.update({
          where: { id: conversationId },
          data: { updatedAt: new Date() },
        });
      }

      return createdDoc;
    });

    // 2. Đưa tác vụ xử lý vào Hàng đợi BullMQ (hoặc Fallback ngầm nếu Redis lỗi)
    const jobPayload = {
      documentId: document.id,
      filePath: file.path,
      fileType,
    };

    try {
      // Đặt timeout 2.5 giây cho việc kết nối và đẩy job vào Redis
      const enqueueTask = documentQueue.add('process-document', jobPayload);
      const timeoutTask = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Redis connection timeout')), 2500)
      );

      await Promise.race([enqueueTask, timeoutTask]);
      console.log(`[Queue] Đã đẩy tác vụ tài liệu ${document.id} vào BullMQ thành công.`);
    } catch (queueErr: any) {
      console.warn(
        `⚠️ [Queue] Redis BullMQ chưa sẵn sàng (${queueErr.message}). Tự động kích hoạt cơ chế xử lý ngầm (Background Fallback)...`
      );

      // Chạy ngầm lập tức mà không làm treo hay gián đoạn API
      setImmediate(async () => {
        try {
          await processDocumentJob(jobPayload);
        } catch (err: any) {
          console.error('[Fallback] Lỗi khi xử lý ngầm tài liệu:', err.message);
        }
      });
    }

    return document;
  }

  async getUserDocuments(userId: string) {
    return prisma.document.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        fileName: true,
        fileSize: true,
        fileType: true,
        status: true,
        errorMessage: true,
        totalChunks: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async getDocumentById(userId: string, documentId: string) {
    const document = await prisma.document.findFirst({
      where: { id: documentId, userId },
      include: {
        _count: {
          select: { chunks: true },
        },
      },
    });

    if (!document) {
      throw new AppError('Không tìm thấy tài liệu hoặc bạn không có quyền truy cập.', 404);
    }

    return document;
  }

  async deleteDocument(userId: string, documentId: string) {
    const document = await prisma.document.findFirst({
      where: { id: documentId, userId },
    });

    if (!document) {
      throw new AppError('Không tìm thấy tài liệu.', 404);
    }

    // Xóa file vật lý trên đĩa
    if (fs.existsSync(document.filePath)) {
      try {
        fs.unlinkSync(document.filePath);
      } catch (err) {
        console.error('Không thể xóa file vật lý:', err);
      }
    }

    // Xóa trong CSDL (các DocumentChunk sẽ tự động bị xóa nhờ quan hệ CASCADE)
    await prisma.document.delete({
      where: { id: documentId },
    });

    return true;
  }
}

export const documentService = new DocumentService();
