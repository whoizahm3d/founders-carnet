'use client';

import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Image from 'next/image';
import styles from './ProductPreview.module.css';

interface PreviewRole {
  id: 'founder' | 'talent' | 'mentor' | 'investor' | 'admin';
  label: string;
  image: string;
  alt: string;
  caption: string;
}

const PREVIEW_ROLES: PreviewRole[] = [
  {
    id: 'founder',
    label: 'Startup founders',
    image: '/previews/founder_dashboard_1440.png',
    alt: 'Startup founder dashboard with readiness rubric and matches',
    caption:
      'Review your profile, see matched mentors and investors, and request introductions.',
  },
  {
    id: 'talent',
    label: 'Job seekers',
    image: '/previews/talent_dashboard_1440.png',
    alt: 'Job seeker dashboard with matched roles and application tracking',
    caption:
      'Manage applications and explore startup roles matched to your profile across Pakistan.',
  },
  {
    id: 'mentor',
    label: 'Mentors',
    image: '/previews/mentor_dashboard_1440.png',
    alt: 'Mentor dashboard with advisory requests and mentee list',
    caption:
      'Review advisory requests, manage active mentees, and update your mentee availability.',
  },
  {
    id: 'investor',
    label: 'Investors',
    image: '/previews/investor_dashboard_1440.png',
    alt: 'Investor dashboard with thesis summary and startup founder matches',
    caption:
      'Explore startup founder matches aligned with your thesis and review inbound introduction requests.',
  },
  {
    id: 'admin',
    label: 'Admin',
    image: '/previews/admin_dashboard_1440.png',
    alt: 'Admin console with review queue and profile escalations',
    caption:
      'Review escalated profiles, inspect applicant documentation, and adjudicate appeals.',
  },
];

const IDLE_START_DELAY_MS = 1500;
const IDLE_STEP_INTERVAL_MS = 2000;

function subscribeReducedMotion(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => undefined;
  }
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

