'use client';

/**
 * MatchRequestFeed — shared match feed component for mentor/requests and investor/requests.
 * Renders incoming + outgoing match requests grouped by status (pending, connected, declined).
 * Uses the same /matching/me endpoint and MatchRead type as talent/matches.
 * FR-6, FR-23, NFR-6.
 */

import React from 'react';
import { Button } from '@/components/ui';
import { AlertCircleIcon } from '@/components/ui/icons';
import type { MatchRead } from '@/types/founder';
import styles from '@/app/(dashboard)/founder/matches/MatchFeed.module.css';

export type MatchRequestFeedVariant = 'mentor' | 'investor';

interface MatchRequestFeedProps {
  variant: MatchRequestFeedVariant;
  matches: MatchRead[] | null;
  fetchError: string;
  actionError: string;
  successMessage: string;
  actionLoadingId: number | null;
  onRequest: (id: number) => void;
  onAccept: (id: number) => void;
  onDecline: (id: number) => void;
}

function getCounterpartyDisplayName(match: MatchRead): string {
  if (match.startup_name) {
    const parts: string[] = [match.startup_name];
    if (match.sector) parts.push(match.sector);
    if (match.location) parts.push(match.location);
    return parts.join(', ');
  }
  const roleName = match.candidate_role
    ? match.candidate_role.charAt(0).toUpperCase() + match.candidate_role.slice(1)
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
  if (match.candidate_role) {
    return match.candidate_role.charAt(0).toUpperCase() + match.candidate_role.slice(1);
  }
  return 'Partner';
}

export function MatchRequestFeed({
  variant,
  matches,
  fetchError,
  actionError,
  successMessage,
  actionLoadingId,
  onRequest,
  onAccept,
  onDecline,
}: MatchRequestFeedProps) {
  const emptyDesc =
    variant === 'mentor'
      ? 'Complete your mentor profile to start receiving introductions from founders.'
      : 'Complete your investor profile to start receiving introductions from founders.';
  const profileHref = variant === 'mentor' ? '/mentor/profile' : '/investor/profile';

  const renderCard = (m: MatchRead) => {
    const displayName = getCounterpartyDisplayName(m);
    const initials = getCounterpartyInitials(m);
    const roleTag = getCounterpartyRoleTag(m);
    const similarityPercent = Math.min(
      100,
      Math.max(0, Math.round(m.score > 1 ? m.score : m.score * 100))
    );

    const factorList: string[] = [];
    if (m.factors && typeof m.factors === 'object') {
      Object.entries(m.factors).forEach(([k]) => {
        const clean = k.replace(/_/g, ' ');
        factorList.push(clean.charAt(0).toUpperCase() + clean.slice(1));
      });
    }

    const isMutual = m.mutual_acceptance || (m.founder_accepted && m.candidate_accepted);
    const isDeclined = m.request_status === 'declined';
    // "incoming" = other side has accepted, logged-in user hasn't yet
    const isPendingIncoming =
      m.request_status === 'pending' && m.founder_accepted && !m.candidate_accepted;
    // "outgoing" = logged-in user has accepted, waiting on other side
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
          <div className={styles.similarityScore}>
            {similarityPercent}% Profile similarity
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
                <span>&#9993;</span> {m.contact_email || 'Contact details shared'}
              </div>
              <Button variant="secondary" size="sm" disabled>
                Connected
              </Button>
            </>
          ) : isDeclined ? (
            <>
              <div className={styles.contactNote}>
                <span>&#128274;</span> Contact details hidden
              </div>
              <Button variant="secondary" size="sm" disabled>
                Declined
              </Button>
            </>
          ) : isPendingIncoming ? (
            <>
              <div className={styles.contactNote}>
                <span>&#128274;</span> Introduction requested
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
                <span>&#128274;</span> Contact details stay hidden until both sides accept
              </div>
              <Button variant="secondary" size="sm" disabled>
                Requested
              </Button>
            </>
          ) : (
            <>
              <div className={styles.contactNote}>
                <span>&#128274;</span> Contact details stay hidden until both sides accept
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
        <div
          role="alert"
          className="flex items-start gap-2 rounded-control bg-status-error-wash border border-status-error/20 px-4 py-3 text-sm text-status-error"
        >
          <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{fetchError}</span>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-control bg-status-error-wash border border-status-error/20 px-4 py-3 text-sm text-status-error"
        >
          <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{actionError}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="rounded-control bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800"
        >
          {successMessage}
        </div>
      )}

      <div className={styles.feedList}>
        {(!matches || matches.length === 0) && !fetchError ? (
          <div className={styles.emptyFeedCard} data-testid="empty-matches-state">
            <div className={styles.emptyTitle}>No requests yet.</div>
            <div className={styles.emptyDesc}>
              {emptyDesc}{' '}
              <a href={profileHref} className="underline font-semibold text-accent">
                Go to Profile
              </a>
            </div>
          </div>
        ) : (
          matches?.map((m) => renderCard(m))
        )}
      </div>
    </>
  );
}
