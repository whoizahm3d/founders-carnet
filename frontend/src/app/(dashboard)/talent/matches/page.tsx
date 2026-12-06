'use client';

/**
 * Talent Matches Feed (/talent/matches)
 * Displays verified startups, founders, and ecosystem candidates matched to the talent profile (FR-6, FR-23, NFR-6).
 * Data contracts strictly mapped to MatchRead from backend API:
 * - GET /api/v1/matching/me
 * - POST /api/v1/matching/{match_id}/request
 * - POST /api/v1/matching/{match_id}/accept
 * - POST /api/v1/matching/{match_id}/decline
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Spinner, FormMessage } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import { getRoleDisplayLabel } from '@/lib/roles';
import { FILTER_SECTOR_OPTIONS } from '@/lib/sectors';
import type { MatchRead } from '@/types/founder';
import styles from './TalentMatches.module.css';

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

function getCounterpartyDisplayName(match: MatchRead): string {
  if (match.startup_name) {
    const parts = [match.startup_name];
    if (match.sector) parts.push(match.sector);
    if (match.location) parts.push(match.location);
    return parts.join(', ');
  }
  const roleName = match.candidate_role
    ? getRoleDisplayLabel(match.candidate_role)
    : 'Startup Partner';
  const parts = [roleName];
  if (match.sector) parts.push(match.sector);
  if (match.location) parts.push(match.location);
  return parts.join(', ');
}

function getCounterpartyInitials(match: MatchRead): string {
  if (match.startup_name) {
    return match.startup_name.slice(0, 2).toUpperCase();
  }
  if (match.candidate_role) {
    return match.candidate_role.slice(0, 2).toUpperCase();
  }
  return 'SP';
}

function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 429) {
      return 'Too many requests. Please wait a moment before trying again.';
    }
    if (err.status === 502) {
      return 'Matching service is currently unavailable. Please try again later.';
    }
    if (err.status === 409) {
      return err.detail || 'A request for this match is already open or processed.';
    }
    return err.detail || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

export default function TalentMatchesPage() {
  const { isLoading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [matches, setMatches] = useState<MatchRead[] | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);

  // Client-side filters
  const [filterType, setFilterType] = useState<'All' | 'Startups' | 'Mentors' | 'Investors'>('All');
  const [sectorFilter, setSectorFilter] = useState('All');

  const isLoading = authLoading || (!loaded && !fetchError);

  // ---------------------------------------------------------------------------
  // Load matches on mount
  // ---------------------------------------------------------------------------
  const loadMatches = useCallback(async () => {
    const token = authStorage.getToken();
    try {
      const list = await api.get<MatchRead[]>('/matching/me', { token });
      setFetchError('');
      setMatches(list || []);
    } catch (err) {
      setFetchError(formatApiError(err, 'Failed to load matches.'));
    } finally {
      setLoaded(true);
    }
  }, []);

  const handleRetry = useCallback(() => {
    setFetchError('');
    setLoaded(false);
    void loadMatches().catch((err) => {
      setFetchError(err instanceof Error ? err.message : 'Failed to load matches.');
      setLoaded(true);
    });
  }, [loadMatches]);

  useEffect(() => {
    if (authLoading) return;

    void Promise.resolve().then(loadMatches);
  }, [authLoading, loadMatches]);

  // ---------------------------------------------------------------------------
  // Action handlers
  // ---------------------------------------------------------------------------
  const handleRequestMatch = async (matchId: number) => {
    setActionError('');
    setActionLoadingId(matchId);

    try {
      const token = authStorage.getToken();
      const updated = await api.post<MatchRead>(
        `/matching/${matchId}/request`,
        {},
        { token }
      );
      setMatches((prev) => (prev ? prev.map((m) => (m.id === matchId ? updated : m)) : null));
      showToast('Match request sent successfully.', 'success');
    } catch (err) {
      setActionError(formatApiError(err, 'Failed to request match.'));
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleAcceptMatch = async (matchId: number) => {
    setActionError('');
    setActionLoadingId(matchId);

    try {
      const token = authStorage.getToken();
      const updated = await api.post<MatchRead>(
        `/matching/${matchId}/accept`,
        {},
        { token }
      );
      setMatches((prev) => (prev ? prev.map((m) => (m.id === matchId ? updated : m)) : null));
      showToast('Match accepted. Contact details are now shared.', 'success');
    } catch (err) {
      setActionError(formatApiError(err, 'Failed to accept match.'));
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDeclineMatch = async (matchId: number) => {
    setActionError('');
    setActionLoadingId(matchId);

    try {
      const token = authStorage.getToken();
      const updated = await api.post<MatchRead>(
        `/matching/${matchId}/decline`,
        {},
        { token }
      );
      setMatches((prev) => (prev ? prev.map((m) => (m.id === matchId ? updated : m)) : null));
      showToast('Match declined.', 'info');
    } catch (err) {
      setActionError(formatApiError(err, 'Failed to decline match.'));
    } finally {
      setActionLoadingId(null);
    }
  };

  // ---------------------------------------------------------------------------
  // Filtering
  // ---------------------------------------------------------------------------
  const selectedSectorOption = useMemo(
    () => FILTER_SECTOR_OPTIONS.find((opt) => opt.value === sectorFilter),
    [sectorFilter]
  );

  const filteredMatches = useMemo(() => {
    if (!matches) return [];

    return matches.filter((m) => {
      // Role / category filter
      if (filterType === 'Mentors' && m.candidate_role !== 'mentor') return false;
      if (filterType === 'Investors' && m.candidate_role !== 'investor') return false;
      if (filterType === 'Startups' && m.candidate_role && m.candidate_role !== 'founder') {
        // If searching specifically for startups/founders
        return false;
      }

      // Sector filter
      if (sectorFilter !== 'All') {
        const matchSector = m.sector?.toLowerCase() ?? '';
        const targetVal = sectorFilter.toLowerCase();
        const targetLabel = selectedSectorOption?.label.toLowerCase() ?? '';
        if (matchSector !== targetVal && matchSector !== targetLabel) {
          return false;
        }
      }

      return true;
    });
  }, [matches, filterType, sectorFilter, selectedSectorOption]);

  if (isLoading) {
    return (
      <div className="w-full flex items-center justify-center py-20">
        <Spinner size="large" />
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <PageHeader
        title="Matches"
        subtitle="Ecosystem introductions based on verified profile alignment and thesis fit."
      />

      {fetchError && (
        <FormMessage variant="error" onRetry={handleRetry}>
          {fetchError}
        </FormMessage>
      )}

      {actionError && (
        <FormMessage variant="error">
          {actionError}
        </FormMessage>
      )}

      {/* Filter Row */}
      {matches && matches.length > 0 && (
        <div className={styles.filtersRow}>
          {(['All', 'Startups', 'Mentors', 'Investors'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              className={`${styles.filterPill} ${filterType === tab ? styles.filterPillActive : ''}`}
              onClick={() => setFilterType(tab)}
            >
              {tab}
            </button>
          ))}

          <select
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
            className={styles.filterDropdown}
            aria-label="Filter by sector"
          >
            <option value="All">All sectors</option>
            {FILTER_SECTOR_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Feed List */}
      <div className={styles.feedList}>
        {(!matches || matches.length === 0) && !fetchError ? (
          <div className={styles.emptyFeedCard} data-testid="empty-matches-state">
            <div className={styles.emptyTitle}>No ecosystem matches yet.</div>
            <div className={styles.emptyDesc}>
              Complete your job seeker profile and ecosystem preferences to start receiving introductions.{' '}
              <Link href="/talent/profile" className="underline font-semibold text-accent">
                Go to Job seeker profile
              </Link>
            </div>
          </div>
        ) : filteredMatches.length === 0 && !fetchError ? (
          <div className={styles.emptyFeedCard}>
            <div className={styles.emptyTitle}>No matches match your current filters.</div>
            <div className={styles.emptyDesc}>Try clearing your role or sector filter above.</div>
          </div>
        ) : (
          filteredMatches.map((m) => {
            const displayName = getCounterpartyDisplayName(m);
            const initials = getCounterpartyInitials(m);
            const similarityPercent = Math.min(
              100,
              Math.max(0, Math.round((m.score > 1 ? m.score : m.score * 100)))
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

            // Connection state logic
            const isMutual = m.mutual_acceptance || (m.founder_accepted && m.candidate_accepted);
            const isDeclined = m.request_status === 'declined';
            const isPendingOutgoing = m.request_status === 'pending' && m.candidate_accepted && !m.founder_accepted;
            const isPendingIncoming = m.request_status === 'pending' && !m.candidate_accepted && m.founder_accepted;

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
                        {m.startup_name && (
                          <span className={styles.roleTag}>Startup</span>
                        )}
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
                          onClick={() => handleDeclineMatch(m.id)}
                          disabled={actionLoadingId === m.id}
                        >
                          Decline
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleAcceptMatch(m.id)}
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
                        onClick={() => handleRequestMatch(m.id)}
                        disabled={actionLoadingId === m.id}
                      >
                        {actionLoadingId === m.id ? 'Requesting…' : 'Request match'}
                      </Button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
