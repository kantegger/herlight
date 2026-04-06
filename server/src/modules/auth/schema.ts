import { z } from 'zod';

export const sendCodeSchema = z.object({
  phone: z.string().min(8).max(20),
});

export const verifyCodeSchema = z.object({
  phone: z.string().min(8).max(20),
  code: z.string().length(6),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string(),
});

export type SendCodeInput = z.infer<typeof sendCodeSchema>;
export type VerifyCodeInput = z.infer<typeof verifyCodeSchema>;
