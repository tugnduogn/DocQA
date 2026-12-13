import { Router } from 'express';
import { chatController } from '../controllers/chat.controller';
import { authenticate } from '../middlewares/auth.middleware';

const router = Router();

// Tất cả các routes chat đều yêu cầu xác thực
router.use(authenticate);

router.post('/conversations', chatController.createConversation);
router.get('/conversations', chatController.getConversations);
router.get('/conversations/:id', chatController.getConversationMessages);
router.delete('/conversations/:id', chatController.deleteConversation);
router.post('/conversations/:id/documents', chatController.attachDocuments);
router.delete('/conversations/:id/documents/:documentId', chatController.detachDocument);
router.post('/conversations/:id/messages', chatController.sendMessage);

export default router;
