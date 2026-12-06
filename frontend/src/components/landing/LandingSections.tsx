import React from 'react';
import { Card } from '@/components/ui/Card';
import { MatchCard } from '@/components/ui/MatchCard';
import { READINESS_LEVELS, scoreToPercent } from '@/lib/readiness';

const NOT_STATEMENTS = [
  {
    title: 'No payments or fee handling',
    detail: 'The platform does not process payments, hold funds, or handle financial transfers.',
  },
  {
    title: 'No equity or brokerage',
    detail: 'We never take equity in any startup or broker investment deals.',
  },
  {
    title: 'No legal or tax advice',
    detail: 'Reference answers cite official sources for information and never advise on your legal case.',
  },
  {
    title: 'No probability claims',
    detail: 'Readiness scores and match percentages never predict funding or hiring outcomes.',
  },
  {
    title: 'Contact details stay hidden',
    detail: 'Email and contact details remain locked until both sides accept an introduction.',
  },
];

const READINESS_DIMENSIONS = [
  {
    index: '01',
    name: 'Problem clarity',
    description: 'How clearly the startup defines the customer pain point and who experiences it.',
  },
  {
    index: '02',
    name: 'Market definition',
    description: 'How well the target market and addressable segments are sized and scoped.',
  },
  {
    index: '03',
    name: 'Differentiation',
    description: 'What sets the product apart from existing alternatives in the local market.',
  },
  {
    index: '04',
    name: 'Business model',
    description: 'How the startup plans to price, deliver value, and sustain unit economics.',
  },
  {
    index: '05',
    name: 'Traction',
    description: 'Evidence of customer adoption, pilot usage, or early revenue milestones.',
  },
  {
    index: '06',
    name: 'Team',
    description: 'Relevant execution experience and complementary skills across the founding team.',
  },
  {
    index: '07',
    name: 'Scalability',
    description: 'Capacity to grow operations and distribution beyond initial pilot customers.',
  },
];

const VERIFICATION_STEPS = [
  {
    step: '01',
    title: 'Create account',
    detail: 'Sign up with your email and choose startup founder, job seeker, mentor, or investor.',
  },
  {
    step: '02',
    title: 'Complete profile',
    detail: 'Add your sector, stage, city, and optional SECP or portfolio details with consent.',
  },
  {
    step: '03',
    title: 'Automated checks',
    detail: 'Automated rules score profile completeness and consistency before review.',
  },
  {
    step: '04',
    title: 'Human reviewer',
    detail: 'A human reviewer examines unclear cases; rejected profiles may submit one appeal.',
  },
  {
    step: '05',
    title: 'Verified badge',
    detail: 'Approved profiles receive a verified status and can send or accept introductions.',
  },
];

