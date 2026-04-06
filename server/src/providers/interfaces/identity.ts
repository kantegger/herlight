/**
 * Identity Verification Provider Interface
 *
 * Default: mock (always passes). Production: integrate with local KYC service.
 * Operators are responsible for compliance with local identity verification laws.
 */
export interface IdentityProvider {
  /** Verify a user's real name identity */
  verifyIdentity(params: IdentityVerifyParams): Promise<IdentityVerifyResult>;

  /** Check verification status */
  getVerificationStatus(userId: string): Promise<VerificationStatus>;
}

export interface IdentityVerifyParams {
  userId: string;
  /** Real name */
  name: string;
  /** ID number (format depends on region) */
  idNumber: string;
  /** Optional: front image of ID document */
  idFrontImage?: Buffer;
  /** Optional: back image of ID document */
  idBackImage?: Buffer;
}

export interface IdentityVerifyResult {
  success: boolean;
  verified: boolean;
  error?: string;
}

export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';
