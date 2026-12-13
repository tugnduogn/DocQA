import { createApp } from './app';
import { env } from './config/env';
import { initDocumentWorker } from './queues/document.worker';
import { prisma } from './config/prisma';

const app = createApp();

const startServer = async () => {
  try {
    // 1. Khởi động Worker chạy ngầm xử lý tài liệu (BullMQ)
    console.log('🔄 Đang khởi tạo BullMQ Worker xử lý tài liệu...');
    const worker = initDocumentWorker();

    // 2. Khởi động Express HTTP Server
    const server = app.listen(env.PORT, () => {
      console.log(`===============================================`);
      console.log(`🚀 DocQA Backend Server đang chạy tại:`);
      console.log(`👉 Local: http://localhost:${env.PORT}`);
      console.log(`👉 API Health: http://localhost:${env.PORT}/api/v1/health`);
      console.log(`👉 Môi trường: ${env.NODE_ENV}`);
      console.log(`===============================================`);
    });

    // 3. Xử lý tắt ứng dụng an toàn (Graceful Shutdown)
    const shutdown = async (signal: string) => {
      console.log(`\nNhận tín hiệu ${signal}. Đang đóng các kết nối...`);
      if (worker) await worker.close();
      await prisma.$disconnect();
      server.close(() => {
        console.log('✅ Máy chủ đã dừng an toàn.');
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    console.error('❌ Lỗi khi khởi động Server:', error);
    process.exit(1);
  }
};

startServer();