export function ReadinessRubricExplainer() {
  return (
    <section
      id="readiness-rubric"
      aria-labelledby="readiness-rubric-heading"
      className="bg-canvas px-4 sm:px-6 md:px-16 py-16 lg:py-20 border-t border-hairline-row"
    >
      <div className="w-full max-w-auth-card lg:max-w-6xl mx-auto space-y-10">
        <div className="max-w-[65ch] space-y-3">
          <p className="font-sans text-sm text-text-secondary">Readiness rubric</p>
          <h2
            id="readiness-rubric-heading"
            className="text-3xl sm:text-4xl font-semibold text-ink tracking-tight"
          >
            Seven dimensions on a 1 to 5{' '}
            <span className="font-bold text-accent">
              rubric.
            </span>
          </h2>
          <p className="text-base sm:text-lg text-text-secondary leading-normal">
            Startup founders receive structured feedback across seven fixed dimensions to identify gaps before meeting mentors or investors.
          </p>
          <p className="font-mono text-sm uppercase tracking-wider text-accent-deep font-semibold">
            A rubric guide, not a funding probability.
          </p>
        </div>

        {/* Example Readiness Score Card (dark readiness card style) */}
        <div
          className="rounded-card bg-ink text-white border border-ink-border p-6 sm:p-8 space-y-6 shadow-elevated"
          data-testid="example-readiness-card"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-ink-border">
            <span className="font-mono text-sm uppercase tracking-wider text-carnet-yellow font-semibold">
              Example readiness score
            </span>
            <span className="text-sm text-white/75">
              7 dimensions · 1 to 5 rubric scale
            </span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-baseline gap-3 flex-wrap">
                <span className="font-sans text-5xl sm:text-6xl font-bold text-white leading-none">
                  3.2 <span className="text-2xl sm:text-3xl font-normal text-white/60">/ 5</span>
                </span>
                <span className="inline-flex items-center px-3 py-1 rounded-sm bg-accent/30 border border-accent/50 text-carnet-yellow font-mono text-xs font-semibold uppercase tracking-wider">
                  Traction ready
                </span>
              </div>
              <p className="text-base text-white/85">
                A rubric guide, not a funding probability.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-md bg-white/5 border border-white/10 px-4 py-3">
                <span className="block font-mono text-xs uppercase tracking-wider text-white/70">
                  Lead strength
                </span>
                <span className="font-sans text-base font-semibold text-white">
                  Problem clarity (4 / 5)
                </span>
              </div>
              <div className="rounded-md bg-white/5 border border-white/10 px-4 py-3">
                <span className="block font-mono text-xs uppercase tracking-wider text-white/70">
                  Chief hurdle
                </span>
                <span className="font-sans text-base font-semibold text-carnet-yellow">
                  Traction (2 / 5)
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="relative w-full">
              <div
                className="w-full h-2 rounded-pill bg-ink-border overflow-hidden relative"
                role="progressbar"
                aria-valuenow={Math.round(scoreToPercent(3.2))}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Example readiness score position"
                data-testid="example-readiness-ruler"
              >
                <div
                  className="h-full bg-accent rounded-pill"
                  style={{ width: `${scoreToPercent(3.2)}%` }}
                />
              </div>
              <div className="relative w-full h-14 mt-2 border-t border-white/10">
                {READINESS_LEVELS.map((item, idx) => {
                  const pct = idx * 25;
                  const alignClass =
                    idx === 0
                      ? 'left-0 items-start text-left'
                      : idx === READINESS_LEVELS.length - 1
                        ? 'right-0 items-end text-right'
                        : '-translate-x-1/2 items-center text-center';
                  const posStyle =
                    idx === READINESS_LEVELS.length - 1 ? undefined : { left: `${pct}%` };
                  return (
                    <div
                      key={item.level}
                      className={`absolute top-0 flex flex-col pt-1.5 ${alignClass}`}
                      style={posStyle}
                    >
                      <span
                        className="w-px h-2 bg-white/30 mb-1"
                        aria-hidden="true"
                      />
                      <span className="font-mono text-sm font-semibold text-carnet-yellow leading-none">
                        {item.level}.0
                      </span>
                      <p className="text-xs sm:text-sm font-medium text-white whitespace-nowrap mt-0.5">
                        {item.label}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* 7 Dimensions Numbered Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {READINESS_DIMENSIONS.map((dim) => (
            <Card key={dim.index} variant="white" padding="default" className="space-y-2">
              <span className="font-mono text-sm font-semibold text-accent-deep">
                {dim.index}
              </span>
              <h3 className="text-xl font-semibold text-ink tracking-tight">
                {dim.name}
              </h3>
              <p className="text-base text-text-secondary leading-normal">
                {dim.description}
              </p>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

export function SampleMatchSection() {
  return (
    <section
      id="sample-match"
      aria-labelledby="sample-match-heading"
      className="bg-canvas px-4 sm:px-6 md:px-16 py-16 lg:py-20 border-t border-hairline-row"
    >
      <div className="w-full max-w-auth-card lg:max-w-6xl mx-auto space-y-8">
        <div className="max-w-[65ch] space-y-3">
          <p className="font-sans text-sm text-text-secondary">Sample match</p>
          <h2
            id="sample-match-heading"
            className="text-3xl sm:text-4xl font-semibold text-ink tracking-tight"
          >
            How a match card{' '}
            <span className="font-bold text-accent">
              reads.
            </span>
          </h2>
          <p className="text-base sm:text-lg text-text-secondary leading-normal">
            Match percentages mean profile similarity, not likelihood of success.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 flex">
            <MatchCard
              id="sample-match-card"
              name="Zayd Tariq · Karachi Logistics"
              role="Sample startup founder profile · Matched with Sana Rauf (Investor, Pre-seed)"
              matchScore={84}
              scoreLabel="profile similarity"
              badgeLabel="Sample"
              tags={['Logistics', 'Pre-seed', 'Karachi', 'PKR 2.5M - 10M']}
              explanation="Matched on logistics sector, pre-seed stage, Karachi location, and PKR ticket range."
              footerNote="Contact details after mutual acceptance"
              className="w-full h-full flex flex-col justify-between"
            />
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between gap-4">
            <Card variant="white" padding="compact" className="space-y-1">
              <p className="font-mono text-sm uppercase tracking-wider text-accent-deep font-semibold">
                01 · Profile similarity
              </p>
              <p className="text-base text-text-secondary leading-normal">
                Shows how closely sector, stage, and city align on paper; never a prediction of funding.
              </p>
            </Card>

            <Card variant="white" padding="compact" className="space-y-1">
              <p className="font-mono text-sm uppercase tracking-wider text-accent-deep font-semibold">
                02 · Why matched factors
              </p>
              <p className="text-base text-text-secondary leading-normal">
                Tags and short notes highlight the shared domain, stage, and PKR thesis behind the match.
              </p>
            </Card>

            <Card variant="white" padding="compact" className="space-y-1">
              <p className="font-mono text-sm uppercase tracking-wider text-accent-deep font-semibold">
                03 · Hidden contact
              </p>
              <p className="text-base text-text-secondary leading-normal">
                Email addresses remain hidden until both sides accept the introduction request.
              </p>
            </Card>
          </div>
        </div>
      </div>
    </section>
  );
}

export function VerificationTimeline() {
  return (
    <section
      id="verification-timeline"
      aria-labelledby="verification-timeline-heading"
      className="bg-canvas px-4 sm:px-6 md:px-16 py-16 lg:py-20 border-t border-hairline-row"
    >
      <div className="w-full max-w-auth-card lg:max-w-6xl mx-auto space-y-10">
        <div className="max-w-[65ch] space-y-3">
          <p className="font-sans text-sm text-text-secondary">Verification flow</p>
          <h2
            id="verification-timeline-heading"
            className="text-3xl sm:text-4xl font-semibold text-ink tracking-tight"
          >
            Profile{' '}
            <span className="font-bold text-accent">
              verification.
            </span>
          </h2>
          <p className="text-base sm:text-lg text-text-secondary leading-normal">
            Verification decisions are made by a human reviewer. Rejected profiles can submit one appeal, and the decision after appeal is final.
          </p>
        </div>

        <ol className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          {VERIFICATION_STEPS.map((item) => (
            <li key={item.step}>
              <Card variant="white" padding="default" className="h-full space-y-2">
                <span className="font-mono text-sm font-semibold text-accent-deep">
                  {item.step}
                </span>
                <h3 className="text-lg font-semibold text-ink">{item.title}</h3>
                <p className="text-base text-text-secondary leading-normal">
                  {item.detail}
                </p>
              </Card>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function WhatThisIsNotStrip() {
  return (
    <section
      id="what-this-is-not"
      aria-labelledby="what-this-is-not-heading"
      className="bg-canvas px-4 sm:px-6 md:px-16 py-16 lg:py-20 border-t border-hairline-row"
    >
      <div className="w-full max-w-auth-card lg:max-w-6xl mx-auto space-y-6">
        <h2
          id="what-this-is-not-heading"
          className="text-2xl sm:text-3xl font-semibold text-ink tracking-tight"
        >
          What this is <span className="font-bold text-accent">not</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {NOT_STATEMENTS.map((item) => (
            <Card key={item.title} variant="white" padding="default" className="space-y-2">
              <span
                className="inline-flex w-8 h-8 rounded-full bg-accent-wash text-accent-deep items-center justify-center"
                aria-hidden="true"
              >
                <svg
                  width={16}
                  height={16}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M5.6 5.6l12.8 12.8" />
                </svg>
              </span>
              <h3 className="text-lg font-semibold text-ink">{item.title}</h3>
              <p className="text-base text-text-secondary leading-normal">
                {item.detail}
              </p>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
