import { describe, it, expect, beforeAll } from 'vitest';

beforeAll(() => {
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
  process.env.JWT_SECRET = 'test-jwt-secret-minimum-16-chars';
  process.env.FEATURE_SOS = 'false';
  process.env.FEATURE_MATERIAL_HELP = 'true';
  process.env.FEATURE_COMPANION = 'true';
});

describe('Config', () => {
  it('loads environment variables with defaults', async () => {
    const { env, features } = await import('../config/env.js');

    expect(env.PORT).toBe(4000);
    expect(env.NODE_ENV).toBe('test');
    expect(env.MATCH_MATERIAL_RADIUS).toBe(500);
    expect(env.RETENTION_MATERIAL_DAYS).toBe(7);
    expect(env.SMS_PROVIDER).toBe('mock');
    expect(env.STORAGE_PROVIDER).toBe('minio');
  });

  it('feature flags are correctly derived', async () => {
    const { features } = await import('../config/env.js');

    expect(features.materialHelp).toBe(true);
    expect(features.companion).toBe(true);
    expect(features.sos).toBe(false);
    // SOS sub-features should be false when SOS is disabled
    expect(features.sosAutoCall).toBe(false);
    expect(features.sosAudioRecording).toBe(false);
  });
});

describe('Provider Registry', () => {
  it('returns mock SMS provider by default', async () => {
    const { providers } = await import('../providers/index.js');
    const sms = await providers.sms();

    expect(sms).toBeDefined();
    const result = await sms.sendVerificationCode('13800000000', '123456');
    expect(result.success).toBe(true);
  });

  it('returns mock push provider by default', async () => {
    const { providers } = await import('../providers/index.js');
    const push = await providers.push();

    expect(push).toBeDefined();
    const result = await push.sendToDevice({
      deviceToken: 'test-token',
      title: 'Test',
      body: 'Test message',
    });
    expect(result.success).toBe(true);
  });

  it('returns basic map provider by default', async () => {
    const { providers } = await import('../providers/index.js');
    const map = await providers.map();

    expect(map).toBeDefined();
    const distance = await map.getDistance(
      { latitude: 39.9987, longitude: 116.3267 },
      { latitude: 40.0000, longitude: 116.3300 },
    );
    expect(distance.distanceMeters).toBeGreaterThan(0);
    expect(distance.durationSeconds).toBeGreaterThan(0);
  });
});
