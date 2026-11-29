'use client';

/**
 * ProfileVerificationCard — Shared component for SECP / accreditation verification.
 * Used in mentor/profile and investor/profile sidebars.
 * Wires POST /api/v1/verification/me and POST /api/v1/verification/me/appeals.
 * Conforms to DESIGN.md v3.9.2:
 * - Real verification statuses via Badge
 * - Reject reason display and single allowed appeal form
 * - Rejection after appeal is final wording
 * - Readable 409, 422, 429, 502, 503 error messages
 * FR-12, FR-15, FR-16, FR-20, FR-21, FR-23.
 */

import React, { useState } from 'react';
import { Badge, Button, Spinner, Input, Textarea, ConsentBox } from '@/components/ui';
import { api, ApiError, formatValidationMessage } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import type {
  ProfileVerificationRead,
  ProfileVerificationWrite,
  VerificationAppealWrite,
} from '@/types/verification';
import styles from '@/app/(dashboard)/founder/profile/FounderProfile.module.css';

export interface ProfileVerificationCardProps {
  title: string;
  verification: ProfileVerificationRead | null;
  verificationError: string;
  onVerificationChange: (verif: ProfileVerificationRead) => void;
  className?: string;
}

function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 409) return err.detail || 'A verification request or appeal already exists.';
    if (err.status === 422) return err.detail ? formatValidationMessage(err.detail, '') : 'Validation error.';
    if (err.status === 429) return 'Too many requests. Please wait a moment before trying again.';
    if (err.status === 502) return 'Service unavailable. Please try again later.';
    if (err.status === 503) return 'Service temporarily offline. Please try again later.';
    return err.detail || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

