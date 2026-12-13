import { Prisma, MessageRole, DocumentStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { geminiService } from './gemini.service';
import { AppError } from '../utils/apiResponse';

export interface RetrievedChunk {
  id: string;
  content: string;
  pageNumber: number | null;
  chunkIndex: number;
  documentTitle: string;
  similarity: number;
}

export interface FormattedSourceCitation {
  id?: string;
  chunkId: string;
  documentTitle: string;
  pageNumber: number | null;
  content: string;
  similarity: number;
}

const conversationDocumentSelect = {
  id: true,
  title: true,
  fileName: true,
  fileType: true,
  fileSize: true,
  status: true,
  errorMessage: true,
  totalChunks: true,
} as const;

export class RagService {
  private extractConversationDocuments(conversation: {
    document?: any | null;
    conversationDocuments?: { document: any }[];
  }) {
    const docs = (conversation.conversationDocuments || []).map((cd) => cd.document);
    if (conversation.document && !docs.some((d) => d.id === conversation.document.id)) {
      docs.unshift(conversation.document);
    }
    return docs;
  }

  /**
   * Tìm kiếm các đoạn văn bản tương đồng nhất với câu hỏi trong phạm vi tài liệu thuộc cuộc trò chuyện
   */
  async retrieveRelevantChunks(
    userId: string,
    query: string,
    conversationId: string,
    legacyDocumentId?: string | null,
    topK = 4
  ): Promise<RetrievedChunk[]> {
    // 1. Chuyển câu hỏi của người dùng thành Vector Embedding
    const queryEmbedding = await geminiService.generateEmbedding(query);
    const vectorString = `[${queryEmbedding.join(',')}]`;

    // 2. Truy vấn Cosine Similarity chỉ trong các tài liệu đã gắn vào cuộc trò chuyện này
    const chunks = await prisma.$queryRaw<RetrievedChunk[]>`
      SELECT 
        dc.chunk_id AS "id",
        dc.content,
        dc.page_number AS "pageNumber",
        dc.chunk_index AS "chunkIndex",
        d.title AS "documentTitle",
        1 - (dc.embedding <=> ${vectorString}::vector) AS similarity
      FROM document_chunks dc
      JOIN documents d ON d.document_id = dc.document_id
      WHERE d.user_id = ${userId}
        AND d.status = 'COMPLETED'
        AND (
          EXISTS (
            SELECT 1
            FROM conversation_documents cd
            WHERE cd.conversation_id = ${conversationId}
              AND cd.document_id = d.document_id
          )
          ${legacyDocumentId ? Prisma.sql`OR d.document_id = ${legacyDocumentId}` : Prisma.empty}
        )
      ORDER BY dc.embedding <=> ${vectorString}::vector
      LIMIT ${topK};
    `;

    return chunks;
  }

  /**
   * Tạo cuộc trò chuyện mới (có thể gắn sẵn 1 hoặc nhiều tài liệu)
   */
  async createConversation(
    userId: string,
    title?: string,
    documentId?: string,
    documentIds?: string[]
  ) {
    const uniqueDocIds = Array.from(
      new Set([...(documentIds || []), ...(documentId ? [documentId] : [])].filter(Boolean))
    );

    if (uniqueDocIds.length > 0) {
      const docs = await prisma.document.findMany({
        where: { id: { in: uniqueDocIds }, userId },
        select: { id: true },
      });
      if (docs.length !== uniqueDocIds.length) {
        throw new AppError('Tài liệu không tồn tại hoặc bạn không có quyền truy cập.', 404);
      }
    }

    const conversation = await prisma.conversation.create({
      data: {
        userId,
        title: title || 'Cuộc trò chuyện mới',
        documentId: uniqueDocIds.length === 1 ? uniqueDocIds[0] : null,
        conversationDocuments:
          uniqueDocIds.length > 0
            ? {
                create: uniqueDocIds.map((docId) => ({
                  documentId: docId,
                })),
              }
            : undefined,
      },
      include: {
        document: {
          select: conversationDocumentSelect,
        },
        conversationDocuments: {
          orderBy: { addedAt: 'asc' },
          include: {
            document: {
              select: conversationDocumentSelect,
            },
          },
        },
      },
    });

    const { conversationDocuments, ...rest } = conversation;
    return {
      ...rest,
      documents: this.extractConversationDocuments(conversation),
    };
  }

  /**
   * Lấy danh sách các cuộc trò chuyện của user
   */
  async getUserConversations(userId: string) {
    const conversations = await prisma.conversation.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      include: {
        document: {
          select: conversationDocumentSelect,
        },
        conversationDocuments: {
          orderBy: { addedAt: 'asc' },
          include: {
            document: {
              select: conversationDocumentSelect,
            },
          },
        },
        _count: {
          select: { messages: true },
        },
      },
    });

    return conversations.map((conv) => {
      const { conversationDocuments, ...rest } = conv;
      return {
        ...rest,
        documents: this.extractConversationDocuments(conv),
      };
    });
  }

  /**
   * Lấy chi tiết cuộc trò chuyện và toàn bộ lịch sử tin nhắn kèm nguồn trích dẫn từ bảng message_sources
   */
  async getConversationMessages(userId: string, conversationId: string) {
    const conversation = await prisma.conversation.findFirst({
      where: { id: conversationId, userId },
      include: {
        document: {
          select: conversationDocumentSelect,
        },
        conversationDocuments: {
          orderBy: { addedAt: 'asc' },
          include: {
            document: {
              select: conversationDocumentSelect,
            },
          },
        },
        messages: {
          orderBy: { createdAt: 'asc' },
          include: {
            sources: {
              orderBy: { similarity: 'desc' },
              include: {
                chunk: {
                  select: {
                    id: true,
                    content: true,
                    pageNumber: true,
                    document: {
                      select: { title: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!conversation) {
      throw new AppError('Không tìm thấy cuộc trò chuyện.', 404);
    }

    const { conversationDocuments, ...rest } = conversation;

    return {
      ...rest,
      documents: this.extractConversationDocuments(conversation),
      messages: conversation.messages.map((msg) => ({
        id: msg.id,
        conversationId: msg.conversationId,
        role: msg.role,
        content: msg.content,
        createdAt: msg.createdAt,
        sources: msg.sources.map((src): FormattedSourceCitation => ({
          id: src.id,
          chunkId: src.chunkId,
          documentTitle: src.chunk.document.title,
          pageNumber: src.chunk.pageNumber,
          content: src.chunk.content,
          similarity: Number(src.similarity.toFixed(4)),
        })),
      })),
    };
  }

  /**
   * Thêm một hoặc nhiều tài liệu từ thư viện vào cuộc trò chuyện
   */
  async attachDocumentsToConversation(
    userId: string,
    conversationId: string,
    documentIds: string[]
  ) {
    const uniqueDocIds = Array.from(new Set(documentIds.filter(Boolean)));
    if (uniqueDocIds.length === 0) {
      throw new AppError('Vui lòng chọn ít nhất một tài liệu để thêm vào cuộc trò chuyện.', 400);
    }

    const conversation = await prisma.conversation.findFirst({
      where: { id: conversationId, userId },
    });
    if (!conversation) {
      throw new AppError('Không tìm thấy cuộc trò chuyện.', 404);
    }

    const docs = await prisma.document.findMany({
      where: { id: { in: uniqueDocIds }, userId },
      select: { id: true },
    });
    if (docs.length !== uniqueDocIds.length) {
      throw new AppError('Có tài liệu không tồn tại hoặc bạn không có quyền truy cập.', 404);
    }

    await prisma.conversationDocument.createMany({
      data: uniqueDocIds.map((documentId) => ({
        conversationId,
        documentId,
      })),
      skipDuplicates: true,
    });

    await prisma.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    });

    const updated = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        document: { select: conversationDocumentSelect },
        conversationDocuments: {
          orderBy: { addedAt: 'asc' },
          include: { document: { select: conversationDocumentSelect } },
        },
      },
    });

    return updated ? this.extractConversationDocuments(updated) : [];
  }

  /**
   * Gỡ tài liệu khỏi cuộc trò chuyện (không xóa tài liệu gốc khỏi thư viện)
   */
  async detachDocumentFromConversation(
    userId: string,
    conversationId: string,
    documentId: string
  ) {
    const conversation = await prisma.conversation.findFirst({
      where: { id: conversationId, userId },
    });
    if (!conversation) {
      throw new AppError('Không tìm thấy cuộc trò chuyện.', 404);
    }

    await prisma.$transaction(async (tx) => {
      await tx.conversationDocument.deleteMany({
        where: { conversationId, documentId },
      });

      await tx.conversation.update({
        where: { id: conversationId },
        data: {
          ...(conversation.documentId === documentId ? { documentId: null } : {}),
          updatedAt: new Date(),
        },
      });
    });

    const updated = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        document: { select: conversationDocumentSelect },
        conversationDocuments: {
          orderBy: { addedAt: 'asc' },
          include: { document: { select: conversationDocumentSelect } },
        },
      },
    });

    return updated ? this.extractConversationDocuments(updated) : [];
  }

  /**
   * Xóa một cuộc trò chuyện
   */
  async deleteConversation(userId: string, conversationId: string) {
    const conversation = await prisma.conversation.findFirst({
      where: { id: conversationId, userId },
    });

    if (!conversation) {
      throw new AppError('Không tìm thấy cuộc trò chuyện.', 404);
    }

    await prisma.conversation.delete({
      where: { id: conversationId },
    });

    return true;
  }

  /**
   * Gửi tin nhắn và nhận câu trả lời RAG (Normal Response)
   */
  async sendMessage(userId: string, conversationId: string, question: string) {
    const conversation = await prisma.conversation.findFirst({
      where: { id: conversationId, userId },
      include: {
        document: {
          select: { id: true, status: true },
        },
        conversationDocuments: {
          include: {
            document: {
              select: { id: true, status: true },
            },
          },
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 6, // Lấy tối đa 6 tin nhắn gần nhất làm context lịch sử
        },
      },
    });

    if (!conversation) {
      throw new AppError('Không tìm thấy cuộc trò chuyện.', 404);
    }

    const attachedDocs = this.extractConversationDocuments(conversation);
    if (attachedDocs.length === 0) {
      throw new AppError(
        'Cuộc trò chuyện này chưa có tài liệu nào. Vui lòng tải lên hoặc thêm tài liệu vào cuộc trò chuyện trước khi đặt câu hỏi.',
        400
      );
    }

    const hasReadyDoc = attachedDocs.some((doc) => doc.status === DocumentStatus.COMPLETED);
    if (!hasReadyDoc) {
      const hasProcessingDoc = attachedDocs.some(
        (doc) => doc.status === DocumentStatus.PENDING || doc.status === DocumentStatus.PROCESSING
      );
      if (hasProcessingDoc) {
        throw new AppError(
          'Tài liệu trong cuộc trò chuyện này đang được xử lý. Vui lòng đợi hoàn tất rồi thử lại.',
          400
        );
      }
      throw new AppError(
        'Tài liệu trong cuộc trò chuyện này xử lý thất bại. Vui lòng tải lại hoặc thêm tài liệu khác.',
        400
      );
    }

    // 1. Lưu tin nhắn của người dùng vào bảng messages
    const userMessage = await prisma.message.create({
      data: {
        conversationId,
        role: MessageRole.USER,
        content: question,
      },
    });

    // 2. Tìm kiếm các đoạn tài liệu liên quan nhất (chỉ trong tài liệu thuộc cuộc trò chuyện này)
    const relevantChunks = await this.retrieveRelevantChunks(
      userId,
      question,
      conversationId,
      conversation.documentId,
      4
    );

    // 3. Chuẩn bị ngữ cảnh (Context) ghép vào prompt
    const contextText = relevantChunks
      .map(
        (chunk, idx) =>
          `[Trích dẫn ${idx + 1} - Tài liệu: ${chunk.documentTitle}${
            chunk.pageNumber ? `, Trang: ${chunk.pageNumber}` : ''
          }]:\n"${chunk.content}"`
      )
      .join('\n\n');

    // 4. Định dạng lịch sử trò chuyện
    const chatHistory = conversation.messages
      .reverse()
      .map((msg) => ({
        role: (msg.role === MessageRole.USER ? 'user' : 'model') as 'user' | 'model',
        parts: msg.content,
      }));

    // 5. Gọi LLM sinh câu trả lời
    const answer = await geminiService.generateRagAnswer(question, contextText, chatHistory);

    // 6. Lưu câu trả lời của trợ lý vào bảng messages và tạo các bản ghi liên kết trong message_sources
    const createdAssistantMessage = await prisma.message.create({
      data: {
        conversationId,
        role: MessageRole.ASSISTANT,
        content: answer,
        sources: {
          create: relevantChunks.map((chunk) => ({
            chunkId: chunk.id,
            similarity: Number(chunk.similarity.toFixed(4)),
          })),
        },
      },
      include: {
        sources: true,
      },
    });

    // Chuẩn hóa dữ liệu nguồn trích dẫn trả về cho Frontend
    const formattedSources: FormattedSourceCitation[] = relevantChunks.map((chunk) => {
      const savedSource = createdAssistantMessage.sources.find((s) => s.chunkId === chunk.id);
      return {
        id: savedSource?.id,
        chunkId: chunk.id,
        documentTitle: chunk.documentTitle,
        pageNumber: chunk.pageNumber,
        content: chunk.content,
        similarity: Number(chunk.similarity.toFixed(4)),
      };
    });

    // 7. Tự động cập nhật tiêu đề cuộc trò chuyện nếu là tin nhắn đầu tiên
    if (conversation.title === 'Cuộc trò chuyện mới') {
      const autoTitle = question.slice(0, 40) + (question.length > 40 ? '...' : '');
      await prisma.conversation.update({
        where: { id: conversationId },
        data: { title: autoTitle, updatedAt: new Date() },
      });
    } else {
      await prisma.conversation.update({
        where: { id: conversationId },
        data: { updatedAt: new Date() },
      });
    }

    return {
      userMessage: {
        ...userMessage,
        sources: [],
      },
      assistantMessage: {
        id: createdAssistantMessage.id,
        conversationId: createdAssistantMessage.conversationId,
        role: createdAssistantMessage.role,
        content: createdAssistantMessage.content,
        createdAt: createdAssistantMessage.createdAt,
        sources: formattedSources,
      },
    };
  }
}

export const ragService = new RagService();
