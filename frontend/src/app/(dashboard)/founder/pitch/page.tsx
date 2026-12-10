'use client';

/**
 * Founder Pitch Practice (/founder/pitch)
 * Multi-turn simulated investor and startup advisor conversation (FR-3).
 * Data contracts:
 * - GET /api/v1/founders/me/startups
 * - GET /api/v1/pitch/history
 * - POST /api/v1/pitch/sessions (PitchStart)
 * - POST /api/v1/pitch/sessions/{id}/turns (PitchAnswer)
 * - POST /api/v1/pitch/sessions/{id}/complete
 */

import React, { useState, useEffect, useRef, useCallback, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Spinner, Select, Card, CollapsibleSection } from '@/components/ui';
import { ChevronDownIcon, ChevronUpIcon } from '@/components/ui/icons';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import type {
  StartupRead,
  PitchSessionRead,
  PitchStart,
  PitchAnswer,
} from '@/types/founder';
import styles from './PitchPractice.module.css';

const ADVISOR_PERSONA = 'Startup advisor, general questions';

interface SessionTypeOption {
  value: string;
  description: string;
}

const SESSION_TYPES: SessionTypeOption[] = [
  {
    value: 'Seed-stage fintech investor',
    description: 'Simulated fintech seed investor focused on unit economics, licensing, and payment volume.',
  },
  {
    value: 'Angel investor (B2B SaaS)',
    description: 'Early angel testing problem clarity, recurring pricing, and customer retention.',
  },
  {
    value: 'Growth VC investor',
    description: 'Growth-stage investor probing scalability, repeatable acquisition, and market share.',
  },
  {
    value: ADVISOR_PERSONA,
    description: 'Ask startup and Pakistan ecosystem questions; gives concrete next steps after 3 to 5 answers.',
  },
  {
    value: 'General Q&A session',
    description: 'Open Q&A on your startup, platform tools, or business concepts (not scored).',
  },
  {
    value: 'Problem and customer',
    description: 'Stress-test who has the problem, how they solve it today, and why they will switch.',
  },
  {
    value: 'Business model and pricing',
    description: 'Practice explaining who pays, pricing structure, margins, and payback.',
  },
  {
    value: 'Go-to-market in Pakistan',
    description: 'Walk through how you reach first customers across Pakistani cities and channels.',
  },
  {
    value: 'Competition and moat',
    description: 'Defend how you differ from local and regional alternatives and what is hard to copy.',
  },
  {
    value: 'Team and hiring',
    description: 'Explain founder-market fit, key skill gaps, and early hiring priorities.',
  },
  {
    value: 'Fundraising basics',
    description: 'Practice pre-seed and seed terms, runway planning, and what milestones to raise on.',
  },
  {
    value: 'SECP and PSEB registration basics',
    description: 'General information only on SECP and PSEB steps, not legal or tax advice (not scored).',
  },
];

const PERSONA_OPTIONS = SESSION_TYPES.map((item) => item.value);

const INVESTOR_STARTER_CHIPS = [
  'Explain your startup in two sentences',
  'Who pays you and how much?',
  'What traction do you have this month?',
];

const ADVISOR_STARTER_CHIPS = [
  'What is SECP registration and when do I need it?',
  'How should I structure a 5 minute pitch?',
  'What do investors in Lahore look at first?',
  'What does this platform do for startup founders?',
];

const INSTRUCTIONS_STORAGE_KEY = 'fc_pitch_instructions_open';
const INSTRUCTIONS_CHANGE_EVENT = 'fc-pitch-instructions-change';
const MAX_MESSAGE_CHARS = 2000;
const CHAR_WARN_THRESHOLD = 1800;

function subscribeInstructions(callback: () => void): () => void {
  const handleStorage = (e: StorageEvent) => {
    if (e.key === INSTRUCTIONS_STORAGE_KEY) callback();
  };
  window.addEventListener('storage', handleStorage);
  window.addEventListener(INSTRUCTIONS_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener(INSTRUCTIONS_CHANGE_EVENT, callback);
  };
}

