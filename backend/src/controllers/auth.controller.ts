import { Request, Response, NextFunction } from 'express';
import { authService } from '../services/auth.service';
import { sendSuccess, AppError } from '../utils/apiResponse';

export class AuthController {
  async register(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password, fullName } = req.body;

      if (!email || !password) {
        throw new AppError('Email và mật khẩu là bắt buộc.', 400);
      }

      if (password.length < 6) {
        throw new AppError('Mật khẩu phải có ít nhất 6 ký tự.', 400);
      }

      const result = await authService.register(email, password, fullName);
      return sendSuccess(res, result, 'Đăng ký tài khoản thành công.', 201);
    } catch (error) {
      next(error);
    }
  }

  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        throw new AppError('Vui lòng cung cấp email và mật khẩu.', 400);
      }

      const result = await authService.login(email, password);
      return sendSuccess(res, result, 'Đăng nhập thành công.');
    } catch (error) {
      next(error);
    }
  }

  async refreshToken(req: Request, res: Response, next: NextFunction) {
    try {
      const { refreshToken } = req.body;

      if (!refreshToken) {
        throw new AppError('Refresh token là bắt buộc.', 400);
      }

      const result = await authService.refreshAccessToken(refreshToken);
      return sendSuccess(res, result, 'Cấp mới access token thành công.');
    } catch (error) {
      next(error);
    }
  }

  async logout(req: Request, res: Response, next: NextFunction) {
    try {
      const { refreshToken } = req.body;
      if (refreshToken) {
        await authService.logout(refreshToken);
      }
      return sendSuccess(res, null, 'Đăng xuất thành công.');
    } catch (error) {
      next(error);
    }
  }

  async getMe(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const user = await authService.getCurrentUser(userId);
      return sendSuccess(res, user, 'Lấy thông tin người dùng thành công.');
    } catch (error) {
      next(error);
    }
  }

  async updateProfile(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { fullName } = req.body;

      if (typeof fullName !== 'string') {
        throw new AppError('Họ và tên không hợp lệ.', 400);
      }

      const user = await authService.updateProfile(userId, fullName);
      return sendSuccess(res, user, 'Cập nhật thông tin tài khoản thành công.');
    } catch (error) {
      next(error);
    }
  }

  async changePassword(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { currentPassword, newPassword } = req.body;

      if (!currentPassword || !newPassword) {
        throw new AppError('Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới.', 400);
      }

      if (typeof newPassword !== 'string' || newPassword.length < 6) {
        throw new AppError('Mật khẩu mới phải có ít nhất 6 ký tự.', 400);
      }

      await authService.changePassword(userId, currentPassword, newPassword);
      return sendSuccess(res, null, 'Đổi mật khẩu thành công.');
    } catch (error) {
      next(error);
    }
  }
}

export const authController = new AuthController();
