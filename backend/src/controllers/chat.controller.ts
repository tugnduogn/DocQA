import { Request, Response, NextFunction } from 'express';
import { ragService } from '../services/rag.service';
import { sendSuccess, AppError } from '../utils/apiResponse';

export class ChatController {
  async createConversation(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { title, documentId, documentIds } = req.body;

      const conversation = await ragService.createConversation(
        userId,
        title,
        documentId,
        Array.isArray(documentIds) ? documentIds : undefined
      );
      return sendSuccess(res, conversation, 'Tạo cuộc trò chuyện thành công.', 201);
    } catch (error) {
      next(error);
    }
  }

  async getConversations(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const conversations = await ragService.getUserConversations(userId);
      return sendSuccess(res, conversations, 'Lấy danh sách cuộc trò chuyện thành công.');
    } catch (error) {
      next(error);
    }
  }

  async getConversationMessages(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { id } = req.params;

      const conversation = await ragService.getConversationMessages(userId, id);
      return sendSuccess(res, conversation, 'Lấy tin nhắn thành công.');
    } catch (error) {
      next(error);
    }
  }

  async deleteConversation(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { id } = req.params;

      await ragService.deleteConversation(userId, id);
      return sendSuccess(res, null, 'Xóa cuộc trò chuyện thành công.');
    } catch (error) {
      next(error);
    }
  }

  async attachDocuments(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { id } = req.params;
      const { documentId, documentIds } = req.body;

      const ids: string[] = [
        ...(Array.isArray(documentIds) ? documentIds : []),
        ...(typeof documentId === 'string' && documentId ? [documentId] : []),
      ];

      const documents = await ragService.attachDocumentsToConversation(userId, id, ids);
      return sendSuccess(res, documents, 'Đã thêm tài liệu vào cuộc trò chuyện.');
    } catch (error) {
      next(error);
    }
  }

  async detachDocument(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { id, documentId } = req.params;

      const documents = await ragService.detachDocumentFromConversation(userId, id, documentId);
      return sendSuccess(res, documents, 'Đã gỡ tài liệu khỏi cuộc trò chuyện.');
    } catch (error) {
      next(error);
    }
  }

  async sendMessage(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { id } = req.params;
      const { question } = req.body;

      if (!question || question.trim().length === 0) {
        throw new AppError('Câu hỏi không được để trống.', 400);
      }

      const result = await ragService.sendMessage(userId, id, question.trim());
      return sendSuccess(res, result, 'Gửi tin nhắn và phản hồi thành công.');
    } catch (error) {
      next(error);
    }
  }
}

export const chatController = new ChatController();
