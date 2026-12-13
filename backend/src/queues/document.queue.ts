import { Queue } from 'bullmq';
import { redisConnectionOptions } from '../config/redis';

export interface DocumentJobData {
  documentId: string;
  filePath: string;
  fileType: string;
}

export const DOCUMENT_QUEUE_NAME = 'document-processing';

export const documentQueue = new Queue<DocumentJobData>(DOCUMENT_QUEUE_NAME, {
  connection: redisConnectionOptions,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 5000,
    },
    removeOnComplete: true,
    removeOnFail: false,
  },
});
