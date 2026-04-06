# Provider Implementation Guide / Provider 编写指南

HerLight uses a **Provider pattern** to abstract all external service dependencies. Each provider has:

1. **Interface** — the contract (in `server/src/providers/interfaces/`)
2. **Reference implementation** — for development/demo (mock or local)
3. **Your implementation** — for production

This guide walks through creating a production provider, using **Twilio SMS** as a concrete example.

---

## Quick Reference: All Providers

| Provider | Interface | Default | When to Replace |
|----------|-----------|---------|-----------------|
| SMS | `SmsProvider` | Console log | Before any user-facing deployment |
| Storage | `StorageProvider` | MinIO (local) | When scaling beyond single server |
| Push | `PushProvider` | Console log | Before any user-facing deployment |
| Identity | `IdentityProvider` | Always passes | Before enabling Companion/SOS |
| Escalation | `EmergencyEscalationProvider` | Console log | Before enabling SOS |
| Map | `MapProvider` | Haversine only | When you need address resolution |

---

## Step-by-Step: Implementing a Twilio SMS Provider

### 1. Read the interface

```typescript
// server/src/providers/interfaces/sms.ts
export interface SmsProvider {
  sendVerificationCode(phone: string, code: string): Promise<SendResult>;
  sendSOSAlert(phone: string, message: string, locationUrl: string): Promise<SendResult>;
  sendNotification(phone: string, message: string): Promise<SendResult>;
}

export interface SendResult {
  success: boolean;
  messageId?: string;
  error?: string;
}
```

### 2. Create the implementation file

Create `server/src/providers/sms/twilio.ts`:

```typescript
import type { SmsProvider, SendResult } from '../interfaces/sms.js';

export class TwilioSmsProvider implements SmsProvider {
  private client: import('twilio').Twilio;
  private fromNumber: string;

  constructor() {
    // Read from environment variables
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    this.fromNumber = process.env.TWILIO_FROM_NUMBER || '';

    if (!accountSid || !authToken || !this.fromNumber) {
      throw new Error(
        'Twilio SMS provider requires TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER'
      );
    }

    // Dynamic import since twilio is an optional dependency
    const twilio = require('twilio');
    this.client = twilio(accountSid, authToken);
  }

  async sendVerificationCode(phone: string, code: string): Promise<SendResult> {
    try {
      const message = await this.client.messages.create({
        body: `Your HerLight verification code is: ${code}. Valid for 5 minutes.`,
        from: this.fromNumber,
        to: phone,
      });
      return { success: true, messageId: message.sid };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }

  async sendSOSAlert(phone: string, message: string, locationUrl: string): Promise<SendResult> {
    try {
      const msg = await this.client.messages.create({
        body: `🚨 ${message}\n\nLocation: ${locationUrl}`,
        from: this.fromNumber,
        to: phone,
      });
      return { success: true, messageId: msg.sid };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }

  async sendNotification(phone: string, message: string): Promise<SendResult> {
    try {
      const msg = await this.client.messages.create({
        body: message,
        from: this.fromNumber,
        to: phone,
      });
      return { success: true, messageId: msg.sid };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}
```

### 3. Register in the provider registry

Edit `server/src/providers/index.ts`, find the `sms()` method:

```typescript
async sms(): Promise<SmsProvider> {
  if (this._sms) return this._sms;
  switch (env.SMS_PROVIDER) {
    case 'twilio': {
      const { TwilioSmsProvider } = await import('./sms/twilio.js');
      this._sms = new TwilioSmsProvider();
      return this._sms;
    }
    // ... existing cases
  }
}
```

### 4. Add environment variables

In `.env`:

```env
SMS_PROVIDER=twilio
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token
TWILIO_FROM_NUMBER=+1234567890
```

### 5. Install the dependency

```bash
cd server && pnpm add twilio
```

### 6. Test

```bash
# Start the server and try sending a verification code
curl -X POST http://localhost:4000/auth/send-code \
  -H 'Content-Type: application/json' \
  -d '{"phone": "+1234567890"}'
```

---

## Provider Implementation Patterns

### Pattern: Environment-driven configuration

All provider configuration comes from environment variables. Never hard-code secrets.

```typescript
constructor() {
  const apiKey = process.env.MY_PROVIDER_API_KEY;
  if (!apiKey) {
    throw new Error('MY_PROVIDER_API_KEY is required when PROVIDER_TYPE=my-provider');
  }
  // ... initialize client
}
```

### Pattern: Lazy loading

Providers are loaded lazily through the registry's dynamic `import()`. Your provider only loads when the corresponding `PROVIDER_TYPE` is selected. This means optional dependencies (like `twilio`) don't need to be installed unless used.

### Pattern: Graceful error handling

All provider methods return result objects rather than throwing. This lets the caller decide how to handle failures.

```typescript
async sendVerificationCode(phone: string, code: string): Promise<SendResult> {
  try {
    // ... send via your service
    return { success: true, messageId: 'xxx' };
  } catch (error) {
    // Log but don't throw — let the caller handle the failure
    console.error(`[SMS:my-provider] Failed:`, error);
    return { success: false, error: String(error) };
  }
}
```

---

## Provider-Specific Guides

### Storage: Aliyun OSS

Create `server/src/providers/storage/aliyun-oss.ts`:

