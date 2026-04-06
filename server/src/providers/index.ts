import { env } from '../config/index.js';
import type { SmsProvider } from './interfaces/sms.js';
import type { StorageProvider } from './interfaces/storage.js';
import type { PushProvider } from './interfaces/push.js';
import type { IdentityProvider } from './interfaces/identity.js';
import type { EmergencyEscalationProvider } from './interfaces/escalation.js';
import type { MapProvider } from './interfaces/map.js';

// Re-export all interfaces
export * from './interfaces/index.js';

/**
 * Provider Registry
 *
 * Lazily loads and caches provider instances based on .env configuration.
 * Operators switch providers by changing environment variables — no code changes needed.
 */
class ProviderRegistry {
  private _sms?: SmsProvider;
  private _storage?: StorageProvider;
  private _push?: PushProvider;
  private _identity?: IdentityProvider;
  private _escalation?: EmergencyEscalationProvider;
  private _map?: MapProvider;

  async sms(): Promise<SmsProvider> {
    if (this._sms) return this._sms;
    switch (env.SMS_PROVIDER) {
      case 'twilio': {
        // Placeholder: operators implement TwilioSmsProvider
        throw new Error('Twilio SMS provider not yet implemented. See docs/provider-guide.md');
      }
      case 'aliyun': {
        throw new Error('Aliyun SMS provider not yet implemented. See docs/provider-guide.md');
      }
      case 'mock':
      default: {
        const { MockSmsProvider } = await import('./sms/mock.js');
        this._sms = new MockSmsProvider();
        return this._sms;
      }
    }
  }

  async storage(): Promise<StorageProvider> {
    if (this._storage) return this._storage;
    switch (env.STORAGE_PROVIDER) {
      case 's3': {
        throw new Error('S3 storage provider not yet implemented. See docs/provider-guide.md');
      }
      case 'aliyun-oss': {
        throw new Error('Aliyun OSS provider not yet implemented. See docs/provider-guide.md');
      }
      case 'minio':
      default: {
        const { MinioStorageProvider } = await import('./storage/minio.js');
        this._storage = new MinioStorageProvider();
        return this._storage;
      }
    }
  }

  async push(): Promise<PushProvider> {
    if (this._push) return this._push;
    switch (env.PUSH_PROVIDER) {
      case 'firebase': {
        throw new Error('Firebase push provider not yet implemented. See docs/provider-guide.md');
      }
      case 'mock':
      default: {
        const { MockPushProvider } = await import('./push/mock.js');
        this._push = new MockPushProvider();
        return this._push;
      }
    }
  }

  async identity(): Promise<IdentityProvider> {
    if (this._identity) return this._identity;
    switch (env.IDENTITY_PROVIDER) {
      case 'custom': {
        throw new Error('Custom identity provider not configured. See docs/provider-guide.md');
      }
      case 'mock':
      default: {
        const { MockIdentityProvider } = await import('./identity/mock.js');
        this._identity = new MockIdentityProvider();
        return this._identity;
      }
    }
  }

  async escalation(): Promise<EmergencyEscalationProvider> {
    if (this._escalation) return this._escalation;
    switch (env.ESCALATION_PROVIDER) {
      case 'custom': {
        throw new Error('Custom escalation provider not configured. See docs/provider-guide.md');
      }
      case 'mock':
      default: {
        const { MockEscalationProvider } = await import('./escalation/mock.js');
        this._escalation = new MockEscalationProvider();
        return this._escalation;
      }
    }
  }

  async map(): Promise<MapProvider> {
    if (this._map) return this._map;
    switch (env.MAP_PROVIDER) {
      case 'amap': {
        throw new Error('Amap provider not yet implemented. See docs/provider-guide.md');
      }
      case 'tencent': {
        throw new Error('Tencent Maps provider not yet implemented. See docs/provider-guide.md');
      }
      case 'maplibre':
      default: {
        const { BasicMapProvider } = await import('./map/basic.js');
        this._map = new BasicMapProvider();
        return this._map;
      }
    }
  }
}

/** Global provider registry — import this in modules to access providers */
export const providers = new ProviderRegistry();
