'use client';

/**
 * Founder Matches Feed (/founder/matches)
 * Displays ecosystem candidates matched to the founder's startup.
 * Data contracts strictly mapped to MatchRead from backend API:
 * - GET /api/v1/founders/me/startups
 * - GET /api/v1/matching/startups/{startup_id}?top_k=3
 * - POST /api/v1/matching/{match_id}/request
 * - POST /api/v1/matching/{match_id}/accept
 * - POST /api/v1/matching/{match_id}/decline
 */

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Spinner, FormMessage } from '@/components/ui';
import { useToast } from '@/context/ToastContext';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import { getRoleDisplayLabel } from '@/lib/roles';
import { FILTER_SECTOR_OPTIONS } from '@/lib/sectors';
import type { StartupRead, MatchRead } from '@/types/founder';
import styles from './MatchFeed.module.css';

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

function getCandidateDisplayName(candidateRole: string, sector: string, location: string): string {
  const roleName = candidateRole ? getRoleDisplayLabel(candidateRole) : 'Candidate';
  const parts = [roleName];
  if (sector) parts.push(sector);
  if (location) parts.push(location);
  return parts.join(', ');
}

function getCandidateInitials(candidateRole: string): string {
  if (!candidateRole) return 'VC';
  return candidateRole.slice(0, 2).toUpperCase();
}

