import { describe, it, expect, beforeAll } from 'vitest';

// Set required env vars before importing
beforeAll(() => {
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
  process.env.JWT_SECRET = 'test-jwt-secret-minimum-16-chars';
  process.env.EVIDENCE_ENCRYPTION_KEY = Buffer.from('a'.repeat(32)).toString('base64');
});

describe('Evidence Crypto', () => {
  it('encrypts and decrypts data correctly', async () => {
    const { encrypt, decrypt } = await import('../modules/evidence/crypto.js');

    const plaintext = JSON.stringify({
      latitude: 39.9987,
      longitude: 116.3267,
      timestamp: '2026-03-24T10:30:00Z',
      userId: 'user123',
    });

    const encrypted = encrypt(plaintext);

    // Encrypted should be base64 and different from plaintext
    expect(encrypted).not.toBe(plaintext);
    expect(encrypted.length).toBeGreaterThan(0);

    // Decrypt should recover original
    const decrypted = decrypt(encrypted);
    expect(decrypted).toBe(plaintext);
    expect(JSON.parse(decrypted)).toEqual(JSON.parse(plaintext));
  });

  it('produces different ciphertext for same input (random IV)', async () => {
    const { encrypt } = await import('../modules/evidence/crypto.js');

    const plaintext = 'test data';
    const enc1 = encrypt(plaintext);
    const enc2 = encrypt(plaintext);

    // Different IVs should produce different ciphertexts
    expect(enc1).not.toBe(enc2);
  });

  it('fails to decrypt with tampered data', async () => {
    const { encrypt, decrypt } = await import('../modules/evidence/crypto.js');

    const encrypted = encrypt('secret data');
    const tampered = encrypted.slice(0, -4) + 'AAAA';

    expect(() => decrypt(tampered)).toThrow();
  });

  it('computes SHA-256 hash correctly', async () => {
    const { sha256 } = await import('../modules/evidence/crypto.js');

    const hash = sha256('hello world');
    expect(hash).toBe('b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9');

    // Same input should produce same hash
    expect(sha256('hello world')).toBe(hash);

    // Different input should produce different hash
    expect(sha256('hello world!')).not.toBe(hash);
  });
});
