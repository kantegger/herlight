/**
 * Push Notification Provider Interface
 *
 * Default: mock (logs to console). Production: Firebase, JPush, etc.
 */
export interface PushProvider {
  /** Send push notification to a single device */
  sendToDevice(params: PushParams): Promise<PushResult>;

  /** Send push notification to multiple devices */
  sendToDevices(deviceTokens: string[], params: Omit<PushParams, 'deviceToken'>): Promise<PushResult>;

  /** Send to all devices within a topic/channel */
  sendToTopic(topic: string, params: Omit<PushParams, 'deviceToken'>): Promise<PushResult>;
}

export interface PushParams {
  deviceToken: string;
  title: string;
  body: string;
  data?: Record<string, string>;
  /** High priority for SOS alerts */
  priority?: 'normal' | 'high';
}

export interface PushResult {
  success: boolean;
  messageId?: string;
  failedTokens?: string[];
  error?: string;
}
