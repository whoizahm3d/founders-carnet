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

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Spinner, DossierStrip } from '@/components/ui';
import { AlertCircleIcon } from '@/components/ui/icons';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import type { MatchRead } from '@/types/founder';
import styles from './TalentMatches.module.css';

function getCounterpartyDisplayName(match: MatchRead): string {
  if (match.startup_name) {
    const parts = [match.startup_name];
    if (match.sector) parts.push(match.sector);
    if (match.location) parts.push(match.location);
    return parts.join(', ');
  }
  const roleName = match.candidate_role
    ? match.candidate_role.charAt(0).toUpperCase() + match.candidate_role.slice(1)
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
  const { user, isLoading: authLoading } = useAuth();

  const [matches, setMatches] = useState<MatchRead[] | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [actionError, setActionError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);

  // Client-side filters
  const [filterType, setFilterType] = useState<'All' | 'Startups' | 'Mentors' | 'Investors'>('All');
  const [sectorFilter, setSectorFilter] = useState('All');

  const isLoading = authLoading || (!loaded && !fetchError);

  // ---------------------------------------------------------------------------
  // Load matches on mount
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (authLoading) return;

    let cancelled = false;
    const token = authStorage.getToken();

    async function loadMatches() {
      try {
        const list = await api.get<MatchRead[]>('/matching/me', { token });
        if (cancelled) return;
        setMatches(list || []);
      } catch (err) {
        if (cancelled) return;
        setFetchError(formatApiError(err, 'Failed to load matches.'));
      } finally {
        if (!cancelled) {
          setLoaded(true);
        }
      }
    }

    loadMatches().catch((err) => {
      if (!cancelled) {
        setFetchError(err instanceof Error ? err.message : 'Failed to load matches.');
        setLoaded(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [authLoading]);

  // ---------------------------------------------------------------------------
  // Action handlers
  // ---------------------------------------------------------------------------
  const handleRequestMatch = async (matchId: number) => {
    setActionError('');
    setSuccessMessage('');
    setActionLoadingId(matchId);

    try {
      const token = authStorage.getToken();
      const updated = await api.post<MatchRead>(
        `/matching/${matchId}/request`,
        {},
        { token }
      );
      setMatches((prev) => (prev ? prev.map((m) => (m.id === matchId ? updated : m)) : null));
      setSuccessMessage('Match request sent successfully.');
    } catch (err) {
      setActionError(formatApiError(err, 'Failed to request match.'));
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleAcceptMatch = async (matchId: number) => {
    setActionError('');
    setSuccessMessage('');
    setActionLoadingId(matchId);

    try {
      const token = authStorage.getToken();
      const updated = await api.post<MatchRead>(
        `/matching/${matchId}/accept`,
        {},
        { token }
      );
      setMatches((prev) => (prev ? prev.map((m) => (m.id === matchId ? updated : m)) : null));
      setSuccessMessage('Match accepted. Contact details are now shared.');
    } catch (err) {
      setActionError(formatApiError(err, 'Failed to accept match.'));
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDeclineMatch = async (matchId: number) => {
    setActionError('');
    setSuccessMessage('');
    setActionLoadingId(matchId);

    try {
      const token = authStorage.getToken();
      const updated = await api.post<MatchRead>(
        `/matching/${matchId}/decline`,
        {},
        { token }
      );
      setMatches((prev) => (prev ? prev.map((m) => (m.id === matchId ? updated : m)) : null));
      setSuccessMessage('Match declined.');
    } catch (err) {
      setActionError(formatApiError(err, 'Failed to decline match.'));
    } finally {
      setActionLoadingId(null);
    }
  };

  // ---------------------------------------------------------------------------
  // Filtering
  // ---------------------------------------------------------------------------
  const sectors = useMemo(() => {
    if (!matches) return [];
    const set = new Set<string>();
    matches.forEach((m) => {
      if (m.sector) set.add(m.sector);
    });
    return Array.from(set).sort();
  }, [matches]);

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
      if (sectorFilter !== 'All' && m.sector !== sectorFilter) {
        return false;
      }

      return true;
    });
  }, [matches, filterType, sectorFilter]);

  if (isLoading) {
    return (
      <div className="w-full flex items-center justify-center py-20">
        <Spinner size="large" />
      </div>
    );
  }

  const userInitials = user?.fullName
    ? user.fullName
        .split(' ')
        .map((n: string) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'TC';

  return (
    <div className={styles.container}>
      <DossierStrip
        label="Talent Workspace"
        context="Curated startup matches"
        initials={userInitials}
      />
      <PageHeader
        title="Matches"
        subtitle="Ecosystem introductions based on verified profile alignment and thesis fit."
      />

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

          {sectors.length > 0 && (
            <select
              value={sectorFilter}
              onChange={(e) => setSectorFilter(e.target.value)}
              className={styles.filterDropdown}
              aria-label="Filter by sector"
            >
              <option value="All">All Sectors</option>
              {sectors.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {/* Feed List */}
      <div className={styles.feedList}>
        {(!matches || matches.length === 0) && !fetchError ? (
          <div className={styles.emptyFeedCard} data-testid="empty-matches-state">
            <div className={styles.emptyTitle}>No ecosystem matches yet.</div>
            <div className={styles.emptyDesc}>
              Complete your talent profile and ecosystem preferences to start receiving introductions.{' '}
              <Link href="/talent/profile" className="underline font-semibold text-accent">
                Go to Talent Profile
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

            const factorList: string[] = [];
            if (m.factors && typeof m.factors === 'object') {
              Object.entries(m.factors).forEach(([k]) => {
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
