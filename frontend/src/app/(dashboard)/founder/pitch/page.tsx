'use client';

/**
 * Founder Pitch Practice (/founder/pitch)
 * Multi-turn simulated investor conversation powered by language models (FR-3).
 * Data contracts:
 * - GET /api/v1/founders/me/startups
 * - POST /api/v1/pitch/sessions (PitchStart)
 * - POST /api/v1/pitch/sessions/{id}/turns (PitchAnswer)
 * - POST /api/v1/pitch/sessions/{id}/abandon
 */

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Spinner, DossierStrip } from '@/components/ui';
import { AlertCircleIcon } from '@/components/ui/icons';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import type {
  StartupRead,
  PitchSessionRead,
  PitchStart,
  PitchAnswer,
} from '@/types/founder';
import styles from './PitchPractice.module.css';

const PERSONA_OPTIONS = [
  'Seed-stage fintech investor',
  'Angel investor (B2B SaaS)',
  'Growth VC investor',
];
const MAX_FOUNDER_TURNS = 5;

function getSessionStatusLabels(session: PitchSessionRead | null): {
  headerLabel: string;
  cardLabel: string;
  isActive: boolean;
} {
  if (!session) {
    return { headerLabel: 'Ready', cardLabel: 'Not started', isActive: false };
  }
  if (session.status === 'active') {
    return { headerLabel: 'Session active', cardLabel: 'Active', isActive: true };
  }
  return { headerLabel: 'Session ended', cardLabel: 'Ended', isActive: false };
}

function describePitchError(
  err: unknown,
  fallback: string
): { message: string; retryable: boolean } {
  if (err instanceof ApiError) {
    if (err.status === 429) {
      return {
        message: 'Too many requests. Please wait a moment before trying again.',
        retryable: true,
      };
    }
    if (err.status === 502) {
      return {
        message:
          'Pitch response could not be generated; the transcript is preserved. You can retry sending your response.',
        retryable: true,
      };
    }
    if (err.status === 503) {
      return {
        message: 'Service is temporarily unavailable. Please try again shortly.',
        retryable: true,
      };
    }
    if (err.status === 409) {
      return {
        message: err.detail || 'This pitch session has already ended.',
        retryable: false,
      };
    }
    if (err.status === 422) {
      return {
        message: err.detail || 'Please enter a valid response before sending.',
        retryable: false,
      };
    }
    return { message: err.detail || fallback, retryable: false };
  }
  return {
    message: err instanceof Error ? err.message : fallback,
    retryable: false,
  };
}