export function ProfileVerificationCard({
  title,
  verification,
  verificationError,
  onVerificationChange,
  className = '',
}: ProfileVerificationCardProps) {
  // Verification submit form state
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [secpEntityName, setSecpEntityName] = useState('');
  const [secpRegNumber, setSecpRegNumber] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Appeal form state
  const [appealReason, setAppealReason] = useState('');
  const [appealEvidence, setAppealEvidence] = useState('');
  const [appealSubmitting, setAppealSubmitting] = useState(false);
  const [appealError, setAppealError] = useState('');

  const isVerified = verification?.status === 'verified' || verification?.status === 'auto_verified';
  const isPending = verification?.status === 'pending_review' || verification?.status === 'appeal_pending';
  const isRejected = verification?.status === 'rejected' || verification?.status === 'auto_rejected';
  const canAppeal = isRejected && !verification?.appeal_used;

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    const trimmedUrl = portfolioUrl.trim();
    const trimmedEntity = secpEntityName.trim();
    const trimmedReg = secpRegNumber.trim();

    if (!trimmedUrl) {
      setSubmitError('Portfolio URL is required.');
      return;
    }
    if (!trimmedUrl.startsWith('https://')) {
      setSubmitError('Portfolio URL must use HTTPS.');
      return;
    }
    if (!trimmedEntity) {
      setSubmitError('SECP entity name is required.');
      return;
    }
    if (!trimmedReg) {
      setSubmitError('SECP registration number is required.');
      return;
    }
    if (!consentAccepted) {
      setSubmitError('Verification consent and trust notice must be accepted.');
      return;
    }

    setSubmitting(true);
    try {
      const token = authStorage.getToken();
      const payload: ProfileVerificationWrite = {
        portfolio_url: trimmedUrl,
        secp_entity_name: trimmedEntity,
        secp_registration_number: trimmedReg,
        processing_consent_accepted: true,
        trust_notice_accepted: true,
      };

      const res = await api.post<ProfileVerificationRead>('/verification/me', payload, { token });
      onVerificationChange(res);
    } catch (err) {
      setSubmitError(formatApiError(err, 'Failed to submit verification request.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAppealSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAppealError('');

    const trimmedReason = appealReason.trim();
    const trimmedEvidence = appealEvidence.trim();

    if (!trimmedReason || trimmedReason.length < 10) {
      setAppealError('Appeal reason must be at least 10 characters.');
      return;
    }

    setAppealSubmitting(true);
    try {
      const token = authStorage.getToken();
      const payload: VerificationAppealWrite = {
        reason: trimmedReason,
        added_evidence: trimmedEvidence || 'Additional documentation provided for reviewer assessment.',
      };

      const res = await api.post<ProfileVerificationRead>('/verification/me/appeals', payload, { token });
      onVerificationChange(res);
    } catch (err) {
      setAppealError(formatApiError(err, 'Failed to submit appeal.'));
    } finally {
      setAppealSubmitting(false);
    }
  };

  return (
    <div className={`${styles.sidebarCard} ${className}`}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <h3 className={styles.sidebarHeading}>{title}</h3>
        {verification ? (
          <Badge
            variant={
              isVerified ? 'success' : isPending ? 'warning' : isRejected ? 'error' : 'default'
            }
          >
            {isVerified
              ? 'Verified'
              : verification.status === 'appeal_pending'
              ? 'Appeal pending'
              : isPending
              ? 'Pending review'
              : isRejected
              ? 'Rejected'
              : verification.status}
          </Badge>
        ) : (
          <Badge variant="default">Not submitted</Badge>
        )}
      </div>

      {verificationError && (
        <div
          role="alert"
          className="mb-3 rounded-control bg-status-error-wash border border-status-error/20 p-2.5 text-xs text-status-error"
        >
          {verificationError}
        </div>
      )}

      {/* 1. Verified State */}
      {isVerified && (
        <div className="space-y-2 pt-1 text-xs font-sans text-text-secondary">
          <p className="text-text font-medium">Your profile has been verified.</p>
          {verification.secp_entity_name && (
            <p>
              <strong className="text-ink">Entity:</strong> {verification.secp_entity_name}
            </p>
          )}
          {verification.secp_registration_number && (
            <p>
              <strong className="text-ink">SECP registration:</strong> {verification.secp_registration_number}
            </p>
          )}
          {verification.reason && (
            <p className="italic text-text-muted mt-1">{verification.reason}</p>
          )}
        </div>
      )}

      {/* 2. Pending Review State */}
      {isPending && (
        <div className="space-y-2 pt-1 text-xs font-sans text-text-secondary">
          <p className="text-text font-medium">
            {verification.status === 'appeal_pending'
              ? 'Your appeal is awaiting reviewer determination.'
              : 'Your verification submission is currently under human review.'}
          </p>
          {verification.secp_entity_name && (
            <p>
              <strong className="text-ink">Entity:</strong> {verification.secp_entity_name} ({verification.secp_registration_number})
            </p>
          )}
          {verification.reason && (
            <p className="italic text-text-muted mt-1">{verification.reason}</p>
          )}
          <p className="text-text-muted mt-2">
            Most profiles are reviewed within 2 business days. Rejection is final unless eligible for appeal.
          </p>
        </div>
      )}

      {/* 3. Rejected State */}
      {isRejected && (
        <div className="space-y-3 pt-1 text-xs font-sans text-text-secondary">
          <div className="p-2.5 rounded-control bg-status-error-wash border border-status-error/20 space-y-1">
            <span className="font-mono uppercase tracking-[0.05em] text-status-error font-semibold">
              Reviewer reason:
            </span>
            <p data-testid="verification-rejection-reason" className="text-status-error font-medium">
              {verification.reason || 'Verification criteria could not be confirmed.'}
            </p>
          </div>

          {canAppeal ? (
            <form onSubmit={handleAppealSubmit} className="space-y-2.5 pt-1 border-t border-hairline-subtle">
              <span className="block font-semibold text-ink text-xs">
                Submit an appeal
              </span>
              <p className="text-text-muted text-xs leading-normal">
                You may submit one appeal with clarifying documentation. Rejection after an appeal is final.
              </p>

              {appealError && (
                <div role="alert" className="text-status-error text-xs">
                  {appealError}
                </div>
              )}

              <div>
                <label htmlFor="appeal-reason" className="block text-xs font-medium text-text mb-1">
                  Appeal reason <span className="text-status-error">*</span>
                </label>
                <Textarea
                  id="appeal-reason"
                  rows={2}
                  value={appealReason}
                  onChange={(e) => setAppealReason(e.target.value)}
                  placeholder="Explain why this decision should be reconsidered (min 10 chars)..."
                  disabled={appealSubmitting}
                  required
                />
              </div>

              <div>
                <label htmlFor="appeal-evidence" className="block text-xs font-medium text-text mb-1">
                  Added evidence or links
                </label>
                <Textarea
                  id="appeal-evidence"
                  rows={2}
                  value={appealEvidence}
                  onChange={(e) => setAppealEvidence(e.target.value)}
                  placeholder="Supporting URLs or document references..."
                  disabled={appealSubmitting}
                />
              </div>

              <Button
                type="submit"
                variant="secondary"
                size="sm"
                disabled={appealSubmitting || !appealReason.trim()}
              >
                {appealSubmitting ? <Spinner size="sm" /> : 'Submit appeal'}
              </Button>
            </form>
          ) : (
            <p className="text-text-muted text-xs italic pt-1">
              Rejection after an appeal is final. The user cannot appeal.
            </p>
          )}
        </div>
      )}

      {/* 4. Not Submitted State (Submission form) */}
      {!verification && (
        <form onSubmit={handleSubmitVerification} className="space-y-3 pt-1">
          <p className={styles.sidebarText}>
            Verified profiles display a trust badge. SECP entity details and a public portfolio link are required.
          </p>

          {submitError && (
            <div
              role="alert"
              className="rounded-control bg-status-error-wash border border-status-error/20 p-2 text-xs text-status-error"
            >
              {submitError}
            </div>
          )}

          <div>
            <label htmlFor="verif-portfolio-url" className="block text-xs font-medium text-text mb-1">
              Portfolio or website URL <span className="text-status-error">*</span>
            </label>
            <Input
              id="verif-portfolio-url"
              type="url"
              value={portfolioUrl}
              onChange={(e) => setPortfolioUrl(e.target.value)}
              placeholder="https://example.com/portfolio"
              disabled={submitting}
              required
            />
          </div>

          <div>
            <label htmlFor="verif-secp-entity" className="block text-xs font-medium text-text mb-1">
              SECP entity name <span className="text-status-error">*</span>
            </label>
            <Input
              id="verif-secp-entity"
              value={secpEntityName}
              onChange={(e) => setSecpEntityName(e.target.value)}
              placeholder="Registered business / company name"
              disabled={submitting}
              required
            />
          </div>

          <div>
            <label htmlFor="verif-secp-reg" className="block text-xs font-medium text-text mb-1">
              SECP registration number <span className="text-status-error">*</span>
            </label>
            <Input
              id="verif-secp-reg"
              value={secpRegNumber}
              onChange={(e) => setSecpRegNumber(e.target.value)}
              placeholder="SECP incorporation or CUIN number"
              disabled={submitting}
              required
            />
          </div>

          <ConsentBox
            id="verif-consent"
            checked={consentAccepted}
            onChange={setConsentAccepted}
            label="I consent to verification processing and trust checks."
            details="Automated signals check domain reachability and SECP registry records. Information is recorded for platform verification review."
            disabled={submitting}
          />

          <Button
            type="submit"
            variant="secondary"
            size="sm"
            disabled={submitting || !consentAccepted}
          >
            {submitting ? <Spinner size="sm" /> : 'Submit for verification'}
          </Button>
        </form>
      )}
    </div>
  );
}
