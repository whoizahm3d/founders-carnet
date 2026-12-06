/**
 * Request/response contracts for profile verification, appeals, reports and block.
 * Aligned with backend/app/verification_schemas.py and backend/app/routes/verification.py.
 */

export type ProfileVerificationStatus =
  | 'pending_review'
  | 'auto_verified'
  | 'auto_rejected'
  | 'appeal_pending'
  | 'verified'
  | 'rejected'
  | 'blocked';

export interface ProfileVerificationWrite {
  processing_consent_accepted: boolean;
  trust_notice_accepted: boolean;
  portfolio_url: string;
  secp_entity_name?: string | null;
  secp_registration_number?: string | null;
}

export interface ProfileVerificationRead {
  id: number;
  user_id: number;
  portfolio_url: string;
  secp_entity_name: string | null;
  secp_registration_number: string | null;
  status: ProfileVerificationStatus;
  score: number;
  band: 'high' | 'review' | 'low';
  signals: Record<string, unknown>;
  reason: string;
  threshold_version: string;
  appeal_used: boolean;
  rescore_locked: boolean;
  created_at: string;
  updated_at: string | null;
}

export interface VerificationAppealWrite {
  reason: string;
  added_evidence: string;
}

export interface ProfileReportWrite {
  reason: string;
}

export interface ProfileReportRead {
  id: number;
  status?: string;
}

export interface VerificationStatusRead {
  status: ProfileVerificationStatus | null;
  reason: string | null;
  can_appeal: boolean;
}
