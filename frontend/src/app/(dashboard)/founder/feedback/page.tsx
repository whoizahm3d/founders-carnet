'use client';

import { Suspense, useEffect, useState, useTransition } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActionPlanCard, Button } from '@/components/ui';
import { ChevronDownIcon, ChevronUpIcon } from '@/components/ui/icons';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import type { PitchSessionRead, StartupRead } from '@/types/founder';
import styles from './PitchFeedback.module.css';

type SessionKind = 'investor' | 'advisor' | 'topic';

function getSessionKind(persona?: string | null): SessionKind {
  if (!persona) return 'investor';
  const normalized = persona.trim().toLowerCase();
  if (normalized.includes('investor') || normalized.includes('vc')) {
    return 'investor';
  }
  if (
    normalized.startsWith('startup advisor') ||
    normalized.startsWith('general q&a') ||
    normalized.startsWith('generic q&a')
  ) {
    return 'advisor';
  }
  return 'topic';
}

function getSessionScoreAverage(session: PitchSessionRead): number | null {
  const kind = getSessionKind(session.persona);
  if (kind === 'advisor' || !session.scores) return null;
  if (kind === 'topic') {
    const c = session.scores.clarity?.score;
    const s = session.scores.specificity?.score;
    const e = session.scores.evidence?.score;
    if (typeof c === 'number' && typeof s === 'number' && typeof e === 'number') {
      return (c + s + e) / 3;
    }
    return null;
  }
  const c = session.scores.clarity?.score;
  const conf = session.scores.confidence?.score;
  const cont = session.scores.content?.score;
  if (typeof c === 'number' && typeof conf === 'number' && typeof cont === 'number') {
    return (c + conf + cont) / 3;
  }
  return null;
}

function PitchFeedbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionIdParam = searchParams.get('session') ?? searchParams.get('session_id');
  const { isLoading: authLoading } = useAuth();

  const [loaded, setLoaded] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [startup, setStartup] = useState<StartupRead | null>(null);
  const [history, setHistory] = useState<PitchSessionRead[]>([]);
  const [selectedSession, setSelectedSession] = useState<PitchSessionRead | null>(null);
  const [showQuestions, setShowQuestions] = useState(false);
  const [showFullTranscript, setShowFullTranscript] = useState(false);
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>({});
  const [, startTransition] = useTransition();

  const token = authStorage.getToken();
  const isLoading = authLoading || (Boolean(token) && !loaded && !errorMsg);

  useEffect(() => {
    if (authLoading) return;

    const token = authStorage.getToken();
    if (!token) return;

    let cancelled = false;

    async function loadData() {
      try {
        const startups = await api.get<StartupRead[]>('/founders/me/startups', { token });
        if (cancelled) return;

        setErrorMsg(null);

        if (!startups || startups.length === 0) {
          setStartup(null);
          setLoaded(true);
          return;
        }

        const activeStartup = startups[0];
        setStartup(activeStartup);

        const sessions = await api.get<PitchSessionRead[]>(
          `/pitch/history?startup_id=${activeStartup.id}`,
          { token }
        );
        if (cancelled) return;

        const sessionList = Array.isArray(sessions) ? sessions : [];
        setHistory(sessionList);

        let target: PitchSessionRead | null = null;
        if (sessionIdParam) {
          const parsedId = parseInt(sessionIdParam, 10);
          target = sessionList.find((s) => s.id === parsedId) ?? null;
        }

        if (!target) {
          const completed = sessionList.filter((s) => s.status === 'completed');
          target = completed.length > 0 ? completed[0] : (sessionList[0] ?? null);
        }

        setSelectedSession(target);
        setLoaded(true);
      } catch (err) {
        if (cancelled) return;
        setLoaded(true);
        if (err instanceof ApiError) {
          if (err.status === 429) {
            setErrorMsg('Too many requests. Please wait a moment before trying again.');
          } else if (err.status === 503) {
            setErrorMsg('Service is temporarily unavailable. Please try again shortly.');
          } else if (err.status === 502) {
            setErrorMsg('Unable to retrieve pitch feedback right now. The transcript is preserved.');
          } else {
            setErrorMsg(err.message || 'Failed to load feedback session.');
          }
        } else {
          setErrorMsg('An unexpected error occurred while loading session feedback.');
        }
      }
    }

    loadData();

    return () => {
      cancelled = true;
    };
  }, [authLoading, sessionIdParam]);

  const toggleStep = (id: string) => {
    setCompletedSteps((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  if (isLoading) {
    return (
      <div className={styles.container}>
        <PageHeader title="Session feedback" subtitle="Loading feedback details..." />
        <div className={styles.card}>
          <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-secondary)' }}>
            Loading pitch simulation feedback...
          </p>
        </div>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className={styles.container}>
        <PageHeader title="Session feedback" subtitle="Practice guide" />
        <div
          role="alert"
          className="flex items-start gap-2.5 px-4 py-3 rounded-control bg-status-error-wash border border-status-error/20 text-sm text-status-error"
        >
          <span>{errorMsg}</span>
        </div>
        <div style={{ marginTop: 'var(--space-4)' }}>
          <Button variant="secondary" onClick={() => router.push('/founder/pitch')}>
            Back to pitch practice
          </Button>
        </div>
      </div>
    );
  }

  if (!startup) {
    return (
      <div className={styles.container}>
        <PageHeader title="Session feedback" subtitle="Practice guide" />
        <div className="p-8 rounded-card border border-row-line bg-card text-center max-w-xl mx-auto my-8 space-y-4 shadow-sm">
          <h2 className="text-base font-bold text-ink">
            Add your startup profile first
          </h2>
          <p className="text-sm text-text-secondary leading-relaxed">
            To view pitch simulation feedback and practice runs, create your startup profile.
          </p>
          <Link href="/founder/profile">
            <Button variant="primary">Add your startup profile first.</Button>
          </Link>
        </div>
      </div>
    );
  }

  if (!selectedSession) {
    return (
      <div className={styles.container}>
        <PageHeader title="Session feedback" subtitle="Practice guide" />
        <div className="p-8 rounded-card border border-row-line bg-card text-center max-w-xl mx-auto my-8 space-y-4 shadow-sm">
          <h2 className="text-base font-bold text-ink">
            No pitch sessions found
          </h2>
          <p className="text-sm text-text-secondary leading-relaxed">
            Complete a practice pitch session to receive rubric feedback and actionable suggestions.
          </p>
          <Link href="/founder/pitch">
            <Button variant="primary">Start a pitch session</Button>
          </Link>
        </div>
      </div>
    );
  }

  const sessionKind = getSessionKind(selectedSession.persona);
  const isAdvisorSession = sessionKind === 'advisor';
  const isTopicSession = sessionKind === 'topic';
  const isNonInvestor = sessionKind !== 'investor';
  const scores = isAdvisorSession ? null : selectedSession.scores;
  const advisorSummary = isNonInvestor ? selectedSession.scores?.summary : undefined;

  const clarityScore = scores?.clarity?.score ?? null;
  const confidenceScore = sessionKind === 'investor' ? (scores?.confidence?.score ?? null) : null;
  const contentScore = sessionKind === 'investor' ? (scores?.content?.score ?? null) : null;
  const specificityScore = isTopicSession ? (scores?.specificity?.score ?? null) : null;
  const evidenceScore = isTopicSession ? (scores?.evidence?.score ?? null) : null;

  const sessionNote =
    typeof selectedSession.scores?.note === 'string'
      ? selectedSession.scores.note
      : isAdvisorSession
        ? 'Not scored, founder-led Q&A.'
        : isTopicSession
          ? 'Topic answer score, a practice guide, not a funding probability.'
          : null;

  const activeScoreValues = (
    isTopicSession
      ? [clarityScore, specificityScore, evidenceScore]
      : [clarityScore, confidenceScore, contentScore]
  ).filter((s): s is number => typeof s === 'number');

  const averageScore =
    activeScoreValues.length === 3
      ? ((activeScoreValues[0] + activeScoreValues[1] + activeScoreValues[2]) / 3).toFixed(1)
      : null;

  const scoredDimensions = (
    isTopicSession
      ? [
          { key: 'clarity', label: 'Clarity', entry: scores?.clarity },
          { key: 'specificity', label: 'Specificity', entry: scores?.specificity },
          { key: 'evidence', label: 'Evidence', entry: scores?.evidence },
        ]
      : [
          { key: 'clarity', label: 'Clarity', entry: scores?.clarity },
          { key: 'confidence', label: 'Confidence', entry: scores?.confidence },
          { key: 'content', label: 'Content', entry: scores?.content },
        ]
  ).filter(
    (item): item is { key: string; label: string; entry: { score: number; reasoning: string } } =>
      Boolean(item.entry && typeof item.entry.score === 'number')
  );

  const wentWellItems = scoredDimensions.filter((d) => d.entry.score >= 4);
  const fallbackBest =
    wentWellItems.length === 0 && scoredDimensions.length > 0
      ? [[...scoredDimensions].sort((a, b) => b.entry.score - a.entry.score)[0]]
      : wentWellItems;

  const toImproveItems = scoredDimensions.filter((d) => d.entry.score < 4);

  // Next steps derived from advisor/topic summary, score reasoning, or honest empty state
  const derivedSteps: { id: string; text: string }[] = advisorSummary?.next_steps?.length
    ? advisorSummary.next_steps.map((text, idx) => ({ id: `advisor-step-${idx}`, text }))
    : [];
  if (!advisorSummary) {
    for (const item of scoredDimensions) {
      if (item.entry.reasoning) {
        derivedSteps.push({ id: item.key, text: item.entry.reasoning });
      }
    }
  }

  // Session turns / transcript
  const turns = selectedSession.turns ?? [];
  const questionTurns = turns.filter((t) => t.speaker === 'investor');

  // Completed sessions and covered topics for progress blocks
  const completedSessions = history.filter((s) => s.status === 'completed');
  const coveredTopics = Array.from(
    new Set(
      completedSessions
        .filter((s) => getSessionKind(s.persona) === 'topic')
        .map((s) => s.persona)
    )
  );

  const headerSubtitle = isNonInvestor
    ? `Session type: ${selectedSession.persona || 'Startup advisor'} | Session status: ${selectedSession.status}`
    : `Investor persona: ${selectedSession.persona} | Session status: ${selectedSession.status}`;

  const handleSelectSession = (sessionItem: PitchSessionRead) => {
    setSelectedSession(sessionItem);
    router.push(`/founder/feedback?session=${sessionItem.id}`);
  };

  return (
    <div className={styles.container}>
      <PageHeader
        title="Session feedback"
        subtitle={headerSubtitle}
        caption="A rubric guide, not a funding probability."
      />

      {/* Honest simulation disclaimer */}
      <div className={styles.simulationNotice}>
        <span>Written by a language model simulation. This is a practice guide, not a funding prediction.</span>
      </div>

      <div className={styles.mainLayout}>
        {/* Left column */}
        <div className={styles.leftCol}>
          {/* Feedback by rubric / Topic score / Q&A summary */}
          <div className={styles.card}>
            <div className={styles.headerRow}>
              <span className={styles.cardTitle}>
                {isAdvisorSession
                  ? 'Session summary'
                  : isTopicSession
                    ? 'Topic answer score'
                    : 'Feedback by rubric'}
              </span>
              <span className={styles.averageText}>
                {averageScore !== null ? (
                  <>
                    Session average <span className={styles.averageScore}>{averageScore} / 5</span>
                  </>
                ) : isAdvisorSession ? (
                  <span>Not scored, founder-led Q&amp;A</span>
                ) : sessionNote ? (
                  <span>Not scored</span>
                ) : (
                  <span>Scores pending</span>
                )}
              </span>
            </div>

            {isTopicSession && averageScore !== null && (
              <p className="text-sm text-text-muted">
                Topic answer score, a practice guide, not a funding probability.
              </p>
            )}

            {isAdvisorSession || (activeScoreValues.length < 3 && sessionNote) ? (
              <div className="space-y-4">
                <p className="text-base text-text-secondary leading-relaxed">
                  {sessionNote || 'Not scored, founder-led Q&A.'}
                </p>

                {isAdvisorSession && (
                  <div className="p-4 rounded-control bg-canvas border border-hairline-subtle space-y-2">
                    <h3 className="text-base font-semibold text-ink">Practice coverage</h3>
                    <p className="text-sm text-text-secondary">
                      Completed sessions: {completedSessions.length}
                    </p>
                    <p className="text-sm text-text-secondary">
                      Topics covered:{' '}
                      {coveredTopics.length > 0 ? coveredTopics.join(', ') : 'None yet'}
                    </p>
                  </div>
                )}

                {advisorSummary?.key_takeaways && advisorSummary.key_takeaways.length > 0 && (
                  <div className="space-y-2 pt-3 border-t border-row-line">
                    <h3 className="text-base font-semibold text-ink">Key takeaways</h3>
                    <ul className="space-y-2 list-disc pl-5 text-base text-text-secondary leading-relaxed">
                      {advisorSummary.key_takeaways.map((takeaway, idx) => (
                        <li key={idx}>{takeaway}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className={styles.rubricList}>
                  {scoredDimensions.map((dim) => (
                    <div key={dim.key} className={styles.rubricItem}>
                      <div className={styles.itemHeader}>
                        <span>{dim.label}</span>
                        <span className={styles.itemScore}>{dim.entry.score} / 5</span>
                      </div>
                      <div className={styles.track}>
                        <div
                          className={styles.bar}
                          style={{ width: `${(dim.entry.score / 5) * 100}%` }}
                        />
                      </div>
                      <p className={styles.feedbackNote}>{dim.entry.reasoning}</p>
                    </div>
                  ))}
                </div>

                {advisorSummary?.key_takeaways && advisorSummary.key_takeaways.length > 0 && (
                  <div className="space-y-2 pt-3 border-t border-row-line">
                    <h3 className="text-base font-semibold text-ink">Key takeaways</h3>
                    <ul className="space-y-2 list-disc pl-5 text-base text-text-secondary leading-relaxed">
                      {advisorSummary.key_takeaways.map((takeaway, idx) => (
                        <li key={idx}>{takeaway}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Session questions */}
          <div className={styles.card}>
            <button
              type="button"
              onClick={() => setShowQuestions((prev) => !prev)}
              aria-expanded={showQuestions}
              aria-controls="feedback-session-questions"
              className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-control"
            >
              <span className={styles.cardTitle}>
                Session questions ({questionTurns.length})
              </span>
              {showQuestions ? <ChevronUpIcon size={20} /> : <ChevronDownIcon size={20} />}
            </button>

            {showQuestions && (
              <div id="feedback-session-questions" className="pt-3 border-t border-row-line">
                {questionTurns.length === 0 ? (
                  <p className="text-base text-text-secondary">
                    No question records available for this session.
                  </p>
                ) : (
                  <div className={styles.struggledList}>
                    {questionTurns.map((turn, idx) => (
                      <div key={`question-${turn.turn_number}-${idx}`} className={styles.struggledItem}>
                        <span className={styles.struggledIcon}>Q{idx + 1}</span>
                        <div className={styles.struggledContent}>
                          <span className={styles.questionText}>{turn.content}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Transcript */}
          <div className={styles.card}>
            <button
              type="button"
              onClick={() => setShowFullTranscript((prev) => !prev)}
              aria-expanded={showFullTranscript}
              aria-controls="feedback-full-transcript"
              className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-control"
            >
              <span className={styles.cardTitle}>
                Transcript ({turns.length})
              </span>
              {showFullTranscript ? <ChevronUpIcon size={20} /> : <ChevronDownIcon size={20} />}
            </button>

            {showFullTranscript && (
              <div
                id="feedback-full-transcript"
                style={{
                  marginTop: 'var(--space-3)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--space-3)',
                  borderTop: '1px solid var(--color-row-line)',
                  paddingTop: 'var(--space-3)',
                }}
              >
                {turns.length === 0 ? (
                  <p className="text-base text-text-secondary">
                    No transcript entries recorded.
                  </p>
                ) : (
                  turns.map((turn, idx) => {
                    const speakerLabel =
                      turn.speaker === 'investor'
                        ? isAdvisorSession
                          ? 'Startup advisor'
                          : 'Simulated investor'
                        : turn.speaker === 'founder'
                        ? 'You'
                        : turn.speaker;
                    return (
                      <div key={`turn-${turn.turn_number}-${idx}`} className="text-base">
                        <p className="font-semibold text-ink">
                          Turn {turn.turn_number} ({speakerLabel})
                        </p>
                        <p className="text-text-secondary mt-1 leading-relaxed">
                          {turn.content}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Past sessions */}
          <div className={styles.card}>
            <div className={styles.cardTitle}>Past sessions</div>
            {history.length === 0 ? (
              <p className="text-base text-text-secondary">No sessions recorded yet.</p>
            ) : (
              <ul className="divide-y divide-row-line">
                {history.map((item) => {
                  const itemKind = getSessionKind(item.persona);
                  const itemAvgValue = getSessionScoreAverage(item);
                  const itemAvg = itemAvgValue !== null ? itemAvgValue.toFixed(1) : null;
                  const itemDate = item.created_at
                    ? new Date(item.created_at).toLocaleDateString()
                    : `Session ${item.id}`;
                  const isSelected = item.id === selectedSession.id;
                  const statusText = itemAvg
                    ? `${itemAvg} / 5 · ${itemKind === 'topic' ? 'Topic' : 'Investor'}`
                    : 'Not scored';

                  return (
                    <li key={item.id} className="py-2">
                      <button
                        type="button"
                        onClick={() => handleSelectSession(item)}
                        aria-current={isSelected ? 'true' : undefined}
                        className={`w-full min-h-[44px] px-3 py-2 rounded-control text-left flex items-center justify-between gap-3 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                          isSelected
                            ? 'bg-accent-wash text-ink border border-accent/40'
                            : 'hover:bg-fill text-ink'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-base font-semibold break-words">{item.persona}</div>
                          <div className="text-sm text-text-secondary">
                            {itemDate} · {item.status}
                          </div>
                        </div>
                        <span className="font-mono text-sm font-semibold text-accent-deep shrink-0 whitespace-nowrap text-right">
                          {statusText}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Right column */}
        <div className={styles.rightCol}>
          {/* What went well */}
          <div className={styles.card}>
            <div className={styles.cardTitle}>What went well</div>
            {advisorSummary?.what_went_well && advisorSummary.what_went_well.length > 0 ? (
              <ul className="space-y-2 list-disc pl-5 text-base text-text-secondary leading-relaxed">
                {advisorSummary.what_went_well.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            ) : isAdvisorSession ? (
              <p className="text-base text-text-secondary leading-relaxed">
                {sessionNote || 'Review your conversation transcript on the left for advisor guidance.'}
              </p>
            ) : fallbackBest.length === 0 ? (
              <p className="text-base text-text-secondary leading-relaxed">
                Complete a scored pitch session to see strengths highlighted from your answers.
              </p>
            ) : (
              <ul className="space-y-3 text-base text-text-secondary leading-relaxed">
                {fallbackBest.map((item) => (
                  <li key={item.key}>
                    <strong className="text-ink">{item.label} ({item.entry.score} / 5):</strong>{' '}
                    {item.entry.reasoning}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* What to improve */}
          <div className={styles.card}>
            <div className={styles.cardTitle}>What to improve</div>
            {advisorSummary?.what_to_improve && advisorSummary.what_to_improve.length > 0 ? (
              <ul className="space-y-2 list-disc pl-5 text-base text-text-secondary leading-relaxed">
                {advisorSummary.what_to_improve.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            ) : isAdvisorSession ? (
              <p className="text-base text-text-secondary leading-relaxed">
                {sessionNote || 'Switch to an investor persona when you are ready for scored pitch practice.'}
              </p>
            ) : toImproveItems.length === 0 ? (
              <p className="text-base text-text-secondary leading-relaxed">
                {scoredDimensions.length > 0
                  ? 'All scored rubric dimensions reached 4 or above in this session.'
                  : 'No improvement notes recorded for this session yet.'}
              </p>
            ) : (
              <ul className="space-y-3 text-base text-text-secondary leading-relaxed">
                {toImproveItems.map((item) => (
                  <li key={item.key}>
                    <strong className="text-ink">{item.label} ({item.entry.score} / 5):</strong>{' '}
                    {item.entry.reasoning}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Action plan */}
          <div className="space-y-2">
            <ActionPlanCard sessionId={selectedSession.id} title="Action plan" />
            <p className="font-sans text-sm text-white/80">
              Finished some actions?{' '}
              <Link href="/founder/profile" className="underline hover:text-white">
                Update your profile
              </Link>
              , then recalculate your readiness score.
            </p>
          </div>

          {/* Suggested next steps */}
          <div className={styles.card}>
            <div className={styles.cardTitle}>Suggested next steps</div>
            {derivedSteps.length === 0 ? (
              <p className="text-base text-text-secondary leading-relaxed">
                {isAdvisorSession
                  ? 'Apply the numbered actions from your advisor transcript and update your startup profile.'
                  : 'No specific next steps provided for this session.'}
              </p>
            ) : (
              <div className={styles.checklist}>
                {derivedSteps.map((step) => {
                  const isChecked = !!completedSteps[step.id];
                  return (
                    <label key={step.id} className={styles.checklistItem}>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleStep(step.id)}
                        className={styles.checkboxInput}
                      />
                      <span
                        style={{
                          textDecoration: isChecked ? 'line-through' : 'none',
                          opacity: isChecked ? 0.6 : 1,
                        }}
                      >
                        {step.text}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Progress across sessions */}
          <div className={styles.card}>
            <div className={styles.cardTitle}>Progress across sessions</div>

            {completedSessions.length === 0 ? (
              <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-secondary)' }}>
                No other completed sessions yet.
              </p>
            ) : (
              completedSessions.slice(0, 5).map((session, index) => {
                const avgVal = getSessionScoreAverage(session);
                const sAvg = avgVal !== null ? avgVal.toFixed(1) : null;
                const sPct = sAvg ? ((parseFloat(sAvg) / 5) * 100).toFixed(0) : '0';
                const dateStr = session.created_at
                  ? new Date(session.created_at).toLocaleDateString()
                  : `Session ${index + 1}`;

                return (
                  <div key={session.id} className={styles.progressItem}>
                    <div className={styles.progressItemHeader}>
                      <span className={styles.sessionDate}>
                        {session.persona} · {dateStr}
                      </span>
                      <span className={styles.sessionScore}>
                        {sAvg ? `${sAvg} / 5` : 'Not scored'}
                      </span>
                    </div>
                    {sAvg && (
                      <div className={styles.track}>
                        <div className={styles.bar} style={{ width: `${sPct}%` }} />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <Link href="/founder/pitch">
            <Button variant="primary" block>
              Practice again
            </Button>
          </Link>

          <Button
            variant="secondary"
            block
            onClick={() => {
              startTransition(() => {
                router.push('/founder/dashboard');
              });
            }}
          >
            Back to dashboard
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function PitchFeedbackPage() {
  return (
    <Suspense
      fallback={
        <div className={styles.container}>
          <PageHeader title="Session feedback" subtitle="Loading feedback details..." />
          <div className={styles.card}>
            <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-secondary)' }}>
              Loading pitch simulation feedback...
            </p>
          </div>
        </div>
      }
    >
      <PitchFeedbackContent />
    </Suspense>
  );
}