export function ProductPreview() {
  const [activeRoleIndex, setActiveRoleIndex] = useState(0);
  const [pinnedState, setIsPinned] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isIdleAdvancing, setIsIdleAdvancing] = useState(false);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );
  const isPinned = pinnedState && !reducedMotion;
  const [scrollSeq, setScrollSeq] = useState(0);

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const currentRole = PREVIEW_ROLES[activeRoleIndex];

  // Scroll-linked progress via passive scroll + requestAnimationFrame
  useEffect(() => {
    if (typeof window === 'undefined' || reducedMotion) {
      return;
    }

    let rafId = 0;

    const updateFromScroll = () => {
      rafId = 0;
      const wrapper = wrapperRef.current;
      if (!wrapper) return;

      const rect = wrapper.getBoundingClientRect();
      const scrollable = wrapper.offsetHeight - window.innerHeight;
      const pinnedNow = rect.top <= 96 && rect.bottom >= window.innerHeight * 0.5;
      setIsPinned(pinnedNow);

      if (scrollable > 0 && rect.top <= 96 && rect.bottom >= window.innerHeight * 0.5) {
        const progress = Math.min(1, Math.max(0, -rect.top / scrollable));
        const nextIndex = Math.min(
          PREVIEW_ROLES.length - 1,
          Math.floor(progress * PREVIEW_ROLES.length)
        );
        setActiveRoleIndex(nextIndex);
      }
    };

    const onScroll = () => {
      setIsIdleAdvancing(false);
      setScrollSeq((prev) => prev + 1);
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateFromScroll);
      }
    };

    updateFromScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [reducedMotion]);

  // Idle auto-advance when pinned and user has not scrolled recently
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      reducedMotion ||
      !isPinned ||
      isPaused ||
      activeRoleIndex >= PREVIEW_ROLES.length - 1
    ) {
      return;
    }

    const delay = isIdleAdvancing ? IDLE_STEP_INTERVAL_MS : IDLE_START_DELAY_MS;
    const timer = window.setTimeout(() => {
      setIsIdleAdvancing(true);
      setActiveRoleIndex((prev) =>
        prev < PREVIEW_ROLES.length - 1 ? prev + 1 : prev
      );
    }, delay);

    return () => window.clearTimeout(timer);
  }, [activeRoleIndex, isIdleAdvancing, isPaused, isPinned, reducedMotion, scrollSeq]);

  // Pause idle auto-advance when document is hidden
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => {
      if (document.hidden) {
        setIsPaused(true);
      } else {
        setIsPaused(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const handleSelectTab = (idx: number) => {
    setIsIdleAdvancing(false);
    setActiveRoleIndex(idx);

    if (typeof window === 'undefined' || reducedMotion) {
      return;
    }

    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const scrollable = wrapper.offsetHeight - window.innerHeight;
    if (scrollable > 0) {
      const wrapperTop = window.scrollY + wrapper.getBoundingClientRect().top;
      const targetProgress = idx / PREVIEW_ROLES.length;
      window.scrollTo({
        top: wrapperTop + targetProgress * scrollable + 4,
        behavior: 'smooth',
      });
    }
  };

  const handleSkipPreview = () => {
    setIsIdleAdvancing(false);
    if (typeof window === 'undefined') return;
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const belowWrapperTop =
      window.scrollY + wrapper.getBoundingClientRect().top + wrapper.offsetHeight;
    window.scrollTo({
      top: belowWrapperTop,
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    let nextIndex = index;

    if (e.key === 'ArrowRight') {
      nextIndex = (index + 1) % PREVIEW_ROLES.length;
    } else if (e.key === 'ArrowLeft') {
      nextIndex = (index - 1 + PREVIEW_ROLES.length) % PREVIEW_ROLES.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = PREVIEW_ROLES.length - 1;
    } else {
      return;
    }

    e.preventDefault();
    handleSelectTab(nextIndex);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <section
      id="preview"
      className="bg-canvas px-4 sm:px-6 md:px-16 py-12 lg:py-16 border-t border-hairline-row"
      aria-labelledby="product-preview-heading"
    >
      <div ref={wrapperRef} className={styles.pinWrapper}>
        <div className={styles.stickyInner}>
          <div className="w-full max-w-auth-card lg:max-w-6xl mx-auto flex flex-col items-center">
            {/* Section Header */}
            <div className="text-center max-w-2xl mx-auto mb-6 sm:mb-8">
              <p className="font-sans text-sm text-text-secondary mb-2">Preview</p>
              <h2
                id="product-preview-heading"
                className="text-3xl sm:text-4xl font-semibold text-ink tracking-tight mb-3"
              >
                A look inside the{' '}
                <span className="font-bold text-accent">
                  workspace.
                </span>
              </h2>
              <p className="text-base sm:text-lg text-text-secondary leading-normal">
                Explore the dashboard designed for each role in the network.
              </p>
            </div>

            {/* Accessible Switcher + Skip preview */}
            <div className="w-full flex flex-col sm:flex-row items-center justify-center gap-3 mb-6">
              <div
                role="tablist"
                aria-label="Dashboard role previews"
                className="flex flex-wrap items-center justify-center gap-1.5 p-1.5 rounded-pill bg-fill border border-hairline-subtle shadow-sm max-w-full"
              >
                {PREVIEW_ROLES.map((role, idx) => {
                  const isSelected = activeRoleIndex === idx;
                  return (
                    <button
                      key={role.id}
                      ref={(el) => {
                        tabRefs.current[idx] = el;
                      }}
                      type="button"
                      role="tab"
                      id={`preview-tab-${role.id}`}
                      aria-controls={`preview-panel-${role.id}`}
                      aria-selected={isSelected}
                      tabIndex={isSelected ? 0 : -1}
                      onClick={() => handleSelectTab(idx)}
                      onKeyDown={(e) => handleKeyDown(e, idx)}
                      className={`min-h-[44px] min-w-[44px] px-3.5 sm:px-4 py-2 rounded-pill font-mono text-sm uppercase tracking-[0.05em] transition-colors duration-300 ease-carnet motion-reduce:transition-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 ${
                        isSelected
                          ? 'bg-ink text-white font-semibold shadow-sm'
                          : 'text-text-secondary hover:text-ink hover:bg-white/60'
                      }`}
                    >
                      {role.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleSkipPreview}
                className="min-h-[44px] px-4 py-2 rounded-pill font-sans text-sm font-semibold text-text-secondary hover:text-ink hover:bg-fill transition-colors duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Skip preview
              </button>
            </div>

            {/* Preview Frame */}
            <div
              className="relative w-full max-w-5xl mx-auto"
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={() => setIsPaused(false)}
              onFocus={() => setIsPaused(true)}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) {
                  setIsPaused(false);
                }
              }}
            >
              {/* Tab Panel */}
              <div
                role="tabpanel"
                id={`preview-panel-${currentRole.id}`}
                aria-labelledby={`preview-tab-${currentRole.id}`}
                aria-live="off"
                tabIndex={0}
                className="relative rounded-card border border-hairline bg-card p-2 sm:p-3 shadow-card overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <div className={styles.viewport}>
                  <div
                    className={styles.slidesTrack}
                    style={{ transform: `translateX(-${activeRoleIndex * 100}%)` }}
                  >
                    {PREVIEW_ROLES.map((role, idx) => (
                      <div
                        key={role.id}
                        className={`${styles.slideItem} ${
                          idx === activeRoleIndex ? styles.slideItemActive : ''
                        }`}
                        aria-hidden={idx !== activeRoleIndex}
                      >
                        <Image
                          src={role.image}
                          alt={role.alt}
                          width={2880}
                          height={1800}
                          sizes="(max-width: 768px) 100vw, (max-width: 1280px) 90vw, 1152px"
                          priority={role.id === 'founder'}
                          loading={role.id === 'founder' ? 'eager' : 'lazy'}
                          className={styles.slideImage}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Sample data line */}
              <p className="font-mono text-sm text-text-secondary text-center mt-3 uppercase tracking-wider select-none">
                Screens show sample data.
              </p>

              {/* Role Caption */}
              <p className="text-base text-text-secondary text-center max-w-2xl mx-auto mt-2 leading-normal font-normal">
                {currentRole.caption}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
