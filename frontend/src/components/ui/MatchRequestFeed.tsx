'use client';

/**
 * MatchRequestFeed — shared match feed component for mentor/requests and investor/requests.
 * Renders incoming + outgoing match requests grouped by status (pending, connected, declined).
 * Supports per-card Report (/verification/profiles/{id}/reports) and Block (/verification/profiles/{id}/block) actions.
 * FR-6, FR-19, FR-20, FR-23, NFR-6.
 */

import React, { useState } from 'react';
import { Button, Dialog, Spinner, FormMessage } from '@/components/ui';
import { VerificationStatusBanner } from '@/components/ui/VerificationStatusBanner';
import { useToast } from '@/context/ToastContext';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import { getRoleDisplayLabel } from '@/lib/roles';
import type { MatchRead } from '@/types/founder';
import styles from './MatchRequestFeed.module.css';

function LockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="20" height="16" x="2" y="4" rx="2" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
  );
}

export type MatchRequestFeedVariant = 'mentor' | 'investor';

interface MatchRequestFeedProps {
  variant: MatchRequestFeedVariant;
  matches: MatchRead[] | null;
  fetchError: string;
  actionError: string;
  successMessage?: string;
  actionLoadingId: number | null;
  onRequest: (id: number) => void;
  onAccept: (id: number) => void;
  onDecline: (id: number) => void;
  onBlock?: (id: number) => void;
}

function getCounterpartyDisplayName(match: MatchRead): string {
  if (match.startup_name) {
    const parts: string[] = [match.startup_name];
    if (match.sector) parts.push(match.sector);
    if (match.location) parts.push(match.location);
    return parts.join(', ');
  }
  const roleName = match.candidate_role
    ? getRoleDisplayLabel(match.candidate_role)
    : 'Ecosystem Partner';
  const parts: string[] = [roleName];
  if (match.sector) parts.push(match.sector);
  if (match.location) parts.push(match.location);
  return parts.join(', ');
}

function getCounterpartyInitials(match: MatchRead): string {
  if (match.startup_name) return match.startup_name.slice(0, 2).toUpperCase();
  if (match.candidate_role) return match.candidate_role.slice(0, 2).toUpperCase();
  return 'EP';
}

function getCounterpartyRoleTag(match: MatchRead): string {
  if (match.startup_name) return 'Startup';
  if (match.candidate_role) return getRoleDisplayLabel(match.candidate_role);
  return 'Partner';
}

function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 409) return err.detail || 'This profile has already been reported or blocked.';
    if (err.status === 422) return err.detail || 'Validation error.';
    if (err.status === 429) return 'Too many requests. Please wait a moment before trying again.';
    if (err.status === 502) return 'Service unavailable. Please try again later.';
    if (err.status === 503) return 'Service temporarily offline. Please try again later.';
    return err.detail || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

