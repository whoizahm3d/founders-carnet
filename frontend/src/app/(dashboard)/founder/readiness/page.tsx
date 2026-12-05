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
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Card, Spinner, DossierStrip } from '@/components/ui';
import { CheckIcon } from '@/components/ui/icons';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import { computeReadinessAverage, sortReadinessChronologically } from '@/lib/readiness';
import type {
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
  const [startup, setStartup] = useState<StartupRead | null>(null);
  const [readinessHistory, setReadinessHistory] = useState<ReadinessRead[]>([]);
  const [readiness, setReadiness] = useState<ReadinessRead | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAssessing, setIsAssessing] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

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
            const history = await api.get<ReadinessRead[]>(
              `/startups/${activeStartup.id}/readiness?limit=10`,
              { token }
            );
            if (!cancelled && history && history.length > 0) {
              const sorted = sortReadinessChronologically(history);
              setReadinessHistory(sorted);
              setReadiness(sorted[sorted.length - 1]);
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
      setSuccessMessage('Readiness score updated successfully.');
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
  const tierLabel = numScore >= 4.5 ? 'Institutional' : numScore >= 3.5 ? 'Scale' : numScore >= 2.8 ? 'Traction ready' : numScore >= 2.0 ? 'Emerging' : 'Foundational';
  const gaugePercent = Math.min(100, Math.max(0, (numScore / 5) * 100));

  return (
    <div className={styles.container}>
      {/* 1. Dossier Context Strip */}
      <DossierStrip
        label={startup.location ? `Startup founder workspace · ${startup.location} Hub` : 'Startup founder workspace'}
        context={`${startup.name.toUpperCase()}${startup.stage ? ` · SERIES ${startup.stage.toUpperCase()}` : ''}`}
      />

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
                <span>READINESS RUBRIC · UPDATED TODAY</span>
                <span>{'//'}</span>
                <span>INSTITUTIONAL BENCHMARK</span>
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
                  <span className={styles.summaryPillLabel}>RUBRIC DIAGNOSTIC</span>
                  <span className={styles.summaryPillValue}>7 Vectors Calibrated</span>
                </div>
              </div>
            </div>

            {/* 1 to 5 Visual Ruler Gauge Bar */}
            <div className={styles.gaugeContainer}>
              <div className={styles.gaugeTrack}>
                <div className={styles.gaugeBar} style={{ width: `${gaugePercent}%` }} />
              </div>
              <div className={styles.rulerTicks}>
                <div className={styles.rulerTick}>
                  <span className={styles.tickNumber}>1.0</span>
                  <span className={styles.tickLabel}>Foundational</span>
                </div>
                <div className={styles.rulerTick}>
                  <span className={styles.tickNumber}>2.0</span>
                  <span className={styles.tickLabel}>Emerging</span>
                </div>
                <div className={styles.rulerTick}>
                  <span className={styles.tickNumber}>3.0</span>
                  <span className={styles.tickLabel}>Traction ready</span>
                </div>
                <div className={styles.rulerTick}>
                  <span className={styles.tickNumber}>4.0</span>
                  <span className={styles.tickLabel}>Scale</span>
                </div>
                <div className={styles.rulerTick}>
                  <span className={styles.tickNumber}>5.0</span>
                  <span className={styles.tickLabel}>Institutional</span>
                </div>
              </div>
            </div>

            {/* Monolith Footer Actions */}
            <div className={styles.monolithFooter}>
              <p className={styles.footerMeta}>
                Evaluated across 7 venture dimensions · Updated from your startup profile
              </p>
              <div className={styles.footerActions}>
                <Button
                  variant="secondary"
                  onDark
                  onClick={handleRunAssessment}
                  disabled={isAssessing}
                >
                  {isAssessing ? 'Recalculating...' : 'Recalculate score'}
                </Button>
                <Link href="/founder/pitch">
                  <Button variant="primary" onDark>
                    Practice your pitch
                  </Button>
                </Link>
              </div>
            </div>
          </div>

          {readinessHistory.length > 1 && (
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

          {/* 2b. How to read your readiness guide */}
          <Card variant="guide" padding="featured" className="space-y-4">
            <h2 className="text-2xl font-bold text-ink tracking-tight">
              How to read your readiness guide
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-base text-text-secondary leading-relaxed">
              <div className="space-y-2">
                <h3 className="text-base font-semibold text-ink">The 1 to 5 scale</h3>
                <ul className="space-y-1 text-base">
                  <li><span className="font-semibold text-ink">1 Foundational:</span> early concept with limited validation.</li>
                  <li><span className="font-semibold text-ink">2 Emerging:</span> initial direction with early user feedback.</li>
                  <li><span className="font-semibold text-ink">3 Developing:</span> working product with early traction and pricing clarity.</li>
                  <li><span className="font-semibold text-ink">4 Scale:</span> repeatable customer acquisition and growing revenue.</li>
                  <li><span className="font-semibold text-ink">5 Institutional:</span> strong metrics and team depth ready for diligence.</li>
                </ul>
              </div>

              <div className="space-y-3">
                <div>
                  <h3 className="text-base font-semibold text-ink">The 7 dimensions and composite average</h3>
                  <p className="text-base">
                    Your startup is evaluated across Problem clarity, Market definition, Differentiation, Business model, Traction, Team, and Scalability. The composite score is the unweighted average of all 7 dimensions.
                  </p>
                </div>
                <div>
                  <h3 className="text-base font-semibold text-ink">How and when to improve</h3>
                  <p className="text-base">
                    Work on the lowest dimension using its suggested next action, update your startup profile, and recalculate after meaningful product, customer, revenue, or team updates.
                  </p>
                </div>
              </div>
            </div>

            <p className="text-sm text-text-muted pt-1">
              A rubric guide, not a funding probability.
            </p>
          </Card>

          {/* 3. Main White Card: Seven Dimensions Ledger List */}
          <div className={styles.dimensionsCard}>
            <div className={styles.dimensionsCardHeader}>
              <span className={styles.frameworkLabel}>DIAGNOSTIC FRAMEWORK // SEVEN VECTORS</span>
              <h2 className={styles.dimensionsCardTitle}>
                Venture evaluation <span className="font-serif italic font-normal text-accent">dimensions</span>
              </h2>
              <p className={styles.dimensionsCardSubtitle}>
                Detailed diagnostic across seven key institutional underwriting vectors. Rubric criteria guide your preparation.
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
                        <h3 className={styles.dimensionTitle}>{formatDimensionTitle(dim.dimension)}</h3>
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
