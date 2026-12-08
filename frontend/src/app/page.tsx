'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { FormMessage } from '@/components/ui/FormMessage';
import { ChevronDownIcon, ArrowRightIcon } from '@/components/ui/icons';
import { PublicNav, PublicFooter } from '@/components/layout';
import { useAuth } from '@/context/AuthContext';
import { getRoleDisplayLabel } from '@/lib/roles';
import { ProductPreview } from '@/components/landing/ProductPreview';
import {
  ReadinessRubricExplainer,
  SampleMatchSection,
  VerificationTimeline,
  WhatThisIsNotStrip,
} from '@/components/landing/LandingSections';
import { api, ApiError } from '@/lib/api';

const PLATFORM_NOTES = [
  'Your contact details stay hidden until both you and the other person accept an introduction.',
  'A match score shows how similar two profiles are. It does not promise a hire, a mentorship or an investment.',
  'A person checks every profile before it goes live. If yours is turned down, you can ask for one more check, and that decision is final.',
];

const HOW_IT_WORKS_ITEMS = [
  {
    index: '01',
    title: 'Create your account and choose a role.',
    description:
      'Sign up with your email and choose whether you are a startup founder, job seeker, mentor or investor.',
  },
  {
    index: '02',
    title: 'Build your profile; automated checks and a human reviewer verify it.',
    description:
      'Profiles go through automated checks, then a human reviewer reads them. Your profile goes live once it passes review.',
  },
  {
    index: '03',
    title: 'See your readiness guide (startup founders) and matches by profile similarity.',
    description:
      'Startup founders see a readiness score on a 1 to 5 rubric and a match feed. Other roles see their own matches.',
  },
  {
    index: '04',
    title: 'Request an introduction; contact details appear only after both sides accept.',
    description:
      'You send a request. If the other person accepts, both of you see each other\'s contact details at the same time.',
  },
];

const ROLES_ITEMS = [
  {
    title: 'Startup founders',
    purpose: 'You are building a company and need the right people around you.',
    whatYouGet:
      'a readiness guide on a 1 to 5 rubric, pitch practice, pitch feedback, and matches.',
    howItWorks: [
      'Register as a startup founder and enter your sector, stage, and traction summary in cities such as Karachi, Lahore, or Islamabad.',
      'Automated checks and a human reviewer verify your profile, and SECP registration details can be submitted when applicable.',
      'Run the readiness guide and simulated investor pitch practice, then review mentor and investor matches ranked by profile similarity.',
      'Send an introduction request; contact details are shared only after both sides accept.',
    ],
    whatItIsNot:
      'The readiness guide is a rubric guide, not a funding probability, and the platform does not take equity or broker capital.',
  },
  {
    title: 'Job seekers',
    purpose: 'You are looking for a role at an early-stage startup.',
    whatYouGet:
      'a profile, a resume section, job listings, and matches with founding teams.',
    howItWorks: [
      'Create your profile with your skills, experience, and preferred startup roles across Pakistan.',
      'Automated checks and a human reviewer verify your profile before introduction requests become active.',
      'Upload a resume for line-level feedback and browse curated startup roles and internships.',
      'Review founding team matches ranked by profile similarity and accept introductions when you want to share contact details.',
    ],
    whatItIsNot:
      'Profiles are self-submitted with consent rather than scraped, and the platform only makes introductions rather than acting as a hiring agency.',
  },
  {
    title: 'Mentors',
    purpose: 'You have advised companies and want to give back selectively.',
    whatYouGet: 'a profile and a requests queue to accept or decline.',
    howItWorks: [
      'Set up your mentor profile with your domain background, preferred startup stages, and availability.',
      'Complete automated checks and human verification so startup founders can trust who they are meeting.',
      'Review incoming advisory requests ranked by profile similarity and inspect startup context.',
      'Accept or decline each request; contact details remain hidden unless you both accept.',
    ],
    whatItIsNot:
      'Mentors connect directly through mutual introductions; the platform does not run paid cohort training or manage sessions.',
  },
  {
    title: 'Investors',
    purpose: 'You are evaluating early-stage companies in Pakistan.',
    whatYouGet:
      'a profile, a startup founders feed, and introduction requests to accept or decline.',
    howItWorks: [
      'Add your investment thesis, target sectors, stages, and typical PKR ticket range.',
      'Complete automated checks and human verification, including optional SECP or accreditation details.',
      'Browse the startup founders feed ranked by profile similarity and review incoming introduction requests.',
      'Accept or decline requests; contact details are revealed only after mutual acceptance.',
    ],
    whatItIsNot:
      'The platform does not broker investments, handle payment flows, or charge fees tied to investment outcomes.',
  },
];

