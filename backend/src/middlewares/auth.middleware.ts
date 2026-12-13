import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../utils/apiResponse';
import { AuthUser } from '../types/express';

interface JwtPayload {
  userId: string;
  email: string;
  role: string;
}

export const authenticate = (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Vui lòng đăng nhập để thực hiện hành động này.', 401);
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      throw new AppError('Token không hợp lệ.', 401);
    }

    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as JwtPayload;

    req.user = {
      id: decoded.userId,
      email: decoded.email,
      role: decoded.role as any,
    };

    next();
  } catch (error: any) {
    if (error.name === 'TokenExpiredError') {
      return next(new AppError('Phiên đăng nhập đã hết hạn, vui lòng làm mới token.', 401));
    }
    if (error.name === 'JsonWebTokenError') {
      return next(new AppError('Token không hợp lệ.', 401));
    }
    next(error);
  }
};
