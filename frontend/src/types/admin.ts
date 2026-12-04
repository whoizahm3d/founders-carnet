/**
 * TypeScript types for Admin workspace.
 * Aligned with backend/app/routes/admin_verification.py,
 * backend/app/routes/startup_verification.py,
 * and backend/app/verification_schemas.py.
 */

export type { StartupVerificationRead } from './founder';

export interface StartupVerificationDecisionWrite {
  decision: 'approve' | 'reject';
  reason: string;
}

export interface AdminVerificationSignalRead {
  signal_name: string;
  score: number;
  outcome: string;
  input_snapshot: Record<string, unknown>;
  reason: string;
}

export interface AdminAppealRead {
  id: number;
  verification_id: number;
  appeal_note: string;
  status: 'pending' | 'approved' | 'rejected';
  decision_reason: string | null;
  reviewed_by: number | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface AdminVerificationQueueItem {
  verification_id: number;
  user_id: number;
  user_role: string;
  status: string;
  score: number;
  band: 'high' | 'review' | 'low';
  signals: Record<string, unknown>;
  signal_details: AdminVerificationSignalRead[];
  reason: string;
  threshold_version: string;
  appeal: AdminAppealRead | null;
  report_count: number;
  created_at: string;
}

export interface AdminVerificationDecisionWrite {
  decision: 'approve' | 'reject';
  reason: string;
}

export interface VerificationDecisionRead {
  id: number;
  verification_id: number;
  reviewer_user_id: number | null;
  decision: string;
  reason: string;
  score: number;
  band: 'high' | 'review' | 'low';
  signals: Record<string, unknown>;
  threshold_version: string;
  created_at: string;
}

export interface AdminAppealQueueItem {
  appeal_id: number;
  verification_id: number;
  user_id: number;
  user_role: string;
  reason: string;
  added_evidence: string;
  status: 'pending' | 'approved' | 'rejected';
  decision_reason: string | null;
  created_at: string;
  reviewed_by: number | null;
  reviewed_at: string | null;
}

export interface AdminAppealDecisionWrite {
  decision: 'approved' | 'rejected';
  notes: string;
}

export interface AdminStatsRead {
  users_by_role: Record<string, number>;
  pending_verification_queue: number;
  pending_appeals: number;
  decisions_last_7_days: number;
}