export default function FounderMatchesPage() {
  const { showToast } = useToast();
  const [startup, setStartup] = useState<StartupRead | null>(null);
  const [matches, setMatches] = useState<MatchRead[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);
  const [error, setError] = useState('');

  // Filters
  const [filterType, setFilterType] = useState<'All' | 'Mentors' | 'Investors'>('All');
  const [sectorFilter, setSectorFilter] = useState('All');

  const loadData = useCallback(async () => {
    const token = authStorage.getToken();
    try {
      const startups = await api.get<StartupRead[]>('/founders/me/startups', { token });
      setError('');
      const activeStartup = startups.length > 0 ? startups[0] : null;

      setStartup(activeStartup);

      if (activeStartup) {
        try {
          const list = await api.get<MatchRead[]>(
            `/matching/startups/${activeStartup.id}`,
            { token }
          );
          setMatches(list || []);
        } catch (matchErr) {
          if (matchErr instanceof ApiError && matchErr.status === 404) {
            setMatches([]);
          } else {
            throw matchErr;
          }
        }
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
          setError('Too many requests. Please wait a moment before trying again.');
        } else if (err.status === 502) {
          setError('Matching service is currently unavailable. Please try again later.');
        } else if (err.status === 503) {
          setError('Service is temporarily unavailable. Please try again shortly.');
        } else {
          setError(err.detail || 'Unable to load matches.');
        }
      } else {
        setError(err instanceof Error ? err.message : 'Failed to load matches.');
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleRetry = useCallback(() => {
    setError('');
    setIsLoading(true);
    void loadData().catch((err) => {
      setError(err instanceof Error ? err.message : 'Failed to load matches.');
      setIsLoading(false);
    });
  }, [loadData]);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);

  const handleRequestMatch = async (matchId: number) => {
    setError('');
    setActionLoadingId(matchId);

    try {
      const token = authStorage.getToken();
      const updated = await api.post<MatchRead>(
        `/matching/${matchId}/request`,
        {},
        { token }
      );
      setMatches((prev) => prev.map((m) => (m.id === matchId ? updated : m)));
      showToast('Match request sent successfully.', 'success');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setError(err.detail || 'A request for this match is already open or processed.');
        } else {
          setError(err.detail || 'Failed to request match.');
        }
      } else {
        setError(err instanceof Error ? err.message : 'Action failed.');
      }
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleAcceptMatch = async (matchId: number) => {
    setError('');
    setActionLoadingId(matchId);

    try {
      const token = authStorage.getToken();
      const updated = await api.post<MatchRead>(
        `/matching/${matchId}/accept`,
        {},
        { token }
      );
      setMatches((prev) => prev.map((m) => (m.id === matchId ? updated : m)));
      showToast('Match accepted.', 'success');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail || 'Failed to accept match.');
      } else {
        setError(err instanceof Error ? err.message : 'Action failed.');
      }
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDeclineMatch = async (matchId: number) => {
    setError('');
    setActionLoadingId(matchId);

    try {
      const token = authStorage.getToken();
      const updated = await api.post<MatchRead>(
        `/matching/${matchId}/decline`,
        {},
        { token }
      );
      setMatches((prev) => prev.map((m) => (m.id === matchId ? updated : m)));
      showToast('Match request declined.', 'info');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail || 'Failed to decline match.');
      } else {
        setError(err instanceof Error ? err.message : 'Action failed.');
      }
    } finally {
      setActionLoadingId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="w-full flex items-center justify-center py-20">
        <Spinner size="large" />
      </div>
    );
  }

  // Empty state: no startup registered yet
  if (!startup) {
    return (
      <div className={styles.container}>
        <PageHeader
          title="Matches"
          subtitle="Ranked by sector, stage, and expertise fit. Percentages show profile similarity, not the likelihood of a successful match."
        />
        <div className="p-8 rounded-card border border-row-line bg-card text-center max-w-xl mx-auto my-8 space-y-4 shadow-sm">
          <p className="text-base text-text-secondary">
            Add your startup profile first.
          </p>
          <p className="text-sm text-text-muted">
            Startup details and evaluation metrics are required to calculate cosine similarity against ecosystem profiles.
          </p>
          <Link href="/founder/profile">
            <Button variant="primary">Go to startup profile</Button>
          </Link>
        </div>
      </div>
    );
  }

  // Filter logic
  const selectedSectorOption = FILTER_SECTOR_OPTIONS.find((opt) => opt.value === sectorFilter);
  const filteredMatches = matches.filter((m) => {
    if (filterType === 'Mentors' && m.candidate_role?.toLowerCase() !== 'mentor') return false;
    if (filterType === 'Investors' && m.candidate_role?.toLowerCase() !== 'investor') return false;
    if (sectorFilter !== 'All') {
      const matchSector = m.sector?.toLowerCase() ?? '';
      const targetVal = sectorFilter.toLowerCase();
      const targetLabel = selectedSectorOption?.label.toLowerCase() ?? '';
      if (matchSector !== targetVal && matchSector !== targetLabel) return false;
    }
    return true;
  });

  return (
    <div className={styles.container}>
      <PageHeader
        title="Matches"
        subtitle="Ranked by sector, stage, and expertise fit. Percentages show profile similarity, not the likelihood of a successful match. Contact details stay hidden until both sides accept."
      />

      {error && (
        <FormMessage variant="error" onRetry={handleRetry}>
          {error}
        </FormMessage>
      )}

      {/* Filter Row */}
      <div className={styles.filtersRow}>
        <div className={styles.filterPillsGroup}>
          <button
            type="button"
            className={`${styles.filterPill} ${filterType === 'All' ? styles.filterPillActive : ''}`}
            onClick={() => setFilterType('All')}
          >
            All
          </button>
          <button
            type="button"
            className={`${styles.filterPill} ${filterType === 'Mentors' ? styles.filterPillActive : ''}`}
            onClick={() => setFilterType('Mentors')}
          >
            Mentors
          </button>
          <button
            type="button"
            className={`${styles.filterPill} ${filterType === 'Investors' ? styles.filterPillActive : ''}`}
            onClick={() => setFilterType('Investors')}
          >
            Investors
          </button>
        </div>

        <select
          value={sectorFilter}
          onChange={(e) => setSectorFilter(e.target.value)}
          className={styles.filterDropdown}
          aria-label="Filter by sector"
        >
          <option value="All">All sectors</option>
          {FILTER_SECTOR_OPTIONS.map((sec) => (
            <option key={sec.value} value={sec.value}>
              {sec.label}
            </option>
          ))}
        </select>
      </div>

      {/* Match Feed Cards */}
      <div className={styles.feedList}>
        {filteredMatches.length === 0 ? (
          <div className={styles.emptyFeedCard}>
            <div className={styles.emptyTitle}>No matching profiles found.</div>
            <div className={styles.emptyDesc}>
              Matches require profile similarity and readiness evaluation. Refine your profile details to discover new connections.{' '}
              <Link href="/founder/profile" className="underline font-semibold text-accent">
                Update startup profile
              </Link>
            </div>
          </div>
        ) : (
          filteredMatches.map((m) => {
            const displayName = getCandidateDisplayName(m.candidate_role, m.sector, m.location);
            const initials = getCandidateInitials(m.candidate_role);
            const similarityPercent = Math.round((m.semantic_similarity ?? 0) * 100);

            // Factor tags formatting
            const isInvestor = m.candidate_role?.toLowerCase() === 'investor';
            const factorList: string[] = [];
            if (m.factors && typeof m.factors === 'object') {
              for (const [key, val] of Object.entries(m.factors)) {
                if (key === 'ticket_fit' && !isInvestor) continue;
                if (typeof val === 'number' && val > 0) {
                  const cleanKey = key.replace(/_/g, ' ');
                  factorList.push(`${cleanKey}: ${Math.round(val * 100)}%`);
                }
              }
            }

            const isMutual = m.mutual_acceptance || (m.founder_accepted && m.candidate_accepted);
            const isPendingIncoming = m.request_status === 'pending' && !m.founder_accepted && m.candidate_accepted;
            const isPendingOutgoing = m.request_status === 'pending' && m.founder_accepted && !m.candidate_accepted;
            const isDeclined = m.request_status === 'declined';

            return (
              <div key={m.id} className={styles.matchFeedCard} data-testid={`match-card-${m.id}`}>
                <div className={styles.cardTopRow}>
                  <div className={styles.userBioRow}>
                    <div className={styles.avatarCircle}>{initials}</div>
                    <div className={styles.userNameArea}>
                      <div className={styles.nameRow}>
                        <span className={styles.nameText}>{displayName}</span>
                        <span className={styles.roleTag}>
                          {m.candidate_role ? getRoleDisplayLabel(m.candidate_role) : ''}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className={styles.similarityScore}>{similarityPercent}% similarity</div>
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
                        <LockIcon /> Candidate requested connection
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
                        <LockIcon /> Contact revealed on mutual accept
                      </div>
                      <Button variant="secondary" size="sm" disabled>
                        Requested
                      </Button>
                    </>
                  ) : (
                    <>
                      <div className={styles.contactNote}>
                        <LockIcon /> Contact revealed on mutual accept
                      </div>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleRequestMatch(m.id)}
                        disabled={actionLoadingId === m.id}
                      >
                        {actionLoadingId === m.id ? 'Requesting...' : 'Request match'}
                      </Button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}

        {/* Empty state bottom card */}
        {filteredMatches.length > 0 && (
          <div className={styles.emptyFeedCard}>
            <div className={styles.emptyTitle}>No more matches yet.</div>
            <div className={styles.emptyDesc}>Complete your profile to see more.</div>
          </div>
        )}
      </div>
    </div>
  );
}
