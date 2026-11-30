'use client';

/**
 * Investor Founders Feed (/investor/founders)
 * Discovers verified Pakistani startup founders matched to the investor's thesis.
 * Data: GET /api/v1/matching/me — same feed as investor/requests and talent/matches.
 * Client-side filters: sector and startup stage (from match.factors or match metadata).
 * Actions: POST /matching/{id}/request (Request introduction).
 * FR-6, FR-23, NFR-6.
 *
 * There is no dedicated startup-browse endpoint; this page filters /matching/me
 * to show only startup/founder counterparties (startup_name present OR candidate_role === 'founder').
 */

import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/context/AuthContext';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Spinner, DossierStrip } from '@/components/ui';
import { AlertCircleIcon } from '@/components/ui/icons';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import type { MatchRead } from '@/types/founder';
import styles from './InvestorFounders.module.css';

function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 429) return 'Too many requests. Please wait a moment before trying again.';
    if (err.status === 502) return 'Matching service is currently unavailable. Please try again later.';
    if (err.status === 503) return 'Matching service is temporarily offline. Please try again later.';
    if (err.status === 409) return err.detail || 'A request for this match is already open or processed.';
    if (err.status === 422) return err.detail || 'Invalid request. Please check your profile and try again.';
    return err.detail || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

function getCounterpartyDisplayName(match: MatchRead): string {
  if (match.startup_name) {
    const parts: string[] = [match.startup_name];
    if (match.sector) parts.push(match.sector);
    if (match.location) parts.push(match.location);
    return parts.join(', ');
  }
  const parts: string[] = ['Founder'];
  if (match.sector) parts.push(match.sector);
  if (match.location) parts.push(match.location);
  return parts.join(', ');
}

function getCounterpartyInitials(match: MatchRead): string {
  if (match.startup_name) return match.startup_name.slice(0, 2).toUpperCase();
  return 'FO';
}

/** Returns true for matches where the counterparty is a startup or founder. */
function isFounderMatch(m: MatchRead): boolean {
  return Boolean(m.startup_name) || m.candidate_role === 'founder';
}

export default function InvestorFoundersPage() {
  const { isLoading: authLoading } = useAuth();

  const [matches, setMatches] = useState<MatchRead[] | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [actionError, setActionError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);

  // Client-side filters
  const [sectorFilter, setSectorFilter] = useState('All');
  const [stageFilter, setStageFilter] = useState('All');

  const isLoading = authLoading || (!loaded && !fetchError);

  useEffect(() => {
    if (authLoading) return;

    let cancelled = false;
    const token = authStorage.getToken();

    async function load() {
      try {
        const list = await api.get<MatchRead[]>('/matching/me', { token });
        if (!cancelled) setMatches(list || []);
      } catch (err) {
        if (!cancelled) setFetchError(formatApiError(err, 'Failed to load founders.'));
      } finally {
        if (!cancelled) setLoaded(true);
      }
    }

    load().catch((err) => {
      if (!cancelled) {
        setFetchError(err instanceof Error ? err.message : 'Failed to load founders.');
        setLoaded(true);
      }
    });

    return () => { cancelled = true; };
  }, [authLoading]);

  const handleRequest = async (matchId: number) => {
    setActionError('');
    setSuccessMessage('');
    setActionLoadingId(matchId);
    try {
      const token = authStorage.getToken();
      const updated = await api.post<MatchRead>(`/matching/${matchId}/request`, {}, { token });
      setMatches((prev) => prev ? prev.map((m) => (m.id === matchId ? updated : m)) : null);
      setSuccessMessage('Introduction request sent successfully.');
    } catch (err) {
      setActionError(formatApiError(err, 'Failed to send request.'));
    } finally {
      setActionLoadingId(null);
    }
  };

  // Derive available sector values from the founder-only subset
  const founderMatches = useMemo(() => {
    if (!matches) return [];
    return matches.filter(isFounderMatch);
  }, [matches]);

  const sectors = useMemo(() => {
    const set = new Set<string>();
    founderMatches.forEach((m) => { if (m.sector) set.add(m.sector); });
    return Array.from(set).sort();
  }, [founderMatches]);

  // Stage is derived from match.factors keys that look like "*stage*"
  const stages = useMemo(() => {
    const set = new Set<string>();
    founderMatches.forEach((m) => {
      if (m.factors && typeof m.factors === 'object') {
        Object.keys(m.factors).forEach((k) => {
          if (k.toLowerCase().includes('stage')) {
            // Strip the prefix: "stage_idea" → "idea"
            const val = k.replace(/stage[_-]?/i, '');
            if (val) set.add(val);
          }
        });
      }
    });
    return Array.from(set).sort();
  }, [founderMatches]);

  const filteredMatches = useMemo(() => {
    return founderMatches.filter((m) => {
      if (sectorFilter !== 'All' && m.sector !== sectorFilter) return false;
      if (stageFilter !== 'All') {
        // Check whether a stage factor key containing the stage value exists
        const hasStage =
          m.factors &&
          Object.keys(m.factors).some(
            (k) =>
              k.toLowerCase().includes('stage') &&
              k.toLowerCase().includes(stageFilter.toLowerCase())
          );
        if (!hasStage) return false;
      }
      return true;
    });
  }, [founderMatches, sectorFilter, stageFilter]);

  if (isLoading) {
    return (
      <div className="w-full flex items-center justify-center py-20">
        <Spinner size="large" />
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <DossierStrip label="Investor Workspace" />
      <PageHeader
        title="Founders"
        subtitle="Discover verified Pakistani startup founders meeting your investment thesis."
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

      {/* Filters */}
      {founderMatches.length > 0 && (
        <div className={styles.filtersRow}>
          {sectors.length > 0 && (
            <select
              value={sectorFilter}
              onChange={(e) => setSectorFilter(e.target.value)}
              className={styles.filterDropdown}
              aria-label="Filter by sector"
              data-testid="sector-filter"
            >
              <option value="All">All Sectors</option>
              {sectors.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          )}

          {stages.length > 0 && (
            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className={styles.filterDropdown}
              aria-label="Filter by stage"
              data-testid="stage-filter"
            >
              <option value="All">All Stages</option>
              {stages.map((s) => (
                <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
              ))}
            </select>
          )}
        </div>
      )}

      {/* Feed list */}
      <div className={styles.feedList}>
        {founderMatches.length === 0 && !fetchError ? (
          <div className={styles.emptyFeedCard} data-testid="empty-matches-state">
            <div className={styles.emptyTitle}>No founder matches yet.</div>
            <div className={styles.emptyDesc}>
              Complete your investor profile to start receiving founder introductions.{' '}
              <a href="/investor/profile" className="underline font-semibold text-accent">
                Go to Profile
              </a>
            </div>
          </div>
        ) : filteredMatches.length === 0 && !fetchError ? (
          <div className={styles.emptyFeedCard}>
            <div className={styles.emptyTitle}>No founders match your current filters.</div>
            <div className={styles.emptyDesc}>Try clearing your sector or stage filter above.</div>
          </div>
        ) : (
          filteredMatches.map((m) => {
            const displayName = getCounterpartyDisplayName(m);
            const initials = getCounterpartyInitials(m);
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
                        <span className={styles.roleTag}>Startup</span>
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
                      <span key={f} className={styles.factorTag}>{f}</span>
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
                        onClick={() => handleRequest(m.id)}
                        disabled={actionLoadingId === m.id}
                      >
                        {actionLoadingId === m.id ? 'Requesting…' : 'Request introduction'}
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
