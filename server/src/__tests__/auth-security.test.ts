import { describe, it, expect, beforeAll, vi } from 'vitest';

// Set required env vars before importing
beforeAll(() => {
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
  process.env.JWT_SECRET = 'test-jwt-secret-minimum-16-chars';
  process.env.EVIDENCE_ENCRYPTION_KEY = Buffer.from('a'.repeat(32)).toString('base64');
  process.env.FEATURE_SOS = 'false';
  process.env.FEATURE_MATERIAL_HELP = 'true';
  process.env.FEATURE_COMPANION = 'true';
});

/**
 * Security tests for authentication and ban enforcement.
 *
 * These tests verify:
 * 1. Banned users cannot log in via SMS verification
 * 2. Banned users' existing JWTs are rejected by middleware
 */
describe('Auth Security — Ban Enforcement', () => {
  describe('AuthService.verifyCode — rejects banned users', () => {
    it('allows login for normal user', async () => {
      const { AuthService } = await import('../modules/auth/service.js');

      const mockUser = {
        id: 'user-1',
        phone: '13800000001',
        nickname: '星光1234',
        role: 'USER',
        bannedAt: null, // not banned
      };

      const mockPrisma = {
        user: {
          findUnique: vi.fn().mockResolvedValue(mockUser),
          create: vi.fn(),
        },
      } as any;

      const mockRedis = {
        get: vi.fn().mockResolvedValue('123456'),  // stored code matches
        del: vi.fn().mockResolvedValue(1),
      } as any;

      const service = new AuthService(mockPrisma, mockRedis);
      const result = await service.verifyCode('13800000001', '123456');

      expect(result.user.id).toBe('user-1');
    });

    it('rejects login for banned user', async () => {
      const { AuthService } = await import('../modules/auth/service.js');

      const bannedUser = {
        id: 'user-banned',
        phone: '13800000002',
        nickname: '测试用户',
        role: 'USER',
        bannedAt: new Date('2026-01-01'), // banned
        bannedReason: 'Harassment',
      };

      const mockPrisma = {
        user: {
          findUnique: vi.fn().mockResolvedValue(bannedUser),
        },
      } as any;

      const mockRedis = {
        get: vi.fn().mockResolvedValue('654321'),
        del: vi.fn().mockResolvedValue(1),
      } as any;

      const service = new AuthService(mockPrisma, mockRedis);

      // Correct code, but banned — should throw
      await expect(
        service.verifyCode('13800000002', '654321')
      ).rejects.toThrow('Account has been suspended');
    });

    it('rejects login with wrong verification code', async () => {
      const { AuthService } = await import('../modules/auth/service.js');

      const mockPrisma = {} as any;
      const mockRedis = {
        get: vi.fn().mockResolvedValue('123456'),  // real code is 123456
      } as any;

      const service = new AuthService(mockPrisma, mockRedis);

      await expect(
        service.verifyCode('13800000003', '000000')  // wrong code
      ).rejects.toThrow('Invalid or expired verification code');
    });
  });

  describe('authenticate middleware — blocks banned users with valid JWT', () => {
    it('blocks request from banned user even with valid JWT', async () => {
      const { authenticate } = await import('../middleware/auth.js');

      let sentStatus = 0;
      let sentBody: any = null;

      const mockRequest = {
        jwtVerify: vi.fn().mockResolvedValue(undefined),
        user: { id: 'user-banned', phone: '13800000002', role: 'USER' },
        server: {
          prisma: {
            user: {
              findUnique: vi.fn().mockResolvedValue({ bannedAt: new Date('2026-01-01') }),
            },
          },
        },
      } as any;

      const mockReply = {
        status: vi.fn().mockImplementation((code: number) => {
          sentStatus = code;
          return mockReply;
        }),
        send: vi.fn().mockImplementation((body: any) => {
          sentBody = body;
        }),
      } as any;

      await authenticate(mockRequest, mockReply);

      expect(sentStatus).toBe(403);
      expect(sentBody).toEqual({ success: false, error: 'Account has been suspended' });
    });

    it('allows request from non-banned user', async () => {
      const { authenticate } = await import('../middleware/auth.js');

      const mockRequest = {
        jwtVerify: vi.fn().mockResolvedValue(undefined),
        user: { id: 'user-good', phone: '13800000001', role: 'USER' },
        server: {
          prisma: {
            user: {
              findUnique: vi.fn().mockResolvedValue({ bannedAt: null }),
            },
          },
        },
      } as any;

      const mockReply = {
        status: vi.fn().mockReturnThis(),
        send: vi.fn(),
      } as any;

      await authenticate(mockRequest, mockReply);

      // Should NOT call reply.status (no rejection)
      expect(mockReply.status).not.toHaveBeenCalled();
    });
  });
});
