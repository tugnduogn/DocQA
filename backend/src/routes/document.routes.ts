import { Router } from 'express';
import { documentController } from '../controllers/document.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { uploadMiddleware } from '../middlewares/upload.middleware';

const router = Router();

// Tất cả các routes tài liệu đều yêu cầu đăng nhập
router.use(authenticate);

router.post('/upload', uploadMiddleware.single('file'), documentController.upload);
router.get('/', documentController.getAll);
router.get('/:id', documentController.getOne);
router.delete('/:id', documentController.delete);

export default router;
