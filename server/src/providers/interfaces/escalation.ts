/**
 * Emergency Escalation Provider Interface
 *
 * Handles escalation actions when SOS is triggered.
 * Default: mock (logs to console). Production: integrate with local emergency services.
 *
 * ⚠️  WARNING: Operators MUST verify legal requirements before enabling auto-dial.
 * Automated emergency calls may require government approval in many jurisdictions.
 */
export interface EmergencyEscalationProvider {
  /** Notify emergency contacts via SMS/call */
  notifyEmergencyContacts(params: EscalationParams): Promise<EscalationResult>;

  /** Trigger auto-dial to emergency services (e.g., 110/911) */
  dialEmergencyServices(params: EmergencyDialParams): Promise<EscalationResult>;

  /** Report incident to platform administrators */
  alertAdministrators(params: EscalationParams): Promise<EscalationResult>;
}

export interface EscalationParams {
  userId: string;
  requestId: string;
  latitude: number;
  longitude: number;
  /** Human-readable address if available */
  address?: string;
  timestamp: Date;
}

export interface EmergencyDialParams extends EscalationParams {
  /** Emergency number to dial (e.g., "110", "911", "999") */
  emergencyNumber: string;
  /** Delay before auto-dial in seconds */
  delaySeconds: number;
}

export interface EscalationResult {
  success: boolean;
  actions: string[];
  error?: string;
}
