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
import { Button, Spinner, DossierStrip, Select } from '@/components/ui';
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

const PERSONA_OPTIONS = [
  'Seed-stage fintech investor',
  'Angel investor (B2B SaaS)',
  'Growth VC investor',
  ADVISOR_PERSONA,
];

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
    if (e.key === INSTRUCTIONS_STORAGE_KEY) {
      callback();
    }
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
  return persona.trim().toLowerCase().startsWith('startup advisor');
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
  const [persona, setPersona] = useState(PERSONA_OPTIONS[0]);
  const [inputText, setInputText] = useState('');

  const instructionsOpen = useSyncExternalStore(
    subscribeInstructions,
    getInstructionsSnapshot,
    getInstructionsServerSnapshot
  );
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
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
  const currentQuestionNumber = statusLabels.isActive
    ? Math.min(turnsUsed + 1, maxTurns)
    : turnsUsed;
  const isLastAllowedTurn = statusLabels.isActive && turnsUsed === maxTurns - 1;
  const starterChips = getStarterChips(activePersona);

  return (
    <div className={styles.container}>
      {/* 1. Dossier Context Strip */}
      <DossierStrip
        label={startup.location ? `Startup founder workspace, ${startup.location} Hub` : 'Startup founder workspace'}
        context={`${startup.name.toUpperCase()} · PITCH SIMULATION`}
        noticeLabel="Simulation standard"
        noticeText="Written by a language model simulation. This is a practice guide, not a funding prediction."
      />

      <PageHeader
        title="Pitch practice"
        subtitle="Practice your investor pitch or ask general startup questions in a simulated conversation."
      />

      {/* 2. Collapsible Instructions Card */}
      <section className={styles.instructionsCard} aria-label="How pitch practice works">
        <button
          type="button"
          className={styles.instructionsToggle}
          onClick={toggleInstructions}
          aria-expanded={instructionsOpen}
        >
          <span>How pitch practice works</span>
          {instructionsOpen ? <ChevronUpIcon size={20} /> : <ChevronDownIcon size={20} />}
        </button>

        {instructionsOpen && (
          <div className={styles.instructionsBody}>
            <ol className={styles.instructionsSteps}>
              <li>Choose a persona and your startup.</li>
              <li>Answer like a real meeting.</li>
              <li>Ask general questions any time.</li>
              <li>End the session to get feedback.</li>
            </ol>

            <div className={styles.instructionsGrid}>
              <div>
                <h3 className={styles.instructionsSubheading}>What each persona is for</h3>
                <p className="m-0">
                  Investor personas (Seed-stage fintech, Angel B2B SaaS, and Growth VC) test your pitch with follow-up questions over 8 turns. The Startup advisor answers general questions on SECP, PSEB, FBR basics, fundraising terms, pitch structure, and how this platform works over 20 turns.
                </p>
              </div>
              <div>
                <h3 className={styles.instructionsSubheading}>What the feedback covers</h3>
                <p className="m-0">
                  On completion, your pitch answers are scored from 1 to 5 on Clarity, Confidence, and Content. General questions and advisor replies are excluded from scoring.
                </p>
              </div>
            </div>

            <p className={styles.instructionsCaption}>
              Written by a language model simulation. This is a practice guide, not a funding prediction.
            </p>
          </div>
        )}
      </section>

      {/* 3. Selectors Bar */}
      <div className={styles.selectorBar}>
        <div className={styles.dropdownGroup}>
          <Select
            label="Persona"
            value={persona}
            onChange={(e) => setPersona(e.target.value)}
            disabled={Boolean(session && session.status === 'active')}
            options={PERSONA_OPTIONS.map((opt) => ({ value: opt, label: opt }))}
          />

          <Select
            label="Startup"
            value={startup.name}
            onChange={() => {}}
            disabled
            options={[{ value: startup.name, label: startup.name }]}
          />
        </div>

        <div className={styles.disclaimerText}>
          Written by a language model simulation. This is a practice guide, not a funding prediction.
        </div>
      </div>

      <div className={styles.mainLayout}>
        {/* Left: Practice chat */}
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
                  Question {currentQuestionNumber} of {maxTurns}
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

        {/* Right: Rubric & Session status */}
        <div className={styles.rightCol}>
          <div className={styles.rubricCard}>
            <h2 className={styles.rubricTitle}>Rubric guidance</h2>
            <p className="text-base text-text-secondary leading-relaxed">
              Pitch answers are evaluated at the conclusion of the session across three core capabilities:
            </p>

            <div className={styles.rubricItem}>
              <div className={styles.rubricRow}>
                <span className="font-medium">Clarity</span>
                <span className="text-text-muted">1 to 5</span>
              </div>
              <p className="text-sm text-text-muted mt-1 leading-snug">
                Conciseness of problem framing and target customer description.
              </p>
            </div>

            <div className={styles.rubricItem}>
              <div className={styles.rubricRow}>
                <span className="font-medium">Confidence</span>
                <span className="text-text-muted">1 to 5</span>
              </div>
              <p className="text-sm text-text-muted mt-1 leading-snug">
                Defensibility of assumptions and directness when answering pushback.
              </p>
            </div>

            <div className={styles.rubricItem}>
              <div className={styles.rubricRow}>
                <span className="font-medium">Content</span>
                <span className="text-text-muted">1 to 5</span>
              </div>
              <p className="text-sm text-text-muted mt-1 leading-snug">
                Specificity of traction metrics, unit economics, and go-to-market channels.
              </p>
            </div>
          </div>

          <div className={styles.timerCard}>
            <h2 className={styles.timerTitle}>Session status</h2>
            <div className={styles.timerValue}>
              {statusLabels.cardLabel}
            </div>
            <p className="text-sm text-text-muted mt-1">
              Questions answered: {turnsUsed} of {maxTurns}
            </p>
            {session && !statusLabels.isActive && (
              <div className="pt-2">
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
          </div>
        </div>
      </div>
    </div>
  );
}