```typescript
import OSS from 'ali-oss';
import type { StorageProvider, UploadParams, UploadResult } from '../interfaces/storage.js';

export class AliyunOSSProvider implements StorageProvider {
  private client: OSS;

  constructor() {
    this.client = new OSS({
      region: process.env.OSS_REGION!,
      accessKeyId: process.env.OSS_ACCESS_KEY!,
      accessKeySecret: process.env.OSS_SECRET_KEY!,
      bucket: process.env.OSS_BUCKET!,
    });
  }

  async upload(params: UploadParams): Promise<UploadResult> {
    const result = await this.client.put(params.key, params.body);
    return { key: params.key, size: params.body.length, etag: result.res.headers['etag'] };
  }

  async getSignedUrl(key: string, expiresInSeconds = 3600): Promise<string> {
    return this.client.signatureUrl(key, { expires: expiresInSeconds });
  }

  async delete(key: string): Promise<void> {
    await this.client.delete(key);
  }

  async uploadStream(key: string, stream: import('stream').Readable): Promise<UploadResult> {
    const result = await this.client.putStream(key, stream);
    return { key, size: 0, etag: result.res.headers['etag'] };
  }
}
```

```env
STORAGE_PROVIDER=aliyun-oss
OSS_REGION=oss-cn-hangzhou
OSS_BUCKET=herlight-evidence
OSS_ACCESS_KEY=your_access_key
OSS_SECRET_KEY=your_secret_key
```

### Push: Firebase Cloud Messaging

Create `server/src/providers/push/firebase.ts`:

```typescript
import admin from 'firebase-admin';
import type { PushProvider, PushParams, PushResult } from '../interfaces/push.js';

export class FirebasePushProvider implements PushProvider {
  constructor() {
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY || '{}');
    admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
  }

  async sendToDevice(params: PushParams): Promise<PushResult> {
    const result = await admin.messaging().send({
      token: params.deviceToken,
      notification: { title: params.title, body: params.body },
      data: params.data,
      android: { priority: params.priority === 'high' ? 'high' : 'normal' },
      apns: { payload: { aps: { sound: params.priority === 'high' ? 'alarm.caf' : 'default' } } },
    });
    return { success: true, messageId: result };
  }

  async sendToDevices(tokens: string[], params: Omit<PushParams, 'deviceToken'>): Promise<PushResult> {
    const result = await admin.messaging().sendEachForMulticast({
      tokens,
      notification: { title: params.title, body: params.body },
      data: params.data,
    });
    return {
      success: result.failureCount === 0,
      failedTokens: result.responses
        .map((r, i) => r.success ? null : tokens[i])
        .filter((t): t is string => !!t),
    };
  }

  async sendToTopic(topic: string, params: Omit<PushParams, 'deviceToken'>): Promise<PushResult> {
    const result = await admin.messaging().send({
      topic,
      notification: { title: params.title, body: params.body },
      data: params.data,
    });
    return { success: true, messageId: result };
  }
}
```

### Identity: Custom KYC

The identity provider is the most jurisdiction-dependent. Here's the pattern:

```typescript
import type { IdentityProvider, IdentityVerifyParams, IdentityVerifyResult, VerificationStatus } from '../interfaces/identity.js';

export class MyKYCProvider implements IdentityProvider {
  async verifyIdentity(params: IdentityVerifyParams): Promise<IdentityVerifyResult> {
    // Call your KYC API
    // Update the user's verification status in your database
    // Return the result
  }

  async getVerificationStatus(userId: string): Promise<VerificationStatus> {
    // Query your KYC API or local cache
  }
}
```

### Escalation: Real Emergency Service Integration

⚠️ **This provider requires legal review.** Automated emergency calls may require government approval.

```typescript
import type { EmergencyEscalationProvider } from '../interfaces/escalation.js';

export class RealEscalationProvider implements EmergencyEscalationProvider {
  async notifyEmergencyContacts(params) {
    // Use your SMS provider to send alerts
    // Consider also making voice calls for high-priority contacts
  }

  async dialEmergencyServices(params) {
    // ⚠️  ONLY implement this if you have explicit authorization from local authorities
    // Consider using a VoIP API (e.g., Twilio Voice) with pre-recorded message
    // Include delay and cancellation mechanism
  }

  async alertAdministrators(params) {
    // Send to admin dashboard, Slack, PagerDuty, etc.
  }
}
```

---

## Testing Your Provider

1. Set the provider type in `.env` to your new provider
2. Start the server: `pnpm server:dev`
3. Hit the relevant API endpoints and verify the provider is called
4. Check logs for any `[ProviderName]` prefixed messages

For SMS, the easiest test:

```bash
# This will trigger your SMS provider
curl -X POST http://localhost:4000/auth/send-code \
  -H 'Content-Type: application/json' \
  -d '{"phone": "YOUR_TEST_NUMBER"}'
```

---

## Checklist for New Providers

- [ ] Implements the full interface (all methods)
- [ ] Reads configuration from environment variables
- [ ] Throws clear error if required config is missing
- [ ] Handles errors gracefully (returns `{ success: false }` instead of throwing)
- [ ] Registered in the provider registry (`server/src/providers/index.ts`)
- [ ] Environment variables documented in `.env.example`
- [ ] Optional npm dependency documented in README or CONTRIBUTING
