'use client';

/**
 * Founder Startup Readiness Score (/founder/readiness)
 * Displays uncalibrated rubric evaluation across 7 core dimensions (FR-2).
 * Sourced from backend:
 * - GET /api/v1/founders/me/startups
 * - GET /api/v1/startups/{startup_id}/readiness
 * - POST /api/v1/startups/{startup_id}/readiness
 */

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useToast } from '@/context/ToastContext';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge, Button, Card, Spinner } from '@/components/ui';
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckIcon,
  ChevronDownIcon,
} from '@/components/ui/icons';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import {
  computeReadinessAverage,
  formatDimensionLabel,
  getReadinessLevel,
  READINESS_LEVELS,
  scoreToPercent,
  sortReadinessChronologically,
} from '@/lib/readiness';
import type {
  ActionItemRead,
  StartupRead,
  ReadinessRead,
  DimensionResult,
  DimensionKey,
} from '@/types/founder';
import styles from './ReadinessScore.module.css';

const DIMENSION_CONFIG: Record<DimensionKey, { label: string; order: number }> = {
  problem_clarity: { label: 'Problem clarity', order: 1 },
  market_definition: { label: 'Market definition', order: 2 },
  differentiation: { label: 'Differentiation', order: 3 },
  business_model_coherence: { label: 'Business model', order: 4 },
  traction: { label: 'Traction', order: 5 },
  team: { label: 'Team', order: 6 },
  scalability: { label: 'Scalability', order: 7 },
};

function formatDimensionTitle(dimension: DimensionKey): string {
  return DIMENSION_CONFIG[dimension]?.label || dimension.replace(/_/g, ' ');
}

