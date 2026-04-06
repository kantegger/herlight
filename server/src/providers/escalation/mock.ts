import type { EmergencyEscalationProvider, EscalationParams, EmergencyDialParams, EscalationResult } from '../interfaces/escalation.js';

/**
 * Mock Escalation Provider — logs all escalation actions to console.
 * ⚠️  NOT for production use. Operators must implement real emergency service integration.
 */
export class MockEscalationProvider implements EmergencyEscalationProvider {
  async notifyEmergencyContacts(params: EscalationParams): Promise<EscalationResult> {
    console.log(`[Escalation:mock] 🚨 Notifying emergency contacts for user ${params.userId}`);
    console.log(`  Request: ${params.requestId} | Location: ${params.latitude}, ${params.longitude}`);
    return { success: true, actions: ['logged_emergency_contacts'] };
  }

  async dialEmergencyServices(params: EmergencyDialParams): Promise<EscalationResult> {
    console.log(`[Escalation:mock] 🚨 Would dial ${params.emergencyNumber} after ${params.delaySeconds}s delay`);
    console.log(`  User: ${params.userId} | Location: ${params.latitude}, ${params.longitude}`);
    return { success: true, actions: ['logged_emergency_dial'] };
  }

  async alertAdministrators(params: EscalationParams): Promise<EscalationResult> {
    console.log(`[Escalation:mock] ⚠️  Admin alert: SOS from user ${params.userId}`);
    return { success: true, actions: ['logged_admin_alert'] };
  }
}