const PRINCIPLES_ITEMS = [
  {
    title: 'A rubric guide, not a funding probability.',
    body: 'The readiness guide scores a startup founder profile against a fixed 1 to 5 rubric. It is a guide, not a prediction of whether you will raise money.',
  },
  {
    title: 'Profile similarity, not likelihood of success.',
    body: 'Matches are ranked by how well two profiles fit together. The platform does not predict outcomes.',
  },
  {
    title: 'Contact details after mutual acceptance.',
    body: 'Your contact information stays hidden until you and the other person both accept an introduction request. Neither side can reach the other before that.',
  },
  {
    title: 'Human review for unclear profiles.',
    body: 'Automated checks run first. A human reviewer reads any profile the checks cannot clear. A rejection can be appealed once, and the decision after the appeal is final.',
  },
];

const FAQ_ITEMS = [
  {
    q: 'Who can join?',
    a: 'Startup founders, job seekers, mentors and investors can sign up. Your profile goes through verification before your first introduction.',
  },
  {
    q: 'How are profiles verified?',
    a: 'Profiles go through automated checks followed by a human review. If anything needs to change, the reviewer will say what. The goal is to keep the network honest.',
  },
  {
    q: 'When do I see contact details?',
    a: 'You see another person\'s contact details only after you both accept an introduction request. If either side does not accept, no contact information is shared.',
  },
  {
    q: 'Does the platform help raise money or hire?',
    a: 'No. The platform makes introductions between people whose profiles are a good fit. What happens after that is up to you. There is no brokerage and no fee involved.',
  },
  {
    q: 'What happens if my profile is rejected?',
    a: 'You can appeal once with updated information. If the profile is rejected after the appeal, the decision is final.',
  },
  {
    q: 'What is the readiness guide and what is it not?',
    a: 'The readiness guide evaluates a startup founder profile across seven dimensions on a 1 to 5 rubric and suggests next actions. It is a structured preparation guide, not a funding probability or a guarantee of startup success.',
  },
  {
    q: 'What does a match percentage mean?',
    a: 'A match percentage reflects profile similarity based on sector, stage, skills, and thesis alignment. It indicates how closely two profiles fit on paper, not the likelihood of raising funds or closing a hire.',
  },
  {
    q: 'Who can see my contact details and when?',
    a: 'Your email and contact details stay hidden while browsing or receiving recommendations. They are revealed only to a specific match after both you and the other party accept the introduction request.',
  },
  {
    q: 'How does profile verification work in practice?',
    a: 'Automated checks score profile completeness and consistency first, and a human reviewer examines unclear cases. Every decision is logged, and rejected profiles may submit one appeal with updated details.',
  },
  {
    q: 'What does each role need to complete before matching?',
    a: 'Startup founders need a completed startup profile and readiness evaluation before investor matching opens. Job seekers, mentors, and investors need a completed matching profile with explicit data-processing consent and verified status.',
  },
  {
    q: 'Does the platform handle payments, investments, or equity?',
    a: 'No. The Founder\'s Carnet never takes equity in any startup, does not broker or hold investment money, and does not process payments between investors, startup founders, or job seekers.',
  },
  {
    q: 'Does the platform give legal or tax advice?',
    a: 'No. Any regulatory reference material is strictly informational and cites official sources where available. The platform does not provide legal, tax, or licensing advice for your specific situation.',
  },
  {
    q: 'How can I contact the team?',
    a: 'Use the Get in touch form on this page to send your name, email address, and question directly to the team.',
    hasContactLink: true,
  },
];

