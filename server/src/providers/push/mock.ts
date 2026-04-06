import type { PushProvider, PushParams, PushResult } from '../interfaces/push.js';

/**
 * Mock Push Provider — logs notifications to console.
 */
export class MockPushProvider implements PushProvider {
  async sendToDevice(params: PushParams): Promise<PushResult> {
    console.log(`[Push:mock] → ${params.deviceToken}: [${params.title}] ${params.body}`);
    return { success: true, messageId: `mock-push-${Date.now()}` };
  }

  async sendToDevices(deviceTokens: string[], params: Omit<PushParams, 'deviceToken'>): Promise<PushResult> {
    console.log(`[Push:mock] → ${deviceTokens.length} devices: [${params.title}] ${params.body}`);
    return { success: true, messageId: `mock-push-batch-${Date.now()}` };
  }

  async sendToTopic(topic: string, params: Omit<PushParams, 'deviceToken'>): Promise<PushResult> {
    console.log(`[Push:mock] → topic(${topic}): [${params.title}] ${params.body}`);
    return { success: true, messageId: `mock-push-topic-${Date.now()}` };
  }
}