function getInstructionsSnapshot(): boolean {
  try {
    return window.localStorage.getItem(INSTRUCTIONS_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

function getInstructionsServerSnapshot(): boolean {
  return true;
}

function isAdvisorPersona(persona: string): boolean {
  const normalized = persona.trim().toLowerCase();
  return (
    normalized.startsWith('startup advisor') ||
    normalized.startsWith('general q&a') ||
    normalized.startsWith('generic q&a') ||
    normalized.includes('secp and pseb')
  );
}

function defaultMaxTurnsForPersona(persona: string): number {
  return isAdvisorPersona(persona) ? 20 : 8;
}

function getPersonaInitials(persona: string): string {
  if (isAdvisorPersona(persona)) return 'SA';
  const firstWord = persona.trim().split(/\s+/)[0] || 'I';
  return firstWord.charAt(0).toUpperCase();
}

function getStarterChips(persona: string): string[] {
  return isAdvisorPersona(persona) ? ADVISOR_STARTER_CHIPS : INVESTOR_STARTER_CHIPS;
}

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
        message: 'Too many requests. Wait a moment before trying again.',
        retryable: true,
      };
    }
    if (err.status === 502) {
      return {
        message: 'Response could not be generated. Your message is kept below.',
        retryable: true,
      };
    }
    if (err.status === 503) {
      return {
        message: 'The service is temporarily unreachable. Your message is kept below.',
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
        message: err.detail || 'Enter a valid response up to 2000 characters before sending.',
        retryable: false,
      };
    }
    return { message: err.detail || fallback, retryable: true };
  }
  return {
    message: err instanceof Error ? err.message : fallback,
    retryable: true,
  };
}

