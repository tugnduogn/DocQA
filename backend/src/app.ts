import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import path from 'path';
import routes from './routes';
import { errorHandler } from './middlewares/error.middleware';
import { env } from './config/env';

export const createApp = (): Express => {
  const app = express();

  // 1. Cấu hình bảo mật & CORS
  app.use(
    cors({
      origin: '*', // Trong môi trường production có thể thay bằng domain frontend
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  // 2. Parser Middleware
  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true, limit: '25mb' }));

  // 3. Static files (nếu cần truy xuất file upload)
  app.use('/uploads', express.static(path.resolve(process.cwd(), env.UPLOAD_DIR)));

  // 4. API Routes
  app.use('/api/v1', routes);

  // 5. Xử lý Route 404
  app.use((req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      message: `Đường dẫn ${req.method} ${req.originalUrl} không tồn tại trên hệ thống.`,
    });
  });

  // 6. Global Error Handling Middleware
  app.use(errorHandler);

  return app;
};
