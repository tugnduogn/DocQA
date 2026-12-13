import { Router } from 'express';
import authRoutes from './auth.routes';
import documentRoutes from './document.routes';
import chatRoutes from './chat.routes';

const router = Router();

router.get('/health', (req, res) => {
  res.status(200).json({
    status: 'UP',
    message: 'DocQA Backend API is running smoothly.',
    timestamp: new Date().toISOString(),
  });
});

router.use('/auth', authRoutes);
router.use('/documents', documentRoutes);
router.use('/chat', chatRoutes);

export default router;
