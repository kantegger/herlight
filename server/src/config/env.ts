import { z } from 'zod';
import 'dotenv/config';

const boolStr = z.string().transform((v) => v !== 'false' && v !== '0');

const envSchema = z.object({
  // Server
  PORT: z.coerce.number().default(4000),
  HOST: z.string().default('0.0.0.0'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error']).default('info'),

  // Database
  DATABASE_URL: z.string(),
  REDIS_URL: z.string().default('redis://localhost:6379'),

  // Auth
  JWT_SECRET: z.string().min(16),
  JWT_EXPIRES_IN: z.string().default('7d'),
  SMS_CODE_TTL: z.coerce.number().default(300),

  // Feature flags
  FEATURE_MATERIAL_HELP: boolStr.default('true'),
  FEATURE_COMPANION: boolStr.default('true'),
  FEATURE_SOS: boolStr.default('false'),
  FEATURE_SOS_AUTO_CALL: boolStr.default('false'),
  FEATURE_SOS_AUDIO_RECORDING: boolStr.default('false'),
  FEATURE_SOS_SCREENSHOT: boolStr.default('false'),

  // Matching
  MATCH_MATERIAL_RADIUS: z.coerce.number().default(500),
  MATCH_COMPANION_RADIUS: z.coerce.number().default(2000),
  MATCH_SOS_BROADCAST_RADIUS: z.coerce.number().default(1000),
  MATCH_MIN_ACTIVE_HELPERS: z.coerce.number().default(20),

  // Evidence & Retention
  RETENTION_MATERIAL_DAYS: z.coerce.number().default(7),
  RETENTION_COMPANION_DAYS: z.coerce.number().default(30),
  RETENTION_SOS_DAYS: z.coerce.number().default(180),
  EVIDENCE_ENCRYPTION_KEY: z.string().default('change-me-base64-encoded-32-byte-key'),
  LOCATION_SAMPLE_INTERVAL: z.coerce.number().default(10),

  // Provider selections
  SMS_PROVIDER: z.enum(['mock', 'twilio', 'aliyun']).default('mock'),
  STORAGE_PROVIDER: z.enum(['minio', 's3', 'aliyun-oss']).default('minio'),
  PUSH_PROVIDER: z.enum(['mock', 'firebase']).default('mock'),
  IDENTITY_PROVIDER: z.enum(['mock', 'custom']).default('mock'),
  ESCALATION_PROVIDER: z.enum(['mock', 'custom']).default('mock'),
  MAP_PROVIDER: z.enum(['maplibre', 'amap', 'tencent']).default('maplibre'),

  // MinIO
  MINIO_ENDPOINT: z.string().default('localhost'),
  MINIO_PORT: z.coerce.number().default(9000),
  MINIO_ACCESS_KEY: z.string().default('herlight'),
  MINIO_SECRET_KEY: z.string().default('herlight123'),
  MINIO_BUCKET: z.string().default('herlight'),
  MINIO_USE_SSL: boolStr.default('false'),

  // Admin
  ADMIN_PHONE: z.string().default('13800000000'),
  ADMIN_PASSWORD: z.string().default('admin123'),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    console.error('❌ Invalid environment variables:');
    for (const issue of result.error.issues) {
      console.error(`  ${issue.path.join('.')}: ${issue.message}`);
    }
    process.exit(1);
  }
  return result.data;
}

export const env = loadEnv();

export const features = {
  materialHelp: env.FEATURE_MATERIAL_HELP,
  companion: env.FEATURE_COMPANION,
  sos: env.FEATURE_SOS,
  sosAutoCall: env.FEATURE_SOS && env.FEATURE_SOS_AUTO_CALL,
  sosAudioRecording: env.FEATURE_SOS && env.FEATURE_SOS_AUDIO_RECORDING,
  sosScreenshot: env.FEATURE_SOS && env.FEATURE_SOS_SCREENSHOT,
} as const;
