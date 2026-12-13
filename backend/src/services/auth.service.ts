import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { AppError } from '../utils/apiResponse';

export class AuthService {
  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  private generateTokens(userId: string, email: string, role: string) {
    const accessToken = jwt.sign(
      { userId, email, role },
      env.JWT_ACCESS_SECRET,
      { expiresIn: env.JWT_ACCESS_EXPIRES_IN as any }
    );

    const refreshToken = jwt.sign(
      { userId },
      env.JWT_REFRESH_SECRET,
      { expiresIn: env.JWT_REFRESH_EXPIRES_IN as any }
    );

    return { accessToken, refreshToken };
  }

  async register(email: string, password: string, fullName?: string) {
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      throw new AppError('Email này đã được đăng ký tài khoản.', 400);
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        fullName,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        createdAt: true,
      },
    });

    const { accessToken, refreshToken } = this.generateTokens(user.id, user.email, user.role);

    // Lưu Refresh Token dưới dạng SHA-256 hash vào Database (thời hạn 7 ngày)
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await prisma.refreshToken.create({
      data: {
        tokenHash: this.hashToken(refreshToken),
        userId: user.id,
        expiresAt,
      },
    });

    return {
      user,
      accessToken,
      refreshToken,
    };
  }

  async login(email: string, password: string) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new AppError('Email hoặc mật khẩu không chính xác.', 401);
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      throw new AppError('Email hoặc mật khẩu không chính xác.', 401);
    }

    const { accessToken, refreshToken } = this.generateTokens(user.id, user.email, user.role);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await prisma.refreshToken.create({
      data: {
        tokenHash: this.hashToken(refreshToken),
        userId: user.id,
        expiresAt,
      },
    });

    return {
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      },
      accessToken,
      refreshToken,
    };
  }

  async refreshAccessToken(token: string) {
    if (!token) {
      throw new AppError('Refresh token không được để trống.', 400);
    }

    try {
      jwt.verify(token, env.JWT_REFRESH_SECRET);
    } catch {
      throw new AppError('Refresh token không hợp lệ hoặc đã hết hạn.', 401);
    }

    const tokenHash = this.hashToken(token);
    const savedToken = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!savedToken || savedToken.revokedAt !== null || savedToken.expiresAt < new Date()) {
      if (savedToken && savedToken.revokedAt === null && savedToken.expiresAt < new Date()) {
        await prisma.refreshToken.update({
          where: { id: savedToken.id },
          data: { revokedAt: new Date() },
        });
      }
      throw new AppError('Phiên đăng nhập đã hết hạn hoặc đã bị thu hồi, vui lòng đăng nhập lại.', 401);
    }

    const { accessToken } = this.generateTokens(
      savedToken.user.id,
      savedToken.user.email,
      savedToken.user.role
    );

    return { accessToken };
  }

  async logout(token: string) {
    if (token) {
      const tokenHash = this.hashToken(token);
      await prisma.refreshToken.updateMany({
        where: {
          tokenHash,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
        },
      });
    }
    return true;
  }

  async getCurrentUser(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            documents: true,
            conversations: true,
          },
        },
      },
    });

    if (!user) {
      throw new AppError('Không tìm thấy người dùng.', 404);
    }

    return user;
  }

  async updateProfile(userId: string, fullName: string) {
    const trimmedName = fullName.trim();
    if (!trimmedName) {
      throw new AppError('Họ và tên không được để trống.', 400);
    }
    if (trimmedName.length > 100) {
      throw new AppError('Họ và tên không được vượt quá 100 ký tự.', 400);
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: { fullName: trimmedName },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            documents: true,
            conversations: true,
          },
        },
      },
    });

    return updatedUser;
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppError('Không tìm thấy người dùng.', 404);
    }

    const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isMatch) {
      throw new AppError('Mật khẩu hiện tại không chính xác.', 400);
    }

    if (currentPassword === newPassword) {
      throw new AppError('Mật khẩu mới phải khác mật khẩu hiện tại.', 400);
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(newPassword, salt);

    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    return true;
  }
}

export const authService = new AuthService();
