/**
 * SMS Provider Interface
 *
 * Implement this interface to integrate your own SMS gateway.
 * The default mock provider logs messages to console.
 *
 * Production providers should implement actual SMS delivery
 * (e.g., Twilio, Aliyun SMS, Tencent Cloud SMS).
 */
export interface SmsProvider {
  /** Send a verification code to a phone number */
  sendVerificationCode(phone: string, code: string): Promise<SendResult>;

  /** Send an SOS alert SMS to emergency contacts */
  sendSOSAlert(phone: string, message: string, locationUrl: string): Promise<SendResult>;

  /** Send a generic notification SMS */
  sendNotification(phone: string, message: string): Promise<SendResult>;
}

export interface SendResult {
  success: boolean;
  messageId?: string;
  error?: string;
}
