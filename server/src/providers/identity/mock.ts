import type { IdentityProvider, IdentityVerifyParams, IdentityVerifyResult, VerificationStatus } from '../interfaces/identity.js';

/**
 * Mock Identity Provider — always passes verification.
 * ⚠️  NOT for production use. Operators must integrate a real KYC service.
 */
export class MockIdentityProvider implements IdentityProvider {
  async verifyIdentity(params: IdentityVerifyParams): Promise<IdentityVerifyResult> {
    console.log(`[Identity:mock] Verified user ${params.userId}: ${params.name}`);
    return { success: true, verified: true };
  }

  async getVerificationStatus(_userId: string): Promise<VerificationStatus> {
    return 'verified';
  }
}
