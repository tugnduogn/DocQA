import { Request, Response, NextFunction } from 'express';
import { AppError, sendError } from '../utils/apiResponse';

export const errorHandler = (
  err: Error | AppError,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
) => {
  console.error('💥 Error caught in middleware:', err);

  if (err instanceof AppError) {
    return sendError(res, err.message, err.statusCode, err.details);
  }

  return sendError(res, 'Lỗi máy chủ nội bộ (Internal Server Error)', 500, {
    error: process.env.NODE_ENV === 'development' ? err.message : undefined,
  });
};