const CLOSING_ROLE_CARDS: {
  roleId: 'founder' | 'talent' | 'mentor' | 'investor';
  role: string;
  description: string;
}[] = [
  {
    roleId: 'founder',
    role: 'Startup founder',
    description: 'Build your startup profile, run the readiness guide, and practice your pitch.',
  },
  {
    roleId: 'talent',
    role: 'Job seeker',
    description: 'Share your skills, refine your resume, and connect with startup founders.',
  },
  {
    roleId: 'mentor',
    role: 'Mentor',
    description: 'Review inbound advisory requests matched to your domain background.',
  },
  {
    roleId: 'investor',
    role: 'Investor',
    description: 'Discover verified startups aligned with your sector, stage, and PKR thesis.',
  },
];

const CLOSING_NEXT_STEPS = [
  {
    index: '01',
    text: 'Create an account and choose your role.',
  },
  {
    index: '02',
    text: 'Build your profile for automated checks and a human review.',
  },
  {
    index: '03',
    text: 'Request or accept an introduction; contact details unlock after mutual acceptance.',
  },
];

export default function LandingPage() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [roleSwitchTarget, setRoleSwitchTarget] = useState<{
    roleId: 'founder' | 'talent' | 'mentor' | 'investor';
    label: string;
  } | null>(null);
  const [signingOutForSwitch, setSigningOutForSwitch] = useState(false);
  const [noteIndex, setNoteIndex] = useState(0);
  const [noteDirection, setNoteDirection] = useState<'in' | 'out'>('in');
  const [isNotePaused, setIsNotePaused] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSending, setContactSending] = useState(false);
  const [contactError, setContactError] = useState('');
  const [contactSuccess, setContactSuccess] = useState('');
  const prefersReducedMotionRef = useRef(false);

  useEffect(() => {
    void Promise.resolve().then(() => setMounted(true));
  }, []);

  const hasSession = mounted && Boolean(user);

  const handleJoinRole = (
    roleId: 'founder' | 'talent' | 'mentor' | 'investor',
    label: string
  ) => {
    if (!hasSession || !user) {
      router.push(`/register?role=${roleId}`);
      return;
    }
    if (user.role === roleId) {
      router.push(`/${user.role}/dashboard`);
      return;
    }
    setRoleSwitchTarget({ roleId, label });
  };

  const handleSignOutAndContinue = async () => {
    if (!roleSwitchTarget) return;
    const targetRole = roleSwitchTarget.roleId;
    try {
      setSigningOutForSwitch(true);
      await logout();
      setRoleSwitchTarget(null);
      router.push(`/register?role=${targetRole}`);
    } finally {
      setSigningOutForSwitch(false);
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      prefersReducedMotionRef.current = mediaQuery.matches;
      const handler = (e: MediaQueryListEvent) => {
        prefersReducedMotionRef.current = e.matches;
      };
      mediaQuery.addEventListener('change', handler);
      return () => mediaQuery.removeEventListener('change', handler);
    }
  }, []);

  const goToNote = useCallback((nextIdx: number) => {
    if (prefersReducedMotionRef.current) {
      setNoteIndex(nextIdx);
      return;
    }
    setNoteDirection('out');
    setTimeout(() => {
      setNoteIndex(nextIdx);
      setNoteDirection('in');
    }, 150);
  }, []);

  const prevNote = () =>
    goToNote((noteIndex - 1 + PLATFORM_NOTES.length) % PLATFORM_NOTES.length);
  const nextNote = () =>
    goToNote((noteIndex + 1) % PLATFORM_NOTES.length);

  useEffect(() => {
    if (isNotePaused) return;
    const timer = setInterval(() => {
      if (!prefersReducedMotionRef.current) {
        goToNote((noteIndex + 1) % PLATFORM_NOTES.length);
      }
    }, 6000);
    return () => clearInterval(timer);
  }, [isNotePaused, noteIndex, goToNote]);

  const toggleFaq = (idx: number) => {
    setOpenFaqIndex((current) => (current === idx ? null : idx));
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError('');
    setContactSuccess('');

    const trimmedName = contactName.trim();
    const trimmedEmail = contactEmail.trim().toLowerCase();
    const trimmedMessage = contactMessage.trim();

    if (!trimmedName || trimmedName.length > 120) {
      setContactError('Please enter your name (1 to 120 characters).');
      return;
    }
    if (
      !trimmedEmail ||
      trimmedEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)
    ) {
      setContactError('Please enter a valid email address.');
      return;
    }
    if (!trimmedMessage || trimmedMessage.length > 5000) {
      setContactError('Please enter a message (1 to 5000 characters).');
      return;
    }

    try {
      setContactSending(true);
      await api.post(
        '/contact',
        {
          name: trimmedName,
          email: trimmedEmail,
          message: trimmedMessage,
        },
        { skipAuthRedirect: true }
      );
      setContactName('');
      setContactEmail('');
      setContactMessage('');
      setContactSuccess('Thank you. Your message has been received.');
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
          setContactError('Too many messages sent. Please wait a while before trying again.');
        } else if (err.status === 503) {
          setContactError('Contact service is temporarily unavailable. Please try again later.');
        } else if (err.status === 422) {
          setContactError(err.detail || 'Please check your name, email, and message.');
        } else {
          setContactError(err.detail || 'Could not send your message. Please try again.');
        }
      } else {
        setContactError('Could not reach the server. Please check your connection and try again.');
      }
    } finally {
      setContactSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col selection:bg-accent-wash selection:text-accent-deep">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:min-h-[44px] focus:inline-flex focus:items-center focus:px-4 focus:py-2 focus:rounded-pill focus:bg-ink focus:text-white focus:font-sans focus:text-sm focus:font-semibold focus:outline-none focus:ring-2 focus:ring-accent"
      >
        Skip to content
      </a>

      {/* 1. Glass Pill TopNav */}
      <PublicNav />

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
      {/* 2. Hero Section (full-bleed sign-in gradient artwork, taller min-height) */}
      <section aria-labelledby="hero-heading" className="bg-hero-gradient min-h-hero lg:min-h-hero-desktop flex flex-col justify-center px-4 sm:px-6 md:px-16 py-16 sm:py-20 lg:py-24 text-white">
        <div className="w-full max-w-auth-card lg:max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          {/* Left Column: Headline, subline, CTAs */}
          <div className="lg:col-span-7 min-w-0">
            <h1 id="hero-heading" className="text-4xl sm:text-5xl lg:text-6xl font-bold text-white tracking-tight leading-tight">
              Introductions for{' '}
              <span className="block sm:inline font-serif italic font-normal text-carnet-yellow tracking-normal text-4xl sm:text-5xl lg:text-6xl mt-1 sm:mt-0">
                Pakistan&apos;s startup ecosystem.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-white font-normal leading-relaxed max-w-[65ch] mt-6">
              A network connecting startup founders, job seekers, mentors, and investors across Lahore, Karachi, and Islamabad in PKR. Contact details stay hidden until both sides accept.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 mt-8">
              {hasSession && user ? (
                <Link href={`/${user.role}/dashboard`} className="w-full sm:w-auto">
                  <Button
                    variant="primary"
                    size="lg"
                    className="w-full sm:w-auto"
                    hasBadge
                    badgeIcon={<ArrowRightIcon size={16} direction="up-right" />}
                    onDark
                  >
                    Go to my dashboard
                  </Button>
                </Link>
              ) : (
                <>
                  <Link href="/register" className="w-full sm:w-auto">
                    <Button
                      variant="primary"
                      size="lg"
                      className="w-full sm:w-auto"
                      hasBadge
                      badgeIcon={<ArrowRightIcon size={16} direction="up-right" />}
                      onDark
                    >
                      Create account
                    </Button>
                  </Link>
                  <Link href="/login" className="w-full sm:w-auto">
                    <Button variant="secondary" size="lg" className="w-full sm:w-auto" onDark>
                      Sign in
                    </Button>
                  </Link>
                </>
              )}
            </div>
          </div>

          {/* Right Column: Asymmetric floating note card and trust chip */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            <div
              className="glass-note-card p-6 sm:p-8 text-white w-full rounded-card"
              onMouseEnter={() => setIsNotePaused(true)}
              onMouseLeave={() => setIsNotePaused(false)}
              onFocus={() => setIsNotePaused(true)}
              onBlur={() => setIsNotePaused(false)}
              role="region"
              aria-label="Platform note"
            >
              <div className="flex items-center justify-between mb-4">
                <span className="inline-flex items-center gap-2 font-mono text-sm font-semibold uppercase tracking-wider text-white/90">
                  <svg
                    className="w-4 h-4 text-carnet-yellow"
                    fill="currentColor"
                    viewBox="0 0 256 256"
                    aria-hidden="true"
                  >
                    <path d="M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm0,192a88,88,0,1,1,88-88A88.1,88.1,0,0,1,128,216Zm16-40a8,8,0,0,1-8,8,16,16,0,0,1-16-16V120a8,8,0,0,1,0-16,16,16,0,0,1,16,16v48A8,8,0,0,1,144,176ZM116,84a12,12,0,1,1,12,12A12,12,0,0,1,116,84Z" />
                  </svg>
                  Platform note
                </span>

                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-medium text-white/80">
                    {noteIndex + 1} of {PLATFORM_NOTES.length}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={prevNote}
                      aria-label="Previous note"
                      className="min-w-[44px] min-h-[44px] rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors focus:outline-none focus:ring-2 focus:ring-accent"
                    >
                      <svg
                        className="w-4 h-4 text-white"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={nextNote}
                      aria-label="Next note"
                      className="min-w-[44px] min-h-[44px] rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors focus:outline-none focus:ring-2 focus:ring-accent"
                    >
                      <svg
                        className="w-4 h-4 text-white"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>

              <p
                className={`text-base font-medium leading-relaxed text-white transition-all duration-300 ease-carnet ${
                  noteDirection === 'in' ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2'
                }`}
              >
                {PLATFORM_NOTES[noteIndex]}
              </p>
            </div>

            {/* Trust chip without yellow dot, sentence-case Hanken Grotesk */}
            <div className="glass-note-card p-4 sm:p-6 text-white w-full rounded-card flex items-center justify-center text-center">
              <p className="font-sans text-sm text-white/95 font-medium">
                Contact details after mutual acceptance
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Workspace Preview Section */}
      <ProductPreview />

      {/* 4. Who it is for Section (4 role cards, no Admin) */}
      <section
        id="who-it-is-for"
        aria-labelledby="who-it-is-for-heading"
        className="bg-canvas px-4 sm:px-6 md:px-16 py-16 lg:py-20 border-t border-hairline-row"
      >
        <div className="w-full max-w-auth-card lg:max-w-6xl mx-auto space-y-8">
          <div className="max-w-[65ch] space-y-2">
            <h2
              id="who-it-is-for-heading"
              className="text-3xl sm:text-4xl font-semibold text-ink tracking-tight"
            >
              Who it is <span className="font-bold text-accent">for</span>
            </h2>
            <p className="text-base sm:text-lg text-text-secondary leading-relaxed">
              Four roles across Pakistan&apos;s startup ecosystem, each verified before introductions open.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {CLOSING_ROLE_CARDS.map((card) => (
              <div
                key={card.role}
                className="bg-card rounded-card border border-hairline-row p-6 flex flex-col justify-between gap-4 min-w-0"
              >
                <div className="space-y-2 min-w-0">
                  <h3 className="text-xl font-semibold text-ink">{card.role}</h3>
                  <p className="text-base text-text-secondary leading-relaxed break-words">
                    {card.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleJoinRole(card.roleId, card.role)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-sans font-semibold text-accent-deep hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-control w-fit cursor-pointer"
                >
                  <span>Join as {card.role}</span>
                  <ArrowRightIcon size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. What it is Section (on canvas) */}
      <section id="what-it-is" aria-labelledby="what-it-is-heading" className="bg-canvas px-4 sm:px-6 md:px-16 py-16 lg:py-20 border-t border-hairline-row">
        <div className="w-full max-w-auth-card lg:max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 items-start">
          <div className="lg:col-span-5">
            <h2 id="what-it-is-heading" className="text-3xl sm:text-4xl lg:text-5xl font-semibold text-ink tracking-tight leading-tight">
              Finding the right people should not depend on who you already{' '}
              <span className="font-bold text-accent">know.</span>
            </h2>
          </div>

          <div className="lg:col-span-7 space-y-6 text-base sm:text-lg text-text-secondary leading-relaxed max-w-[65ch]">
            <p>
              Early-stage teams in Pakistan rely on personal networks to find co-founders, advisors, investors and early hires. If your network is thin, the gap is real and hard to close on your own.
            </p>
            <p>
              The Founder&apos;s Carnet builds a profile for every member, gives startup founders a readiness guide on a 1 to 5 rubric, and ranks matches by how well two profiles fit. Optional SECP and PSEB details can be added during verification. Contact details appear only after both sides accept.
            </p>
            <p>
              The platform makes introductions. It does not handle payments, broker deals, take shares, give legal or tax advice, or send outreach on your behalf.
            </p>
          </div>
        </div>
      </section>

      {/* 6. How it works Section (hairline list on canvas) */}
      <section id="how-it-works" aria-labelledby="how-it-works-heading" className="bg-canvas px-4 sm:px-6 md:px-16 py-16 lg:py-20 border-t border-hairline-row">
        <div className="w-full max-w-auth-card lg:max-w-6xl mx-auto">
          <h2 id="how-it-works-heading" className="text-3xl sm:text-4xl font-semibold text-ink tracking-tight mb-10">
            How it <span className="font-bold text-accent">works</span>
          </h2>

          <div className="border-t border-hairline-row">
            {HOW_IT_WORKS_ITEMS.map((item) => (
              <div
                key={item.index}
                className="py-6 border-b border-hairline-row px-4 -mx-4 rounded-control group hover:bg-fill transition-colors duration-200"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-4 sm:gap-6">
                    <span className="font-mono text-sm sm:text-base font-semibold text-text-muted tracking-wider pt-0.5 select-none">
                      {item.index}
                    </span>
                    <div>
                      <h3 className="text-lg sm:text-xl font-medium text-ink tracking-tight">
                        {item.title}
                      </h3>
                      <p className="text-base text-text-secondary mt-2 leading-normal max-w-[65ch]">
                        {item.description}
                      </p>
                    </div>
                  </div>
                  <div className="hidden sm:flex opacity-0 group-hover:opacity-100 transition-opacity duration-200 text-accent pt-1">
                    <ArrowRightIcon size={20} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <ReadinessRubricExplainer />
      <SampleMatchSection />
      <VerificationTimeline />

      {/* 7. Roles Section (hairline table on canvas) */}
      <section id="roles" aria-labelledby="roles-heading" className="bg-canvas px-4 sm:px-6 md:px-16 py-16 lg:py-20 border-t border-hairline-row">
        <div className="w-full max-w-auth-card lg:max-w-6xl mx-auto">
          <h2 id="roles-heading" className="text-3xl sm:text-4xl font-semibold text-ink tracking-tight mb-10">
            Ecosystem <span className="font-bold text-accent">roles</span>
          </h2>

          <div className="border-t border-hairline-row">
            {ROLES_ITEMS.map((role) => (
              <div
                key={role.title}
                className="py-8 border-b border-hairline-row grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start"
              >
                <div className="lg:col-span-5">
                  <h3 className="text-2xl sm:text-3xl font-semibold text-ink tracking-tight">
                    {role.title}
                  </h3>
                  <p className="text-lg text-text-secondary mt-2 leading-normal">
                    {role.purpose}
                  </p>
                </div>
                <div className="lg:col-span-7 space-y-5">
                  <div>
                    {/* Sentence-case Hanken Grotesk label */}
                    <p className="font-sans text-sm font-semibold text-text-secondary mb-1">
                      What you get
                    </p>
                    <p className="text-lg text-ink font-medium leading-normal">
                      {role.whatYouGet}
                    </p>
                  </div>

                  <div>
                    <p className="font-sans text-sm font-semibold text-text-secondary mb-2">
                      How it works
                    </p>
                    <ul className="space-y-2 text-base text-text-secondary leading-normal list-disc pl-5">
                      {role.howItWorks.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ul>
                  </div>

                  <p className="text-base text-text-secondary leading-normal border-l-2 border-accent pl-4">
                    <span className="font-semibold text-ink">What it is not: </span>
                    {role.whatItIsNot}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Principles Section (flat ink monolith, single column below lg) */}
      <section id="principles" aria-labelledby="principles-heading" className="bg-canvas px-4 sm:px-6 md:px-16 py-16 lg:py-20 border-t border-hairline-row">
        <div className="w-full max-w-auth-card lg:max-w-6xl mx-auto">
          <div className="bg-ink rounded-card p-6 sm:p-10 lg:p-12 border border-ink-border text-white">
            {/* Sentence-case Hanken Grotesk eyebrow */}
            <span className="font-sans text-sm text-white/70 mb-3 block">
              Principles
            </span>
            <h2 id="principles-heading" className="text-2xl sm:text-3xl font-semibold text-white tracking-tight mb-8">
              Our commitments to the <span className="font-bold text-carnet-yellow">ecosystem.</span>
            </h2>

            {/* Single column at 768 and below, 2-column only at lg and up */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 pt-4 border-t border-ink-border">
              {PRINCIPLES_ITEMS.map((item) => (
                <div key={item.title} className="space-y-2">
                  <h3 className="text-lg sm:text-xl font-medium text-white tracking-tight">
                    {item.title}
                  </h3>
                  <p className="text-base text-white/80 leading-normal font-normal">
                    {item.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <WhatThisIsNotStrip />

      {/* 9. FAQ Accordion Section */}
      <section id="faq" aria-labelledby="faq-heading" className="bg-canvas px-4 sm:px-6 md:px-16 py-16 lg:py-20 border-t border-hairline-row">
        <div className="w-full max-w-auth-card lg:max-w-6xl mx-auto">
          <h2 id="faq-heading" className="text-3xl sm:text-4xl font-semibold text-ink tracking-tight mb-10">
            Frequently asked <span className="font-bold text-accent">questions</span>
          </h2>

          <div className="border-t border-hairline-row">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={item.q} className="border-b border-hairline-row">
                  <button
                    type="button"
                    onClick={() => toggleFaq(idx)}
                    className="w-full min-h-[44px] py-6 flex items-center justify-between text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-control group"
                    aria-expanded={isOpen}
                  >
                    <span className="text-xl font-medium text-ink group-hover:text-accent transition-colors">
                      {item.q}
                    </span>
                    <span
                      className={`ml-4 text-text-secondary transition-transform duration-200 shrink-0 ${
                        isOpen ? 'rotate-180 text-ink' : ''
                      }`}
                    >
                      <ChevronDownIcon size={20} />
                    </span>
                  </button>
                  {isOpen && (
                    <div className="pb-6 pr-6 text-lg text-text-secondary leading-normal space-y-2">
                      <p>{item.a}</p>
                      {'hasContactLink' in item && item.hasContactLink && (
                        <p>
                          <a
                            href="#contact"
                            className="font-semibold text-accent-deep underline hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
                          >
                            Go to the Get in touch form
                          </a>
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 10. Contact Section */}
      <section id="contact" aria-labelledby="contact-heading" className="bg-canvas px-4 sm:px-6 md:px-16 py-16 lg:py-20 border-t border-hairline-row">
        <div className="w-full max-w-auth-card lg:max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 items-start">
          <div className="lg:col-span-5 max-w-[65ch]">
            <h2 id="contact-heading" className="text-3xl sm:text-4xl font-semibold text-ink tracking-tight mb-4">
              Get in <span className="font-bold text-accent">touch</span>
            </h2>
            <p className="text-base text-text-secondary leading-relaxed">
              Messages are read by the platform team in Pakistan; we aim to reply within a few business days.
            </p>
          </div>

          <div className="lg:col-span-7">
            <form
              onSubmit={handleContactSubmit}
              noValidate
              className="bg-card rounded-card p-6 sm:p-8 border border-hairline-row shadow-glass space-y-4"
            >
              {contactError && (
                <FormMessage variant="error">{contactError}</FormMessage>
              )}

              {contactSuccess && (
                <FormMessage variant="success">{contactSuccess}</FormMessage>
              )}

              <div className="space-y-2">
                <label htmlFor="contact-name" className="block text-sm font-medium text-ink">
                  Your name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  maxLength={120}
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  disabled={contactSending}
                  placeholder="Enter your name"
                  className="w-full h-12 px-4 rounded-control border border-input-border bg-white text-ink placeholder:text-text-muted text-base focus:border-accent focus:ring-[3px] focus:ring-accent-wash outline-none transition-all disabled:bg-fill disabled:cursor-not-allowed"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="contact-email" className="block text-sm font-medium text-ink">
                  Email address
                </label>
                <input
                  id="contact-email"
                  type="email"
                  maxLength={254}
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  disabled={contactSending}
                  placeholder="name@company.com"
                  className="w-full h-12 px-4 rounded-control border border-input-border bg-white text-ink placeholder:text-text-muted text-base focus:border-accent focus:ring-[3px] focus:ring-accent-wash outline-none transition-all disabled:bg-fill disabled:cursor-not-allowed"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="contact-message" className="block text-sm font-medium text-ink">
                  Message
                </label>
                <textarea
                  id="contact-message"
                  rows={4}
                  maxLength={5000}
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  disabled={contactSending}
                  placeholder="Write your message here"
                  className="w-full p-4 rounded-control border border-input-border bg-white text-ink placeholder:text-text-muted text-base resize-none focus:border-accent focus:ring-[3px] focus:ring-accent-wash outline-none transition-all disabled:bg-fill disabled:cursor-not-allowed"
                />
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <Button
                  type="submit"
                  variant="primary"
                  loading={contactSending}
                  disabled={contactSending}
                >
                  {contactSending ? 'Sending...' : 'Send message'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      </section>

      {/* 11. Closing Section (flat ink container above floating footer) */}
      <section aria-labelledby="closing-cta-heading" className="bg-canvas px-4 sm:px-6 lg:px-8 pt-12 pb-8">
        <div className="w-full max-w-[1280px] mx-auto bg-ink border border-ink-border rounded-card p-6 sm:p-10 lg:p-12 text-white space-y-10">
          <div className="space-y-4 max-w-[65ch]">
            <div className="w-12 h-1 bg-accent rounded-pill" aria-hidden="true" />
            <h2 id="closing-cta-heading" className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-tight text-white">
              Ready for an <span className="font-bold text-carnet-yellow">introduction?</span>
            </h2>
            <p className="text-lg text-white/90 leading-normal">
              Create an account, choose your role, build a profile, and receive matches ranked by profile similarity. Contact details stay private until both sides accept an introduction request.
            </p>
          </div>

          {/* What happens next */}
          <div className="pt-6 border-t border-ink-border space-y-4">
            <p className="font-mono text-sm uppercase tracking-wider text-white/80">
              What happens next
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {CLOSING_NEXT_STEPS.map((step) => (
                <div key={step.index} className="flex items-start gap-3">
                  <span className="font-mono text-sm font-semibold text-accent-soft pt-0.5 select-none">
                    {step.index}
                  </span>
                  <p className="text-base text-white/90 leading-normal">
                    {step.text}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Actions & honesty caption */}
          <div className="pt-6 border-t border-ink-border flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex flex-col sm:flex-row gap-4">
              <Link href="/register" className="w-full sm:w-auto">
                <Button
                  variant="accent"
                  size="lg"
                  className="w-full sm:w-auto"
                  hasBadge
                  badgeIcon={<ArrowRightIcon size={16} direction="up-right" />}
                  onDark
                >
                  Create your account
                </Button>
              </Link>
              <Link href="/login" className="w-full sm:w-auto">
                <Button variant="secondary" size="lg" className="w-full sm:w-auto" onDark>
                  Sign in
                </Button>
              </Link>
            </div>

            <p className="text-base text-white/80 leading-normal max-w-[65ch]">
              Match percentages mean profile similarity, and the readiness guide is a rubric guide, not a funding probability.
            </p>
          </div>
        </div>
      </section>
      </main>

      {/* Footer */}
      <PublicFooter />

      {/* Signed-in Role Switch Confirmation Dialog */}
      <Dialog
        open={Boolean(roleSwitchTarget && user)}
        onOpenChange={(open) => {
          if (!open) setRoleSwitchTarget(null);
        }}
        title="Already signed in"
      >
        {user && roleSwitchTarget && (
          <div className="space-y-5 pt-2">
            <p className="text-base text-text-secondary leading-relaxed">
              You&apos;re signed in as {user.fullName || user.email} ({getRoleDisplayLabel(user.role)}). To join as {roleSwitchTarget.label}, sign out first.
            </p>
            <div className="flex flex-col sm:flex-row sm:justify-end gap-3">
              <Button
                type="button"
                variant="secondary"
                className="min-h-[44px]"
                disabled={signingOutForSwitch}
                onClick={() => {
                  setRoleSwitchTarget(null);
                  router.push(`/${user.role}/dashboard`);
                }}
              >
                Go to my dashboard
              </Button>
              <Button
                type="button"
                variant="primary"
                className="min-h-[44px]"
                loading={signingOutForSwitch}
                disabled={signingOutForSwitch}
                onClick={() => void handleSignOutAndContinue()}
              >
                {signingOutForSwitch ? 'Signing out...' : 'Sign out and continue'}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