export default function PitchPracticePage() {
  const router = useRouter();

  const [startup, setStartup] = useState<StartupRead | null>(null);
  const [session, setSession] = useState<PitchSessionRead | null>(null);
  const [sessionHistory, setSessionHistory] = useState<PitchSessionRead[]>([]);
  const [persona, setPersona] = useState(PERSONA_OPTIONS[0]);
  const [inputText, setInputText] = useState('');

  const instructionsOpen = useSyncExternalStore(
    subscribeInstructions,
    getInstructionsSnapshot,
    getInstructionsServerSnapshot
  );
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [questionsOpen, setQuestionsOpen] = useState(false);
  const [savedVisible, setSavedVisible] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [error, setError] = useState('');
  const [retryableTurn, setRetryableTurn] = useState<string | null>(null);

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isNearBottomRef = useRef(true);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toggleInstructions = () => {
    const next = !instructionsOpen;
    try {
      window.localStorage.setItem(INSTRUCTIONS_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage errors
    }
    window.dispatchEvent(new Event(INSTRUCTIONS_CHANGE_EVENT));
  };

  const triggerSavedQuietly = useCallback(() => {
    if (savedTimerRef.current) {
      clearTimeout(savedTimerRef.current);
    }
    setSavedVisible(true);
    savedTimerRef.current = setTimeout(() => {
      setSavedVisible(false);
    }, 2000);
  }, []);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) {
        clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const resizeTextarea = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const computed = window.getComputedStyle(el);
    const lineHeight = parseFloat(computed.lineHeight) || 28.8;
    const paddingTop = parseFloat(computed.paddingTop) || 12;
    const paddingBottom = parseFloat(computed.paddingBottom) || 12;
    const minHeight = lineHeight * 3 + paddingTop + paddingBottom;
    const maxHeight = lineHeight * 8 + paddingTop + paddingBottom;
    const nextHeight = Math.min(maxHeight, Math.max(minHeight, el.scrollHeight));
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, []);

  useEffect(() => {
    resizeTextarea();
  }, [inputText, resizeTextarea]);

  const handleChatScroll = () => {
    const el = chatScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distanceFromBottom < 80;
  };

  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el || !isNearBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [session?.turns.length, isSending]);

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
          const history = await api.get<PitchSessionRead[]>('/pitch/history?limit=20', { token });
          if (!cancelled) {
            setSessionHistory(Array.isArray(history) ? history : []);
          }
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
                'Could not load the next response. Your message is kept.'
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

  const handleResumeSession = async (target: PitchSessionRead) => {
    setError('');
    setRetryableTurn(null);
    setConfirmEndOpen(false);
    isNearBottomRef.current = true;
    setSession(target);
    if (PERSONA_OPTIONS.includes(target.persona)) {
      setPersona(target.persona);
    }

    const lastTurn = target.turns[target.turns.length - 1];
    if (target.status === 'active' && lastTurn && lastTurn.speaker === 'founder') {
      const token = authStorage.getToken();
      try {
        setIsSending(true);
        const resumed = await api.post<PitchSessionRead>(
          `/pitch/sessions/${target.id}/turns`,
          { answer: lastTurn.content },
          { token }
        );
        setSession(resumed);
        setSessionHistory((prev) =>
          prev.map((item) => (item.id === resumed.id ? resumed : item))
        );
        if (resumed.status === 'completed') {
          router.push(`/founder/feedback?session_id=${resumed.id}`);
        }
      } catch (resumeErr) {
        const info = describePitchError(
          resumeErr,
          'Could not load the next response. Your message is kept.'
        );
        setRetryableTurn(lastTurn.content);
        setError(info.message);
      } finally {
        setIsSending(false);
      }
    }
  };

  const handleSaveAndContinueLater = async () => {
    setConfirmEndOpen(false);
    setError('');
    setRetryableTurn(null);
    setSession(null);

    const token = authStorage.getToken();
    if (token) {
      try {
        const history = await api.get<PitchSessionRead[]>('/pitch/history?limit=20', { token });
        if (Array.isArray(history)) {
          setSessionHistory(history);
        }
      } catch {
        // Keep existing history if refresh fails
      }
    }
    triggerSavedQuietly();
  };

  const handleStartSession = async () => {
    if (!startup) return;
    setError('');
    setRetryableTurn(null);
    setConfirmEndOpen(false);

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
      isNearBottomRef.current = true;
      setSession(newSession);
      setSessionHistory((prev) => [newSession, ...prev.filter((item) => item.id !== newSession.id)]);
      triggerSavedQuietly();
    } catch (err) {
      const info = describePitchError(err, 'Could not start a new session.');
      setError(info.message);
    } finally {
      setIsStarting(false);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const textToSend = retryableTurn ?? inputText.trim();
    if (!textToSend || !session) return;

    setError('');
    setRetryableTurn(null);
    setConfirmEndOpen(false);
    isNearBottomRef.current = true;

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
      triggerSavedQuietly();

      if (updated.status === 'completed') {
        router.push(`/founder/feedback?session_id=${updated.id}`);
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
      const info = describePitchError(err, 'Could not send your message. Try again.');
      if (info.retryable) {
        setRetryableTurn(textToSend);
      }
      setError(info.message);
    } finally {
      setIsSending(false);
    }
  };

  const handleCompleteSession = async () => {
    if (!session) return;
    setError('');

    try {
      setIsCompleting(true);
      const token = authStorage.getToken();
      const completed = await api.post<PitchSessionRead>(
        `/pitch/sessions/${session.id}/complete`,
        {},
        { token }
      );
      setSession(completed);
      setConfirmEndOpen(false);
      if (completed.status === 'completed') {
        router.push(`/founder/feedback?session_id=${completed.id}`);
      }
    } catch (err) {
      const info = describePitchError(err, 'Could not complete the session. Try again.');
      setError(info.message);
    } finally {
      setIsCompleting(false);
    }
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isSending && !isCompleting && inputText.trim()) {
        void handleSend();
      }
    }
  };

  const handleChipClick = (chipText: string) => {
    setInputText(chipText);
    setError('');
    setRetryableTurn(null);
    textareaRef.current?.focus();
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
          <p className="text-lg text-text-secondary">
            Add your startup profile first.
          </p>
          <p className="text-base text-text-muted">
            The simulated persona asks tailored questions based on your sector, stage, and business model.
          </p>
          <Link href="/founder/profile">
            <Button variant="primary">Go to startup profile</Button>
          </Link>
        </div>
      </div>
    );
  }

  const turns = session?.turns || [];
  const questionTurns = turns.filter((t) => t.speaker !== 'founder');
  const statusLabels = getSessionStatusLabels(session);
  const activePersona = session?.persona || persona;
  const turnsUsed =
    typeof session?.turns_used === 'number'
      ? session.turns_used
      : turns.filter((t) => t.speaker === 'founder').length;
  const maxTurns =
    typeof session?.max_turns === 'number'
      ? session.max_turns
      : defaultMaxTurnsForPersona(activePersona);
  const currentQuestionNumber = !session
    ? 0
    : statusLabels.isActive
      ? Math.min(turnsUsed + 1, maxTurns)
      : turnsUsed;
  const isLastAllowedTurn = statusLabels.isActive && turnsUsed === maxTurns - 1;
  const starterChips = getStarterChips(activePersona);
  const questionCounterText = `Question ${currentQuestionNumber} of ${maxTurns}`;

  return (
    <div className={styles.container}>
      <PageHeader
        title="Pitch practice"
        subtitle="Practice your investor pitch or ask general startup questions in a simulated conversation."
      />

      {(() => {
        const unfinished = sessionHistory.filter(
          (item) => item.startup_id === startup?.id && item.status === 'active'
        );
        const pastSessions = sessionHistory.filter(
          (item) => item.startup_id === startup?.id && item.status !== 'active'
        );
        if (unfinished.length === 0 && pastSessions.length === 0) return null;
        return (
          <div className="space-y-4">
            {unfinished.length > 0 && (
              <Card variant="white" padding="default" className="space-y-3" data-testid="unfinished-sessions-card">
                <h2 className="font-sans text-lg font-bold text-ink">Unfinished sessions</h2>
                <ul className="divide-y divide-row-line">
              {unfinished.map((item) => {
                const answersCount =
                  item.turns_used ?? item.turns.filter((t) => t.speaker === 'founder').length;
                const startedDate = item.created_at
                  ? new Date(item.created_at).toLocaleDateString()
                  : '';
                const isCurrent = session?.id === item.id;
                return (
                  <li
                    key={item.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-base font-semibold text-ink">{item.persona}</div>
                      <div className="text-sm text-text-secondary">
                        Started {startedDate || 'recently'} · {answersCount} answer
                        {answersCount === 1 ? '' : 's'} so far
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant={isCurrent ? 'ghost' : 'secondary'}
                      size="sm"
                      className="min-h-[44px]"
                      disabled={isCurrent || isSending || isCompleting}
                      onClick={() => void handleResumeSession(item)}
                    >
                      {isCurrent ? 'Open now' : 'Resume'}
                    </Button>
                  </li>
                );
              })}
                </ul>
              </Card>
            )}
            {pastSessions.length > 0 && (
              <CollapsibleSection title="Past sessions">
                <ul className="divide-y divide-row-line">
                  {pastSessions.map((item) => (
                    <li key={item.id} className="py-2.5">
                      <div className="text-base font-semibold text-ink">{item.persona}</div>
                      <div className="text-sm text-text-secondary">{item.status}</div>
                    </li>
                  ))}
                </ul>
              </CollapsibleSection>
            )}
          </div>
        );
      })()}

      {/* 2. Top Row: Rubric guidance (wide, short) + Session status (narrower, taller) */}
      <div className={styles.topRow}>
        <section className={styles.rubricCard} aria-label="Rubric guidance">
          <h2 className={styles.rubricTitle}>Rubric guidance</h2>
          <p className="text-base text-text-secondary leading-relaxed">
            Investor pitch answers are scored at the end of a session on three capabilities. Startup advisor and general Q&amp;A sessions are not scored.
          </p>

          <div className={styles.rubricItemsGrid}>
            <div className={styles.rubricGridItem}>
              <div className={styles.rubricRow}>
                <span className="font-semibold">Clarity</span>
                <span className="text-text-muted">1 to 5</span>
              </div>
              <p className="text-base text-text-secondary mt-1 leading-snug">
                Conciseness of problem framing and target customer description.
              </p>
            </div>

            <div className={styles.rubricGridItem}>
              <div className={styles.rubricRow}>
                <span className="font-semibold">Confidence</span>
                <span className="text-text-muted">1 to 5</span>
              </div>
              <p className="text-base text-text-secondary mt-1 leading-snug">
                Defensibility of assumptions and directness when answering pushback.
              </p>
            </div>

            <div className={styles.rubricGridItem}>
              <div className={styles.rubricRow}>
                <span className="font-semibold">Content</span>
                <span className="text-text-muted">1 to 5</span>
              </div>
              <p className="text-base text-text-secondary mt-1 leading-snug">
                Specificity of traction metrics, unit economics, and go-to-market channels.
              </p>
            </div>
          </div>
        </section>

        <section className={styles.timerCard} aria-label="Session status">
          <h2 className={styles.timerTitle}>Session status</h2>
          <div className={styles.timerValue}>
            {statusLabels.cardLabel}
          </div>
          <p className="text-base text-text-secondary mt-1">
            {questionCounterText}
          </p>
          <p className="text-base text-text-muted">
            Session: {activePersona}
          </p>
          <p className="text-base text-text-muted">
            {isAdvisorPersona(activePersona)
              ? 'Advisor mode: concrete numbered next steps after 3 to 5 answers; excluded from rubric scoring.'
              : 'Investor mode: scored 1 to 5 on Clarity, Confidence, and Content when completed.'}
          </p>
          {session && !statusLabels.isActive && (
            <div className="pt-2 mt-auto">
              <Button
                type="button"
                variant="secondary"
                onClick={handleStartSession}
                disabled={isStarting}
              >
                Start a new session
              </Button>
            </div>
          )}
        </section>
      </div>

      {/* 3. Instructions Card */}
      <section className={styles.instructionsCard} aria-label="How pitch practice works">
        <button
          type="button"
          className={styles.instructionsToggle}
          onClick={toggleInstructions}
          aria-expanded={instructionsOpen}
          aria-controls="pitch-instructions-body"
        >
          <span>How pitch practice works</span>
          {instructionsOpen ? <ChevronUpIcon size={20} /> : <ChevronDownIcon size={20} />}
        </button>

        {instructionsOpen && (
          <div id="pitch-instructions-body" className={styles.instructionsBody}>
            <ol className={styles.instructionsSteps}>
              <li>Pick a persona or session topic below, then start a session.</li>
              <li>Answer in your own words, just as you would in a real founder meeting.</li>
              <li>Investor pitch sessions run up to 8 questions; advisor and Q&amp;A sessions run up to 20 questions and give concrete numbered steps after 3 to 5 answers.</li>
              <li>Investor pitch answers are scored 1 to 5 on Clarity, Confidence, and Content. Advisor and general Q&amp;A sessions are excluded from scoring.</li>
              <li>When you finish, review your feedback summary and suggested next steps, then update your startup profile or practice again.</li>
            </ol>
          </div>
        )}
      </section>

      {/* 4. Session Types & Selectors */}
      <section className={styles.sessionTypesSection} aria-label="Session types">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className={styles.sectionHeading}>Choose a session type</h2>
            <p className="text-base text-text-secondary mt-1">
              Select an investor persona, startup advisor, or focused business topic.
            </p>
          </div>
          <div className="min-w-[240px]">
            <Select
              label="Persona"
              value={persona}
              onChange={(e) => setPersona(e.target.value)}
              disabled={Boolean(session && session.status === 'active')}
              options={PERSONA_OPTIONS.map((opt) => ({ value: opt, label: opt }))}
            />
          </div>
        </div>

        <div className={styles.sessionTypesGrid}>
          {SESSION_TYPES.map((item) => {
            const isSelected = persona === item.value;
            const isLocked = Boolean(session && session.status === 'active');
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => setPersona(item.value)}
                disabled={isLocked}
                aria-pressed={isSelected}
                className={`${styles.sessionTypeCard} ${isSelected ? styles.sessionTypeCardActive : ''}`}
              >
                <span className={styles.sessionTypeTitle}>{item.value}</span>
                <span className={styles.sessionTypeDesc}>{item.description}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 5. Static Reference Guides */}
      <section className={styles.staticGuidesGrid} aria-label="Pitch preparation guides">
        <div className={styles.guideCard}>
          <h2 className={styles.guideTitle}>Tips for a strong answer</h2>
          <ul className={styles.guideList}>
            <li>Lead with the concrete customer pain and who experiences it weekly.</li>
            <li>State real numbers you have observed (users, revenue in PKR, pilots) instead of vague adjectives.</li>
            <li>Separate what you have already proved from what you are testing next.</li>
            <li>Keep answers to 3 to 5 clear sentences so the follow-up stays focused.</li>
          </ul>
        </div>

        <div className={styles.guideCard}>
          <h2 className={styles.guideTitle}>Key terms</h2>
          <ul className={styles.termsList}>
            <li><strong className="text-ink">Runway:</strong> months your startup can operate before cash runs out.</li>
            <li><strong className="text-ink">CAC:</strong> average cost to acquire one paying customer.</li>
            <li><strong className="text-ink">Traction:</strong> measurable evidence of customer demand, such as active users or revenue.</li>
            <li><strong className="text-ink">TAM:</strong> total annual revenue opportunity if your product served the entire target market.</li>
            <li><strong className="text-ink">Unit economics:</strong> revenue and direct cost for a single customer or order.</li>
          </ul>
        </div>

        <div className={styles.guideCard}>
          <h2 className={styles.guideTitle}>Common mistakes</h2>
          <ul className={styles.guideList}>
            <li>Describing features before naming the customer problem and current alternative.</li>
            <li>Claiming there are no competitors instead of explaining why users switch.</li>
            <li>Quoting top-down market size without showing how you reach your first 100 customers.</li>
            <li>Skipping how you price the product or who holds the budget.</li>
          </ul>
        </div>
      </section>

      {/* 6. Collapsible Session Questions List */}
      <section className={styles.questionsCard} aria-label="Session questions">
        <button
          type="button"
          className={styles.questionsToggle}
          onClick={() => setQuestionsOpen((prev) => !prev)}
          aria-expanded={questionsOpen}
          aria-controls="session-questions-list"
        >
          <span>Session questions ({questionTurns.length})</span>
          {questionsOpen ? <ChevronUpIcon size={20} /> : <ChevronDownIcon size={20} />}
        </button>

        {questionsOpen && (
          <div id="session-questions-list">
            {questionTurns.length === 0 ? (
              <p className="text-base text-text-secondary pt-3 border-t border-row-line">
                Start a session to see the questions asked so far.
              </p>
            ) : (
              <ol className={styles.questionsList}>
                {questionTurns.map((turn, idx) => (
                  <li key={`q-${turn.turn_number}-${idx}`} className={styles.questionItem}>
                    <span className={styles.questionBadge}>Q{idx + 1}</span>
                    <span>{turn.content}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </section>

      {/* 7. Full-width Practice Chat at bottom */}
      <div className={styles.chatCard}>
        <div className={styles.chatHeader}>
          <h2 className={styles.chatTitle}>Practice chat</h2>
          <div className={styles.headerMeta}>
            <span
              className={styles.savedText}
              style={{ opacity: savedVisible ? 1 : 0 }}
              aria-live="polite"
            >
              Saved
            </span>
            {session && (
              <span className={styles.turnCounter}>
                {questionCounterText}
              </span>
            )}
            <span className={styles.mobileTimerText}>
              {statusLabels.headerLabel}
            </span>
          </div>
        </div>

        <div
            ref={chatScrollRef}
            onScroll={handleChatScroll}
            className={styles.chatMessages}
            aria-live="polite"
          >
            {!session ? (
              <div className="p-6 text-center space-y-5 my-auto">
                <p className="text-lg text-text-secondary leading-relaxed">
                  Ready to practice? Start a session with {persona.toLowerCase()}.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {getStarterChips(persona).map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      className={styles.starterChip}
                      onClick={() => handleChipClick(chip)}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
                <div>
                  <Button
                    variant="primary"
                    onClick={handleStartSession}
                    disabled={isStarting}
                  >
                    {isStarting ? 'Starting session...' : 'Start a new session'}
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {turns.map((turn, index) => {
                  const isPersona = turn.speaker !== 'founder';
                  const prevSpeaker = index > 0 ? turns[index - 1].speaker : null;
                  const isFirstInGroup = prevSpeaker !== turn.speaker;

                  return (
                    <div
                      key={turn.turn_number}
                      className={isPersona ? styles.messageWrapperAi : styles.messageWrapperUser}
                    >
                      {isFirstInGroup && (
                        <div className={styles.personaGroupHeader}>
                          {isPersona && (
                            <span className={styles.personaAvatar} aria-hidden="true">
                              {getPersonaInitials(session.persona)}
                            </span>
                          )}
                          <span className={styles.senderLabel}>
                            {isPersona ? session.persona : 'You'}
                          </span>
                          <span className={styles.timeLabel}>just now</span>
                        </div>
                      )}
                      <div className={isPersona ? styles.bubbleAi : styles.bubbleUser}>
                        {turn.content}
                      </div>
                    </div>
                  );
                })}

                {isSending && (
                  <div className={styles.messageWrapperAi}>
                    <div className={styles.personaGroupHeader}>
                      <span className={styles.personaAvatar} aria-hidden="true">
                        {getPersonaInitials(session.persona)}
                      </span>
                      <span className={styles.senderLabel}>{session.persona}</span>
                    </div>
                    <div className={styles.typingBubble} aria-label="Waiting for reply">
                      <span className={styles.typingDot} />
                      <span className={styles.typingDot} />
                      <span className={styles.typingDot} />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Starter chips inside active session before first founder answer */}
          {session && statusLabels.isActive && turnsUsed === 0 && (
            <div className={styles.starterSection}>
              <p className={styles.starterLabel}>Starter prompts</p>
              <div className={styles.starterChips}>
                {starterChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    className={styles.starterChip}
                    onClick={() => handleChipClick(chip)}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          )}

          {session && !statusLabels.isActive && (
            <div className={styles.inputBar}>
              <span className="text-base text-text-secondary mr-auto">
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
                {isStarting ? 'Starting session...' : 'Start a new session'}
              </Button>
            </div>
          )}

          {session && statusLabels.isActive && (
            <form onSubmit={handleSend} className={styles.inputArea}>
              {isLastAllowedTurn && (
                <p className={styles.lastTurnNote}>
                  This is your last question. Your next answer ends the session and opens feedback.
                </p>
              )}

              <label htmlFor="pitch-answer-input" className="sr-only">
                Your message
              </label>
              <textarea
                ref={textareaRef}
                id="pitch-answer-input"
                rows={3}
                maxLength={MAX_MESSAGE_CHARS}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                placeholder="Describe your idea in your own words. For example: we want to fix the reading culture in Pakistan so people buy and finish more books instead of doomscrolling."
                className={styles.chatTextarea}
                disabled={isSending || isCompleting}
              />

              {error && (
                <div role="alert" className={styles.inlineError}>
                  <span>{error}</span>
                  {retryableTurn && (
                    <button
                      type="button"
                      onClick={() => void handleSend()}
                      className={styles.tryAgainButton}
                    >
                      Try again
                    </button>
                  )}
                </div>
              )}

              <div className={styles.composerFooter}>
                <div className={styles.composerHints}>
                  <span>Enter sends, Shift+Enter adds a new line</span>
                  <span
                    className={
                      inputText.length >= CHAR_WARN_THRESHOLD ? styles.charCountNear : ''
                    }
                  >
                    {inputText.length} / {MAX_MESSAGE_CHARS}
                  </span>
                </div>

                <div className={styles.composerActions}>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => void handleSaveAndContinueLater()}
                    disabled={isCompleting || isSending}
                  >
                    Save and continue later
                  </Button>
                  {turnsUsed >= 1 && !confirmEndOpen && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setConfirmEndOpen(true)}
                      disabled={isCompleting || isSending}
                    >
                      End session and get feedback
                    </Button>
                  )}

                  {turnsUsed >= 1 && confirmEndOpen && (
                    <>
                      <span className="text-sm text-text-secondary">End session now?</span>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => void handleCompleteSession()}
                        disabled={isCompleting || isSending}
                      >
                        {isCompleting ? 'Ending...' : 'Confirm end'}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => setConfirmEndOpen(false)}
                        disabled={isCompleting}
                      >
                        Cancel
                      </Button>
                    </>
                  )}

                  <Button
                    type="submit"
                    variant="primary"
                    disabled={isSending || !inputText.trim() || isCompleting}
                  >
                    {isSending ? 'Sending...' : 'Send'}
                  </Button>
                </div>
              </div>
            </form>
          )}

          {!session && error && (
            <div className="px-6 pb-4">
              <div role="alert" className={styles.inlineError}>
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => void handleStartSession()}
                  className={styles.tryAgainButton}
                >
                  Try again
                </button>
              </div>
            </div>
          )}
      </div>

      <p className="flex items-center gap-1.5 text-[14px] text-text-muted mt-4">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 16v-4" />
          <path d="M12 8h.01" />
        </svg>
        <span>Written by a language model simulation. This is a practice guide, not a funding prediction.</span>
      </p>
    </div>
  );
}
