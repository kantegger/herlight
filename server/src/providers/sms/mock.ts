import type { SmsProvider, SendResult } from '../interfaces/sms.js';

/**
 * Mock SMS Provider — logs messages to console.
 * Use for development and demo. Replace with a real provider in production.
 */
export class MockSmsProvider implements SmsProvider {
  async sendVerificationCode(phone: string, code: string): Promise<SendResult> {
    console.log(`[SMS:mock] Verification code to ${phone}: ${code}`);
    return { success: true, messageId: `mock-${Date.now()}` };
  }

  async sendSOSAlert(phone: string, message: string, locationUrl: string): Promise<SendResult> {
    console.log(`[SMS:mock] 🚨 SOS Alert to ${phone}: ${message} | Location: ${locationUrl}`);
    return { success: true, messageId: `mock-sos-${Date.now()}` };
  }

  async sendNotification(phone: string, message: string): Promise<SendResult> {
    console.log(`[SMS:mock] Notification to ${phone}: ${message}`);
    return { success: true, messageId: `mock-${Date.now()}` };
  }
}
