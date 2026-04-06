import { PrismaClient } from '@prisma/client';
import { Redis } from 'ioredis';
import { env } from '../../config/index.js';
import { providers } from '../../providers/index.js';

const NAMES = [
  '星光', '月色', '晨曦', '暖阳', '微风', '清露', '花语', '云朵',
  '彩虹', '萤火', '涟漪', '飞鸟', '雪花', '蝴蝶', '海浪', '夕照',
];

function randomNickname(): string {
  const adj = NAMES[Math.floor(Math.random() * NAMES.length)];
  const num = Math.floor(Math.random() * 9000) + 1000;
  return `${adj}${num}`;
}

function generateCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export class AuthService {
  constructor(
    private prisma: PrismaClient,
    private redis: Redis,
  ) {}

  /** Send SMS verification code */
  async sendVerificationCode(phone: string): Promise<void> {
    const code = generateCode();
    const key = `sms:code:${phone}`;

    // Rate limit: 1 code per 60 seconds
    const ttl = await this.redis.ttl(key);
    if (ttl > env.SMS_CODE_TTL - 60) {
      throw new Error('Please wait before requesting another code');
    }

    await this.redis.setex(key, env.SMS_CODE_TTL, code);

    const sms = await providers.sms();
    await sms.sendVerificationCode(phone, code);
  }

  /** Verify code and return/create user + JWT */
  async verifyCode(phone: string, code: string): Promise<{ user: { id: string; phone: string; nickname: string; role: string }; accessToken: string }> {
    const key = `sms:code:${phone}`;
    const stored = await this.redis.get(key);

    if (!stored || stored !== code) {
      throw new Error('Invalid or expired verification code');
    }

    // Code is valid — delete it
    await this.redis.del(key);

    // Find or create user
    let user = await this.prisma.user.findUnique({ where: { phone } });
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          phone,
          nickname: randomNickname(),
        },
      });
    }

    // Block banned users from logging in
    if (user.bannedAt) {
      throw new Error('Account has been suspended');
    }

    // Generate JWT (done by route handler using fastify-jwt)
    return {
      user: { id: user.id, phone: user.phone, nickname: user.nickname, role: user.role },
      accessToken: '', // Filled by route handler
    };
  }
}