export default function PitchPracticePage() {
  const router = useRouter();

  const [startup, setStartup] = useState<StartupRead | null>(null);
  const [session, setSession] = useState<PitchSessionRead | null>(null);
  const [persona, setPersona] = useState(PERSONA_OPTIONS[0]);
  const [inputText, setInputText] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isAbandoning, setIsAbandoning] = useState(false);
  const [error, setError] = useState('');
  const [retryableTurn, setRetryableTurn] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const token = authStorage.getToken();

    async function loadStartupAndSession() {
      try {
        setIsLoading(true);
        setError('');

        const startups = await api.get<StartupRead[]>('/founders/me/startups', { token });
        const activeStartup = startups.length > 0 ? startups[0] : null;

        if (cancelled) return;
        setStartup(activeStartup);

        if (!activeStartup) {
          return;
        }

        let latestSession: PitchSessionRead | null = null;
        try {
          const history = await api.get<PitchSessionRead[]>('/pitch/history?limit=5', { token });
          latestSession =
            history.find((item) => item.startup_id === activeStartup.id) ?? null;
        } catch {
          latestSession = null;
        }

        if (cancelled || !latestSession) return;
        setSession(latestSession);
        if (PERSONA_OPTIONS.includes(latestSession.persona)) {
          setPersona(latestSession.persona);
        }

        const lastTurn = latestSession.turns[latestSession.turns.length - 1];
        if (
          latestSession.status === 'active' &&
          lastTurn &&
          lastTurn.speaker === 'founder'
        ) {
          try {
            setIsSending(true);
            const resumed = await api.post<PitchSessionRead>(
              `/pitch/sessions/${latestSession.id}/turns`,
              { answer: lastTurn.content },
              { token }
            );
            if (cancelled) return;
            setSession(resumed);
            if (resumed.status === 'completed') {
              router.push(`/founder/feedback?session_id=${resumed.id}`);
            }
          } catch (resumeErr) {
            if (!cancelled) {
              const info = describePitchError(
                resumeErr,
                'Could not fetch the investor response. You can retry below.'
              );
              setRetryableTurn(lastTurn.content);
              setError(info.message);
            }
          } finally {
            if (!cancelled) {
              setIsSending(false);
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          if (err instanceof ApiError) {
            setError(err.detail || 'Unable to load startup details.');
          } else {
            setError(err instanceof Error ? err.message : 'Failed to load profile.');
          }
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadStartupAndSession();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const handleStartSession = async () => {
    if (!startup) return;
    setError('');
    setRetryableTurn(null);

    try {
      setIsStarting(true);
      const token = authStorage.getToken();
      const payload: PitchStart = {
        startup_id: startup.id,
        persona,
      };

      const newSession = await api.post<PitchSessionRead>(
        '/pitch/sessions',
        payload,
        { token }
      );
      setSession(newSession);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
          setError('Too many requests. Please wait a moment before trying again.');
        } else if (err.status === 502) {
          setError('Pitch response could not be generated; the transcript is preserved. Please try again.');
        } else if (err.status === 503) {
          setError('Service is temporarily unavailable. Please try again shortly.');
        } else {
          setError(err.detail || 'Failed to start pitch session.');
        }
      } else {
        setError(err instanceof Error ? err.message : 'Session initialization failed.');
      }
    } finally {
      setIsStarting(false);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const textToSend = retryableTurn || inputText.trim();
    if (!textToSend || !session) return;

    setError('');
    setRetryableTurn(null);

    try {
      setIsSending(true);
      const token = authStorage.getToken();
      const payload: PitchAnswer = {
        answer: textToSend,
      };

      const updated = await api.post<PitchSessionRead>(
        `/pitch/sessions/${session.id}/turns`,
        payload,
        { token }
      );

      setSession(updated);
      setInputText('');

      if (updated.status === 'completed') {
        router.push(`/founder/feedback?session_id=${updated.id}`);
        return;
      }

      const founderTurnCount = updated.turns.filter(
        (turn) => turn.speaker === 'founder'
      ).length;
      if (updated.status === 'active' && founderTurnCount >= MAX_FOUNDER_TURNS) {
        const completed = await api.post<PitchSessionRead>(
          `/pitch/sessions/${updated.id}/complete`,
          {},
          { token }
        );
        setSession(completed);
        router.push(`/founder/feedback?session_id=${completed.id}`);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        try {
          const refreshed = await api.get<PitchSessionRead>(
            `/pitch/sessions/${session.id}`,
            { token: authStorage.getToken() }
          );
          setSession(refreshed);
        } catch {
          // Keep existing session if refresh fails
        }
      }
      const info = describePitchError(err, 'Failed to submit response.');
      if (info.retryable) {
        setRetryableTurn(textToSend);
      }
      setError(info.message);
    } finally {
      setIsSending(false);
    }
  };

  const handleEndSession = async () => {
    if (!session) return;
    setError('');

    try {
      setIsAbandoning(true);
      const token = authStorage.getToken();
      await api.post<PitchSessionRead>(
        `/pitch/sessions/${session.id}/abandon`,
        {},
        { token }
      );
      router.push('/founder/feedback');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail || 'Failed to end session.');
      } else {
        setError(err instanceof Error ? err.message : 'Error ending session.');
      }
    } finally {
      setIsAbandoning(false);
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
          title="Pitch practice"
          subtitle="Practice your investor pitch with a simulated conversation and live rubric feedback."
        />
        <div className="p-8 rounded-card border border-row-line bg-card text-center max-w-xl mx-auto my-8 space-y-4 shadow-sm">
          <p className="text-base text-text-secondary">
            Add your startup profile first.
          </p>
          <p className="text-sm text-text-muted">
            The simulated investor persona asks tailored questions based on your sector, stage, and business model.
          </p>
          <Link href="/founder/profile">
            <Button variant="primary">Go to startup profile</Button>
          </Link>
        </div>
      </div>
    );
  }

  const turns = session?.turns || [];
  const statusLabels = getSessionStatusLabels(session);

  return (
    <div className={styles.container}>
      {/* 1. Dossier Context Strip */}
      <DossierStrip
        label={startup.location ? `Founder Workspace · ${startup.location} Hub` : 'Founder Workspace'}
        context={`${startup.name.toUpperCase()} · AI PITCH SIMULATION`}
        noticeLabel="Simulation Standard"
        noticeText="A practice guide, not a funding prediction"
      />

      <PageHeader
        title="Pitch practice"
        subtitle="Practice your investor pitch with a simulated conversation and live rubric feedback."
      />

      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-2.5 px-4 py-3 rounded-control bg-status-error-wash border border-status-error/20 text-sm text-status-error"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircleIcon size={18} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          {retryableTurn && (
            <button
              type="button"
              onClick={() => handleSend()}
              className="text-xs font-semibold underline hover:text-ink shrink-0 ml-2"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Selectors Bar */}
      <div className={styles.selectorBar}>
        <div className={styles.dropdownGroup}>
          <div className={styles.selectBox}>
            <span className={styles.selectLabel}>Investor persona</span>
            <select
              value={persona}
              onChange={(e) => setPersona(e.target.value)}
              disabled={Boolean(session && session.status === 'active')}
              className={styles.selectControl}
            >
              {PERSONA_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.selectBox}>
            <span className={styles.selectLabel}>Startup</span>
            <select
              value={startup.name}
              disabled
              className={styles.selectControl}
            >
              <option value={startup.name}>{startup.name}</option>
            </select>
          </div>
        </div>

        <div className={styles.disclaimerText}>
          Written by a language model simulation. This is a practice guide, not a funding prediction.
        </div>
      </div>

      <div className={styles.mainLayout}>
        {/* Left: Practice chat */}
        <div className={styles.chatCard}>
          <div className={styles.chatHeader}>
            <span className={styles.chatTitle}>Practice chat</span>
            <span className={styles.mobileTimerText}>
              {statusLabels.headerLabel}
            </span>
          </div>

          <div className={styles.chatMessages}>
            {!session ? (
              <div className="p-8 text-center space-y-4 my-auto">
                <p className="text-sm text-text-secondary">
                  Ready to test your pitch? Start a session to simulate questions from a {persona.toLowerCase()}.
                </p>
                <Button
                  variant="primary"
                  onClick={handleStartSession}
                  disabled={isStarting}
                >
                  {isStarting ? 'Starting session...' : 'Start pitch session'}
                </Button>
              </div>
            ) : (
              turns.map((turn) => {
                const isInvestor = turn.speaker === 'investor';
                return (
                  <div
                    key={turn.turn_number}
                    className={isInvestor ? styles.messageWrapperAi : styles.messageWrapperUser}
                  >
                    <span className={styles.senderLabel}>
                      {isInvestor ? 'Simulated Investor' : 'You'}
                    </span>
                    <div className={isInvestor ? styles.bubbleAi : styles.bubbleUser}>
                      {turn.content}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {session && !statusLabels.isActive && (
            <div className={styles.inputBar}>
              <span className="text-sm text-text-secondary mr-auto">
                This session has ended.
              </span>
              {session.status === 'completed' && (
                <Link href={`/founder/feedback?session_id=${session.id}`}>
                  <Button type="button" variant="secondary">
                    View feedback
                  </Button>
                </Link>
              )}
              <Button
                type="button"
                variant="primary"
                onClick={handleStartSession}
                disabled={isStarting}
              >
                {isStarting ? 'Starting session...' : 'Start pitch session'}
              </Button>
            </div>
          )}

          {session && statusLabels.isActive && (
            <form onSubmit={handleSend} className={styles.inputBar}>
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Type your response..."
                className={styles.chatInput}
                disabled={isSending || isAbandoning}
              />
              <Button
                type="submit"
                variant="primary"
                disabled={isSending || !inputText.trim() || isAbandoning}
              >
                {isSending ? 'Sending...' : 'Send'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={handleEndSession}
                disabled={isAbandoning || isSending}
              >
                {isAbandoning ? 'Ending...' : 'End session'}
              </Button>
            </form>
          )}
        </div>

        {/* Right: Rubric & Session status */}
        <div className={styles.rightCol}>
          <div className={styles.rubricCard}>
            <div className={styles.rubricTitle}>Rubric guidance</div>
            <p className="text-xs text-text-secondary leading-relaxed mb-3">
              Answers are evaluated at the conclusion of the session across three core capabilities:
            </p>

            <div className={styles.rubricItem}>
              <div className={styles.rubricRow}>
                <span className="font-medium">Clarity</span>
                <span className="text-text-muted">1 to 5</span>
              </div>
              <p className="text-[11px] text-text-muted mt-1 leading-snug">
                Conciseness of problem framing and target customer description.
              </p>
            </div>

            <div className={styles.rubricItem}>
              <div className={styles.rubricRow}>
                <span className="font-medium">Confidence</span>
                <span className="text-text-muted">1 to 5</span>
              </div>
              <p className="text-[11px] text-text-muted mt-1 leading-snug">
                Defensibility of assumptions and directness when answering pushback.
              </p>
            </div>

            <div className={styles.rubricItem}>
              <div className={styles.rubricRow}>
                <span className="font-medium">Content</span>
                <span className="text-text-muted">1 to 5</span>
              </div>
              <p className="text-[11px] text-text-muted mt-1 leading-snug">
                Specificity of traction metrics, unit economics, and go-to-market channels.
              </p>
            </div>
          </div>

          <div className={styles.timerCard}>
            <div className={styles.timerTitle}>Session status</div>
            <div className={styles.timerValue}>
              {statusLabels.cardLabel}
            </div>
            <p className="text-xs text-text-muted mt-1">
              Turns: {turns.length}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
