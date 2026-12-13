import { Request, Response, NextFunction } from 'express';
import { documentService } from '../services/document.service';
import { sendSuccess, AppError } from '../utils/apiResponse';

export class DocumentController {
  async upload(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const file = req.file;
      const conversationId =
        typeof req.body?.conversationId === 'string' && req.body.conversationId.trim()
          ? req.body.conversationId.trim()
          : undefined;

      if (!file) {
        throw new AppError('Vui lòng đính kèm file tài liệu (PDF hoặc DOCX).', 400);
      }

      const document = await documentService.uploadDocument(userId, file, conversationId);
      return sendSuccess(
        res,
        document,
        'Tải lên tài liệu thành công. Hệ thống đang tiến hành xử lý ngầm.',
        202
      );
    } catch (error) {
      next(error);
    }
  }

  async getAll(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const documents = await documentService.getUserDocuments(userId);
      return sendSuccess(res, documents, 'Lấy danh sách tài liệu thành công.');
    } catch (error) {
      next(error);
    }
  }

  async getOne(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { id } = req.params;

      const document = await documentService.getDocumentById(userId, id);
      return sendSuccess(res, document, 'Lấy thông tin tài liệu thành công.');
    } catch (error) {
      next(error);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { id } = req.params;

      await documentService.deleteDocument(userId, id);
      return sendSuccess(res, null, 'Xóa tài liệu thành công.');
    } catch (error) {
      next(error);
    }
  }
}

export const documentController = new DocumentController();