export function MatchRequestFeed({
  variant,
  matches,
  fetchError,
  actionError,
  actionLoadingId,
  onRequest,
  onAccept,
  onDecline,
  onBlock,
}: MatchRequestFeedProps) {
  const { showToast } = useToast();
  // Blocked card tracking to immediately remove blocked cards from the list
  const [blockedCardIds, setBlockedCardIds] = useState<Set<number>>(new Set());

  // Report modal state
  const [reportingMatch, setReportingMatch] = useState<MatchRead | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportError, setReportError] = useState('');
  const [reportInFlight, setReportInFlight] = useState(false);

  // Block modal state
  const [blockingMatch, setBlockingMatch] = useState<MatchRead | null>(null);
  const [blockReason, setBlockReason] = useState('');
  const [blockError, setBlockError] = useState('');
  const [blockInFlight, setBlockInFlight] = useState(false);

  const emptyDesc =
    variant === 'mentor'
      ? 'Complete your mentor profile to start receiving introductions from startup founders.'
      : 'Complete your investor profile to start receiving introductions from startup founders.';
  const profileHref = variant === 'mentor' ? '/mentor/profile' : '/investor/profile';

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportReason.trim()) {
      setReportError('A reason is required to submit a report.');
      return;
    }
    if (!reportingMatch) return;

    setReportInFlight(true);
    setReportError('');

    const targetProfileId = reportingMatch.candidate_user_id || reportingMatch.startup_id || reportingMatch.id;
    try {
      const token = authStorage.getToken();
      await api.post(
        `/verification/profiles/${targetProfileId}/reports`,
        { reason: reportReason.trim() },
        { token }
      );
      showToast('Report submitted for human review.', 'success');
      setReportingMatch(null);
      setReportReason('');
    } catch (err) {
      setReportError(formatApiError(err, 'Failed to submit report.'));
    } finally {
      setReportInFlight(false);
    }
  };

  const handleBlockConfirm = async () => {
    if (!blockingMatch) return;

    setBlockInFlight(true);
    setBlockError('');

    const targetProfileId = blockingMatch.candidate_user_id || blockingMatch.startup_id || blockingMatch.id;
    try {
      const token = authStorage.getToken();
      await api.post(
        `/verification/profiles/${targetProfileId}/block`,
        { reason: blockReason.trim() || 'Blocked by user from matches feed' },
        { token }
      );
      setBlockedCardIds((prev) => new Set(prev).add(blockingMatch.id));
      if (onBlock) onBlock(blockingMatch.id);
      showToast('Profile blocked and removed from your matches.', 'success');
      setBlockingMatch(null);
      setBlockReason('');
    } catch (err) {
      setBlockError(formatApiError(err, 'Failed to block profile.'));
    } finally {
      setBlockInFlight(false);
    }
  };

  const visibleMatches = (matches || []).filter((m) => !blockedCardIds.has(m.id));

  const renderCard = (m: MatchRead) => {
    const displayName = getCounterpartyDisplayName(m);
    const initials = getCounterpartyInitials(m);
    const roleTag = getCounterpartyRoleTag(m);
    const similarityPercent = Math.min(
      100,
      Math.max(0, Math.round(m.score > 1 ? m.score : m.score * 100))
    );

    const isInvestor = m.candidate_role?.toLowerCase() === 'investor';
    const factorList: string[] = [];
    if (m.factors && typeof m.factors === 'object') {
      Object.entries(m.factors).forEach(([k]) => {
        if (k === 'ticket_fit' && !isInvestor) return;
        const clean = k.replace(/_/g, ' ');
        factorList.push(clean.charAt(0).toUpperCase() + clean.slice(1));
      });
    }

    const isMutual = m.mutual_acceptance || (m.founder_accepted && m.candidate_accepted);
    const isDeclined = m.request_status === 'declined';
    const isPendingIncoming =
      m.request_status === 'pending' && m.founder_accepted && !m.candidate_accepted;
    const isPendingOutgoing =
      m.request_status === 'pending' && m.candidate_accepted && !m.founder_accepted;

    return (
      <div
        key={m.id}
        className={styles.matchFeedCard}
        data-testid={`match-card-${m.id}`}
      >
        <div className={styles.cardTopRow}>
          <div className={styles.userBioRow}>
            <div className={styles.avatarCircle}>{initials}</div>
            <div className={styles.userNameArea}>
              <div className={styles.nameRow}>
                <span className={styles.nameText}>{displayName}</span>
                <span className={styles.roleTag}>{roleTag}</span>
              </div>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <div className={styles.similarityScore}>
              {similarityPercent}% Profile similarity
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setReportingMatch(m);
                  setReportReason('');
                  setReportError('');
                }}
                className="text-xs font-mono text-text-muted hover:text-ink underline transition cursor-pointer"
                data-testid={`report-btn-${m.id}`}
              >
                Report
              </button>
              <span className="text-hairline">·</span>
              <button
                type="button"
                onClick={() => {
                  setBlockingMatch(m);
                  setBlockReason('');
                  setBlockError('');
                }}
                className="text-xs font-mono text-status-error hover:underline transition cursor-pointer"
                data-testid={`block-btn-${m.id}`}
              >
                Block
              </button>
            </div>
          </div>
        </div>

        {factorList.length > 0 && (
          <div className={styles.tagsRow}>
            {factorList.map((f) => (
              <span key={f} className={styles.factorTag}>
                {f}
              </span>
            ))}
          </div>
        )}

        <div className={styles.cardBottomRow}>
          {isMutual ? (
            <>
              <div className={styles.revealedContact}>
                <MailIcon /> {m.contact_email || 'Contact details shared'}
              </div>
              <Button variant="secondary" size="sm" disabled>
                Connected
              </Button>
            </>
          ) : isDeclined ? (
            <>
              <div className={styles.contactNote}>
                <LockIcon /> Contact details hidden
              </div>
              <Button variant="secondary" size="sm" disabled>
                Declined
              </Button>
            </>
          ) : isPendingIncoming ? (
            <>
              <div className={styles.contactNote}>
                <LockIcon /> Introduction requested
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onDecline(m.id)}
                  disabled={actionLoadingId === m.id}
                >
                  Decline
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => onAccept(m.id)}
                  disabled={actionLoadingId === m.id}
                >
                  Accept
                </Button>
              </div>
            </>
          ) : isPendingOutgoing ? (
            <>
              <div className={styles.contactNote}>
                <LockIcon /> Contact details stay hidden until both sides accept
              </div>
              <Button variant="secondary" size="sm" disabled>
                Requested
              </Button>
            </>
          ) : (
            <>
              <div className={styles.contactNote}>
                <LockIcon /> Contact details stay hidden until both sides accept
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={() => onRequest(m.id)}
                disabled={actionLoadingId === m.id}
              >
                {actionLoadingId === m.id ? 'Requesting…' : 'Request match'}
              </Button>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {fetchError && (
        <FormMessage variant="error">
          {fetchError}
        </FormMessage>
      )}

      {actionError && (
        <FormMessage variant="error">
          {actionError}
        </FormMessage>
      )}

      <div className={styles.feedList}>
        {(!matches || visibleMatches.length === 0) && !fetchError ? (
          <>
            <VerificationStatusBanner />
            <div className={styles.emptyFeedCard} data-testid="empty-matches-state">
              <div className={styles.emptyTitle}>No requests yet.</div>
              <div className={styles.emptyDesc}>
                {emptyDesc}{' '}
                <a href={profileHref} className="underline font-semibold text-accent">
                  Go to Profile
                </a>
              </div>
            </div>
          </>
        ) : (
          visibleMatches.map((m) => renderCard(m))
        )}
      </div>

      {/* Report Profile Dialog */}
      <Dialog
        open={Boolean(reportingMatch)}
        onOpenChange={(open) => {
          if (!open) {
            setReportingMatch(null);
            setReportReason('');
            setReportError('');
          }
        }}
        title="Report profile"
        description="Flag this profile for platform team review. A reason is required."
      >
        <form onSubmit={handleReportSubmit} className="space-y-4 pt-2">
          {reportError && (
            <FormMessage variant="error">
              {reportError}
            </FormMessage>
          )}

          <div>
            <label htmlFor="report-reason" className="block text-xs font-medium text-text mb-1">
              Reason for report <span className="text-status-error">*</span>
            </label>
            <textarea
              id="report-reason"
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="State the reason for reporting this profile..."
              className="w-full px-3 py-2 rounded-control border border-input-border text-sm font-sans text-text placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent bg-white transition"
              disabled={reportInFlight}
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-hairline-subtle">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={reportInFlight}
              onClick={() => {
                setReportingMatch(null);
                setReportReason('');
                setReportError('');
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={reportInFlight}
            >
              {reportInFlight ? <Spinner size="sm" variant="white" /> : 'Submit report'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Block Profile Confirmation Dialog */}
      <Dialog
        open={Boolean(blockingMatch)}
        onOpenChange={(open) => {
          if (!open) {
            setBlockingMatch(null);
            setBlockReason('');
            setBlockError('');
          }
        }}
        title="Block profile"
        description="Are you sure you want to block this counterparty?"
      >
        <div className="space-y-4 pt-2">
          {blockError && (
            <div
              role="alert"
              className="p-3 rounded-control bg-status-error-wash border border-status-error/20 text-xs text-status-error"
            >
              {blockError}
            </div>
          )}

          <p className="text-sm font-sans text-text leading-relaxed">
            Blocking will lock rescoring for this profile and remove this match from your list.
          </p>

          <div>
            <label htmlFor="block-reason" className="block text-xs font-medium text-text mb-1">
              Reason for block (optional)
            </label>
            <textarea
              id="block-reason"
              rows={2}
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="Optional notes for audit log..."
              className="w-full px-3 py-2 rounded-control border border-input-border text-sm font-sans text-text placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent bg-white transition"
              disabled={blockInFlight}
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-hairline-subtle">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={blockInFlight}
              onClick={() => {
                setBlockingMatch(null);
                setBlockReason('');
                setBlockError('');
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={blockInFlight}
              onClick={handleBlockConfirm}
              className="bg-status-error border-status-error hover:bg-status-error/90 text-white"
            >
              {blockInFlight ? <Spinner size="sm" variant="white" /> : 'Confirm block'}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