export default function ReadinessScorePage() {
  const { showToast } = useToast();
  const [startup, setStartup] = useState<StartupRead | null>(null);
  const [readinessHistory, setReadinessHistory] = useState<ReadinessRead[]>([]);
  const [readiness, setReadiness] = useState<ReadinessRead | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAssessing, setIsAssessing] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [completedActionsTotal, setCompletedActionsTotal] = useState(0);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  useEffect(() => {
    let cancelled = false;
    const token = authStorage.getToken();

    async function loadData() {
      try {
        setIsLoading(true);
        setError('');

        const startups = await api.get<StartupRead[]>('/founders/me/startups', { token });
        const activeStartup = startups.length > 0 ? startups[0] : null;

        if (cancelled) return;
        setStartup(activeStartup);

        if (activeStartup) {
          try {
            const [history, actionItems] = await Promise.all([
              api.get<ReadinessRead[]>(
                `/startups/${activeStartup.id}/readiness?limit=10`,
                { token }
              ),
              api.get<ActionItemRead[]>('/founders/me/action-items', { token }).catch(() => []),
            ]);
            if (!cancelled) {
              setCompletedActionsTotal(
                (actionItems || []).filter((item) => item.status === 'done').length
              );
              if (history && history.length > 0) {
                const sorted = sortReadinessChronologically(history);
                setReadinessHistory(sorted);
                setReadiness(sorted[sorted.length - 1]);
              }
            }
          } catch (historyErr) {
            if (historyErr instanceof ApiError && historyErr.status === 404) {
              if (!cancelled) setReadiness(null);
            } else {
              throw historyErr;
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          if (err instanceof ApiError) {
            if (err.status === 429) {
              setError('Too many requests. Please wait a moment before trying again.');
            } else if (err.status === 502) {
              setError('The readiness evaluation service is currently unavailable. Please try again later.');
            } else if (err.status === 503) {
              setError('Service is temporarily unavailable. Please try again shortly.');
            } else {
              setError(err.detail || 'Unable to load readiness assessment.');
            }
          } else {
            setError(err instanceof Error ? err.message : 'Failed to load readiness data.');
          }
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadData();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRunAssessment = async () => {
    if (!startup) return;
    setError('');
    setSuccessMessage('');

    try {
      setIsAssessing(true);
      const token = authStorage.getToken();
      const updated = await api.post<ReadinessRead>(
        `/startups/${startup.id}/readiness`,
        {},
        { token }
      );
      setReadiness(updated);
      setReadinessHistory((prev) =>
        sortReadinessChronologically([...prev.filter((item) => item.id !== updated.id), updated])
      );
      setLiveAnnouncement(
        `Readiness score recalculated: ${computeReadinessAverage(updated).toFixed(1)} out of 5.`
      );
      showToast('Readiness score updated successfully.', 'success');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
          setError('Too many requests. Please wait a moment before running another assessment.');
        } else if (err.status === 502) {
          setError('Readiness assessment could not be generated. Please try again later.');
        } else if (err.status === 503) {
          setError('Service is temporarily unavailable. Please try again shortly.');
        } else {
          setError(err.detail || 'Failed to generate readiness score.');
        }
      } else {
        setError(err instanceof Error ? err.message : 'Assessment request failed.');
      }
    } finally {
      setIsAssessing(false);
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
          title="Readiness score"
          subtitle="A rubric-based guide to where your startup stands. It is not a funding probability."
        />
        <div className="p-8 rounded-card border border-hairline bg-card text-center max-w-xl mx-auto my-8 space-y-4">
          <p className="text-base text-text-secondary">
            Add your startup profile first.
          </p>
          <p className="text-sm text-text-muted">
            The readiness evaluation analyzes your problem statement, business model, stage, traction, and team background.
          </p>
          <Link href="/founder/profile">
            <Button variant="primary">Go to startup profile</Button>
          </Link>
        </div>
      </div>
    );
  }

  const dimensions: DimensionResult[] = readiness?.result?.dimensions
    ? [...readiness.result.dimensions].sort((a, b) => {
        const orderA = DIMENSION_CONFIG[a.dimension]?.order ?? 99;
        const orderB = DIMENSION_CONFIG[b.dimension]?.order ?? 99;
        return orderA - orderB;
      })
    : [];

  const averageScore = dimensions.length > 0
    ? (dimensions.reduce((acc, d) => acc + d.score, 0) / dimensions.length).toFixed(1)
    : null;

  const sortedByScore = [...dimensions].sort((a, b) => b.score - a.score);
  const leadDim = sortedByScore.length > 0 ? sortedByScore[0] : null;
  const hurdleDim = sortedByScore.length > 1 ? sortedByScore[sortedByScore.length - 1] : null;

  const numScore = averageScore ? parseFloat(averageScore) : 0;
  const tierLabel = getReadinessLevel(numScore);
  const gaugePercent = averageScore ? scoreToPercent(numScore) : 0;

  return (
    <div className={styles.container}>
      <PageHeader
        title="Readiness score"
        subtitle="A rubric-based guide to where your startup stands. It is not a funding probability."
      />

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 px-4 py-3 rounded-control bg-card border border-row-line text-base text-status-error"
        >
          <span>{error}</span>
          {startup && (
            <button
              type="button"
              onClick={handleRunAssessment}
              disabled={isAssessing}
              className="text-base font-semibold text-ink underline hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm min-h-[44px] px-2"
            >
              Try again
            </button>
          )}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="px-4 py-2 text-sm text-text-secondary font-medium transition-opacity duration-300"
        >
          {successMessage}
        </div>
      )}

      {dimensions.length === 0 ? (
        <div className="p-8 rounded-card border border-row-line bg-card text-center max-w-xl mx-auto my-8 space-y-4 shadow-sm">
          <p className="text-base text-text-primary font-medium">
            No readiness score evaluated yet.
          </p>
          <p className="text-sm text-text-secondary leading-relaxed">
            Run an assessment to evaluate your startup across the 7 core dimensions. This provides structured feedback to help you prepare for discussions with mentors and investors.
          </p>
          <Button
            variant="primary"
            onClick={handleRunAssessment}
            disabled={isAssessing}
          >
            {isAssessing ? 'Evaluating...' : 'Run assessment'}
          </Button>
        </div>
      ) : (
        <>
          {/* 2. Hero Ink Monolith Card */}
          <div className={styles.monolithCard}>
            <div className={styles.monolithGlow} />

            <div className={styles.monolithHeader}>
              <div className={styles.rubricMeta}>
                <span>READINESS RUBRIC</span>
              </div>
              <span className={styles.rubricDimensionCount}>Average across 7 dimensions</span>
            </div>

            <div className={styles.scoreRow}>
              <div className={styles.scoreLeft}>
                <div className={styles.scoreNumeralWrap}>
                  <span className={styles.bigScore}>
                    {averageScore} <span className={styles.scoreDenominator}>/ 5</span>
                  </span>
                  <span className={styles.tierPill}>{tierLabel}</span>
                </div>
                <p className={styles.honestyNotice}>
                  <CheckIcon size={16} /> A rubric guide, not a funding probability.
                </p>
              </div>

              {/* Quick summary pills */}
              <div className={styles.summaryPillsGrid}>
                {leadDim && (
                  <div className={styles.summaryPillCard}>
                    <span className={styles.summaryPillLabel}>LEAD STRENGTH</span>
                    <span className={styles.summaryPillValue}>
                      {formatDimensionTitle(leadDim.dimension)} ({leadDim.score}/5)
                    </span>
                  </div>
                )}
                {hurdleDim && (
                  <div className={styles.summaryPillCard}>
                    <span className={styles.summaryPillLabel}>CHIEF HURDLE</span>
                    <span className={`${styles.summaryPillValue} ${styles.summaryPillHurdle}`}>
                      {formatDimensionTitle(hurdleDim.dimension)} ({hurdleDim.score}/5)
                    </span>
                  </div>
                )}
                <div className={styles.summaryPillCard}>
                  <span className={styles.summaryPillLabel}>RUBRIC SUMMARY</span>
                  <span className={styles.summaryPillValue}>7 dimensions scored</span>
                </div>
              </div>
            </div>

            {/* 1 to 5 Visual Ruler Gauge Bar */}
            <div className={styles.gaugeContainer}>
              <div className={styles.gaugeTrack}>
                <div
                  className={styles.gaugeBar}
                  style={{ width: `${gaugePercent}%` }}
                  data-testid="readiness-ruler-fill"
                />
              </div>
              <div className={styles.rulerTicks}>
                {READINESS_LEVELS.map((lvl, idx) => {
                  const pct = idx * 25;
                  const posClass =
                    idx === 0
                      ? styles.rulerTickStart
                      : idx === READINESS_LEVELS.length - 1
                        ? styles.rulerTickEnd
                        : styles.rulerTickCenter;
                  const posStyle =
                    idx === READINESS_LEVELS.length - 1 ? undefined : { left: `${pct}%` };
                  return (
                    <div
                      key={lvl.level}
                      className={`${styles.rulerTick} ${posClass}`}
                      style={posStyle}
                    >
                      <span className={styles.tickMark} aria-hidden="true" />
                      <span className={styles.tickNumber}>{lvl.level}.0</span>
                      <span className={styles.tickLabel}>{lvl.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Monolith Footer Actions */}
            <div className={styles.monolithFooter}>
              <div className="space-y-1">
                <p className={styles.footerMeta}>
                  Evaluated across 7 venture dimensions · Updated from your startup profile
                </p>
                <p className={styles.footerMeta}>
                  A rubric guide, not a funding probability. Progress you report is self-reported and used as context.
                </p>
              </div>
              <div className={styles.footerActions}>
                <Button
                  variant="secondary"
                  onDark
                  onClick={handleRunAssessment}
                  disabled={isAssessing}
                  className="min-h-[44px]"
                >
                  {isAssessing ? 'Recalculating...' : 'Recalculate with my progress'}
                </Button>
                <Link href="/founder/pitch">
                  <Button variant="primary" onDark className="min-h-[44px]">
                    Practice your pitch
                  </Button>
                </Link>
              </div>
            </div>
          </div>

          <div aria-live="polite" className="sr-only">
            {liveAnnouncement}
          </div>

          {readiness?.since_last_score && (
            <Card
              variant="white"
              padding="default"
              className="border border-hairline space-y-4"
              data-testid="since-last-score-card"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-ink">Since your last score</h2>
                  <p className="text-sm text-text-secondary">
                    Previous average: {readiness.since_last_score.previous_score.toFixed(1)} / 5
                  </p>
                </div>
                {(() => {
                  const delta = readiness.since_last_score.overall_delta;
                  const label = delta > 0 ? 'Up' : delta < 0 ? 'Down' : 'Flat';
                  const variant = delta > 0 ? 'success' : delta < 0 ? 'warning' : 'default';
                  const icon =
                    delta > 0 ? (
                      <ArrowUpRightIcon size={14} />
                    ) : delta < 0 ? (
                      <ChevronDownIcon size={14} />
                    ) : (
                      <ArrowRightIcon size={14} />
                    );
                  const signed = delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1);
                  return (
                    <Badge variant={variant} icon={icon} data-testid="overall-delta-badge">
                      {label} ({signed})
                    </Badge>
                  );
                })()}
              </div>

              <div className="flex flex-wrap gap-3 text-sm text-text-secondary">
                <span>
                  <strong className="text-ink">
                    {readiness.since_last_score.completed_actions_count}
                  </strong>{' '}
                  actions completed
                </span>
                <span>·</span>
                <span>
                  <strong className="text-ink">
                    {readiness.since_last_score.practice_sessions_count}
                  </strong>{' '}
                  practice sessions
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {Object.entries(readiness.since_last_score.dimension_deltas).map(
                  ([dimKey, delta]) => (
                    <Badge
                      key={dimKey}
                      variant={delta > 0 ? 'success' : delta < 0 ? 'warning' : 'default'}
                    >
                      {formatDimensionLabel(dimKey)}{' '}
                      {delta > 0 ? `+${delta}` : String(delta)}
                    </Badge>
                  )
                )}
              </div>

              {!readiness.since_last_score.evidence_used && completedActionsTotal > 0 && (
                <p className="text-sm font-medium text-accent">
                  Recalculate to include your completed actions.
                </p>
              )}

              {!readiness.since_last_score.profile_changed_since_last_score &&
                (completedActionsTotal > 0 ||
                  readiness.since_last_score.completed_actions_count > 0) && (
                  <p className="text-sm text-text-secondary">
                    Your profile has not changed since the last score. Update it to reflect finished
                    work.{' '}
                    <Link href="/founder/profile" className="underline font-semibold text-ink">
                      Update startup profile
                    </Link>
                  </p>
                )}
            </Card>
          )}

          {readinessHistory.length > 1 && (
            <div className="space-y-3">
              <Button
                type="button"
                variant="secondary"
                onDark
                aria-expanded={showHistory}
                onClick={() => setShowHistory((prev) => !prev)}
              >
                {showHistory ? 'Hide score history' : 'View score history'}
              </Button>
              {showHistory && (
                <Card variant="white" padding="default" className="border border-hairline">
                  <div className="space-y-3" data-testid="readiness-history-line">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-base font-semibold text-ink">Readiness score history</h2>
                      <span className="font-mono text-xs uppercase tracking-[0.05em] text-text-muted">
                        Oldest to newest
                      </span>
                    </div>
                    <ol className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {readinessHistory.map((entry) => {
                        const avg = computeReadinessAverage(entry).toFixed(1);
                        const dateLabel = new Date(entry.created_at).toLocaleDateString('en-PK', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        });
                        return (
                          <li
                            key={entry.id}
                            data-testid="readiness-history-point"
                            data-created-at={entry.created_at}
                            className="rounded-control border border-hairline bg-fill px-3.5 py-2.5 flex items-center justify-between gap-2"
                          >
                            <span className="font-mono text-xs text-text-secondary">{dateLabel}</span>
                            <span className="font-mono text-sm font-bold text-ink">{avg} / 5</span>
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                </Card>
              )}
            </div>
          )}

          {/* 2b. How to read your readiness guide (separate equal-height cards) */}
          <section aria-label="How to read your readiness guide" className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
              <h2 className="text-2xl font-bold text-white tracking-tight">
                How to read your readiness guide
              </h2>
              <p className="text-sm text-white/80">
                A rubric guide, not a funding probability.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
              <Card variant="white" padding="default" className="h-full flex flex-col justify-between space-y-3">
                <div className="space-y-2">
                  <h3 className="text-lg font-semibold text-ink">What the rubric measures</h3>
                  <ul className="space-y-1.5 text-base text-text-secondary leading-relaxed">
                    <li><span className="font-semibold text-ink">Problem clarity:</span> whether the customer pain is specific and urgent.</li>
                    <li><span className="font-semibold text-ink">Market definition:</span> who the target customer is and reachable segment size.</li>
                    <li><span className="font-semibold text-ink">Differentiation:</span> what makes your approach distinct from alternatives.</li>
                    <li><span className="font-semibold text-ink">Business model:</span> how you price, deliver value, and cover unit costs.</li>
                    <li><span className="font-semibold text-ink">Traction:</span> observed active users, pilots, or revenue.</li>
                    <li><span className="font-semibold text-ink">Team:</span> founder and team capability to build and sell.</li>
                    <li><span className="font-semibold text-ink">Scalability:</span> whether growth repeats without costs rising as fast.</li>
                  </ul>
                </div>
              </Card>

              <Card variant="white" padding="default" className="h-full flex flex-col justify-between space-y-3">
                <div className="space-y-2">
                  <h3 className="text-lg font-semibold text-ink">How the 1 to 5 scale maps to levels</h3>
                  <ul className="space-y-1.5 text-base text-text-secondary leading-relaxed">
                    {READINESS_LEVELS.map((lvl) => (
                      <li key={lvl.level}>
                        <span className="font-semibold text-ink">
                          {lvl.level} {lvl.label}:
                        </span>{' '}
                        {lvl.description}
                      </li>
                    ))}
                  </ul>
                </div>
              </Card>

              <Card variant="white" padding="default" className="h-full flex flex-col justify-between space-y-3">
                <div className="space-y-2">
                  <h3 className="text-lg font-semibold text-ink">How stage affects expectations</h3>
                  <p className="text-base text-text-secondary leading-relaxed">
                    Idea and MVP startups are not expected to have mature revenue. Early on, problem clarity, target customer, and differentiation carry the most weight. Growth and scaling startups are evaluated more heavily on traction, unit economics, and repeatable acquisition.
                  </p>
                </div>
              </Card>

              <Card variant="white" padding="default" className="h-full flex flex-col justify-between space-y-3">
                <div className="space-y-2">
                  <h3 className="text-lg font-semibold text-ink">How to read your result</h3>
                  <ul className="space-y-1.5 text-base text-text-secondary leading-relaxed">
                    {READINESS_LEVELS.map((lvl) => (
                      <li key={lvl.level}>
                        <span className="font-semibold text-ink">
                          {lvl.range} ({lvl.label}):
                        </span>{' '}
                        {lvl.level === '1'
                          ? 'focus on customer discovery and problem validation.'
                          : lvl.level === '2'
                            ? 'test an MVP with real users and sharpen your value proposition.'
                            : lvl.level === '3'
                              ? 'convert early pilots into paying customers and document channels.'
                              : lvl.level === '4'
                                ? 'strengthen retention, margins, and key hires.'
                                : 'maintain metric discipline and prepare diligence materials.'}
                      </li>
                    ))}
                  </ul>
                </div>
              </Card>

              <Card variant="white" padding="default" className="h-full lg:col-span-2 flex flex-col justify-between space-y-4">
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <h3 className="text-lg font-semibold text-ink">How to improve it</h3>
                    <p className="text-base text-text-secondary leading-relaxed">
                      Use your lowest-scoring dimensions to decide what to strengthen before your next evaluation.
                    </p>
                  </div>

                  <ol className="space-y-1.5 list-decimal pl-5 text-base text-text-secondary leading-relaxed">
                    <li>Find your lowest-scoring dimension and read its suggested next action below.</li>
                    <li>Add concrete evidence to your startup profile such as pilot counts, revenue in PKR, and customer interviews.</li>
                    <li>Run an investor-persona pitch practice session to test your story.</li>
                    <li>Recalculate your score after meaningful changes.</li>
                    <li>Revisit every few weeks as the product and traction change.</li>
                  </ol>

                  <div className="space-y-1.5 pt-2 border-t border-row-line">
                    <h4 className="text-base font-semibold text-ink">What each lowest dimension usually needs</h4>
                    <ul className="space-y-1 text-base text-text-secondary leading-relaxed">
                      <li><span className="font-semibold text-ink">Problem clarity:</span> name the exact customer role, the workflow bottleneck, and how often it happens.</li>
                      <li><span className="font-semibold text-ink">Market definition:</span> narrow down your first reachable customer segment in Pakistan before citing broad totals.</li>
                      <li><span className="font-semibold text-ink">Differentiation:</span> state what users do today and why your product is meaningfully better or faster.</li>
                      <li><span className="font-semibold text-ink">Business model:</span> clarify who pays, the price in PKR, and direct unit costs.</li>
                      <li><span className="font-semibold text-ink">Traction:</span> record observed pilots, active users, repeat usage, or monthly revenue.</li>
                      <li><span className="font-semibold text-ink">Team:</span> highlight relevant domain execution and how key technical or sales gaps are covered.</li>
                      <li><span className="font-semibold text-ink">Scalability:</span> explain how onboarding and delivery scale without linear headcount growth.</li>
                    </ul>
                  </div>
                </div>
                <p className="text-sm text-text-muted pt-2 border-t border-row-line">
                  A rubric guide, not a funding probability.
                </p>
              </Card>
            </div>
          </section>

          {/* 3. Main White Card: Seven Dimensions Ledger List */}
          <div className={styles.dimensionsCard}>
            <div className={styles.dimensionsCardHeader}>
              <span className={styles.frameworkLabel}>Diagnostic framework</span>
              <h2 className={styles.dimensionsCardTitle}>
                Venture evaluation <span className="font-serif italic font-normal text-accent">dimensions</span>
              </h2>
              <p className={styles.dimensionsCardSubtitle}>
                Detailed breakdown across the seven readiness dimensions. Rubric criteria guide your preparation.
              </p>
            </div>

            <div className={styles.dimensionsList}>
              {dimensions.map((dim, idx) => {
                const indexNum = String(idx + 1).padStart(2, '0');
                const dimPercent = (dim.score / 5) * 100;
                return (
                  <div key={dim.dimension} className={styles.dimensionRow}>
                    <div className={styles.dimensionMain}>
                      <span className={styles.dimensionIndex}>{indexNum}</span>
                      <div className={styles.dimensionInfo}>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className={styles.dimensionTitle}>{formatDimensionTitle(dim.dimension)}</h3>
                          {dim.cites_evidence &&
                            (readiness?.since_last_score?.dimension_deltas?.[dim.dimension] ?? 0) !==
                              0 && (
                              <Badge variant="accent">Reflects completed action</Badge>
                            )}
                        </div>
                        <p className={styles.dimensionReasoning}>{dim.reasoning}</p>

                        {dim.next_action && (
                          <div className={styles.nextActionBlock}>
                            <span className={styles.nextActionLabel}>
                              Suggested next action
                            </span>
                            <span className={styles.nextActionText}>
                              {dim.next_action}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className={styles.dimensionScoreArea}>
                      <span className={styles.dimensionFraction}>{dim.score} / 5</span>
                      <div className={styles.dimensionTrack}>
                        <div
                          className={styles.dimensionBar}
                          style={{ width: `${dimPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
