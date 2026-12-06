'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Logo } from '@/components/ui/Logo';
import { Button } from '@/components/ui/Button';
import { MenuIcon, CloseIcon, ArrowRightIcon, LogOutIcon } from '@/components/ui/icons';

export interface PublicNavProps {
  basePath?: string;
}

export function PublicNav({ basePath }: PublicNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    void Promise.resolve().then(() => setMounted(true));
  }, []);

  const hasSession = mounted && Boolean(user);
  const dashboardHref = user ? `/${user.role}/dashboard` : '/login';

  const handleSignOut = async () => {
    await logout();
    router.push('/');
  };
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const closeMobileMenu = useCallback(() => {
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        menuTriggerRef.current?.focus();
      });
    }
  }, []);

  // Trap focus, lock body scroll, and close on Escape when mobile menu is open
  useEffect(() => {
    if (!mobileMenuOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMobileMenu();
        return;
      }

      if (e.key === 'Tab' && overlayRef.current) {
        const focusable = Array.from(
          overlayRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileMenuOpen, closeMobileMenu]);

  const isLanding = pathname === '/';
  const prefix = basePath !== undefined ? basePath : (isLanding ? '' : '/');

  const navLinks = [
    { label: 'What it is', href: `${prefix}#what-it-is` },
    { label: 'How it works', href: `${prefix}#how-it-works` },
    { label: 'Roles', href: `${prefix}#roles` },
    { label: 'Principles', href: `${prefix}#principles` },
    { label: 'FAQ', href: `${prefix}#faq` },
    { label: 'Contact', href: `${prefix}#contact` },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 w-full px-4 sm:px-6 md:px-16 pt-4 pb-2">
        <div className="w-full max-w-auth-card lg:max-w-6xl mx-auto">
          <nav
            aria-label="Main navigation"
            className="glass-nav px-4 sm:px-6 py-2 flex items-center justify-between"
          >
            {/* Left: Logo with wordmark (whitespace-nowrap) */}
            <div className="flex items-center gap-3 shrink-0 whitespace-nowrap">
              <Logo size={36} showWordmark={true} href="/" />
            </div>

            {/* Center: Navigation Links (Hanken Grotesk sentence case, desktop only) */}
            <div className="hidden lg:flex items-center gap-4">
              {navLinks.map((link) => (
                <Link
                  key={link.label}
                  href={link.href}
                  className="text-sm font-sans font-medium text-text-secondary hover:text-ink active:text-accent px-2.5 py-2 rounded-pill hover:bg-fill active:bg-trough transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {link.label}
                </Link>
              ))}
            </div>

            {/* Right: CTAs */}
            <div className="flex items-center gap-2 sm:gap-4 shrink-0">
              {hasSession ? (
                <>
                  <Link href={dashboardHref} className="hidden lg:inline-flex shrink-0 whitespace-nowrap">
                    <Button variant="primary" size="sm" className="whitespace-nowrap">
                      Dashboard
                    </Button>
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    title="Sign out"
                    aria-label="Sign out"
                    className="hidden lg:inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-pill text-sm font-sans font-medium text-ink hover:text-accent hover:bg-fill active:bg-trough transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <LogOutIcon size={16} />
                    <span>Sign out</span>
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    className="hidden lg:inline-flex items-center min-h-[44px] px-4 py-2 rounded-pill text-sm font-sans font-medium text-ink hover:text-accent hover:bg-fill active:bg-trough transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    Sign in
                  </Link>
                  <Link href="/register" className="hidden lg:inline-flex shrink-0 whitespace-nowrap">
                    <Button
                      variant="primary"
                      size="sm"
                      hasBadge
                      badgeIcon={isLanding ? <ArrowRightIcon size={16} direction="up-right" /> : undefined}
                      className="whitespace-nowrap"
                    >
                      Create account
                    </Button>
                  </Link>
                </>
              )}
              <button
                ref={menuTriggerRef}
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-expanded={mobileMenuOpen}
                aria-controls="public-mobile-menu"
                className="lg:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center glass-chip text-ink hover:bg-fill active:bg-trough transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                aria-label="Open menu"
              >
                <MenuIcon size={20} />
              </button>
            </div>
          </nav>
        </div>
      </header>

      {/* Mobile Menu Overlay */}
      {mobileMenuOpen && (
        <div
          id="public-mobile-menu"
          ref={overlayRef}
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          className="fixed inset-0 z-50 bg-ink text-white p-6 sm:p-8 flex flex-col justify-between overflow-y-auto"
        >
          <div className="flex items-center justify-between">
            <Logo size={40} inverted showWordmark={true} href="/" />
            <button
              ref={closeButtonRef}
              type="button"
              onClick={closeMobileMenu}
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-white/80 hover:text-white active:text-carnet-yellow rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              aria-label="Close menu"
            >
              <CloseIcon size={20} />
            </button>
          </div>

          <nav aria-label="Mobile navigation" className="flex flex-col gap-3 my-auto py-8">
            {navLinks.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                onClick={closeMobileMenu}
                className="min-h-[44px] inline-flex items-center text-2xl font-sans font-semibold text-white/90 hover:text-white active:text-carnet-yellow rounded-control px-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex flex-col gap-3 pt-6 border-t border-ink-border">
            {hasSession ? (
              <>
                <Link
                  href={dashboardHref}
                  onClick={closeMobileMenu}
                  className="w-full"
                >
                  <Button variant="primary" className="w-full justify-center">
                    Dashboard
                  </Button>
                </Link>
                <Button
                  type="button"
                  variant="secondary"
                  title="Sign out"
                  className="w-full justify-center"
                  onClick={() => {
                    closeMobileMenu();
                    void handleSignOut();
                  }}
                >
                  Sign out
                </Button>
              </>
            ) : (
              <>
                <Link
                  href="/register"
                  onClick={closeMobileMenu}
                  className="w-full"
                >
                  <Button
                    variant="primary"
                    className="w-full justify-center"
                    hasBadge
                    badgeIcon={isLanding ? <ArrowRightIcon size={16} direction="up-right" /> : undefined}
                  >
                    Create account
                  </Button>
                </Link>
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full"
                >
                  <Button variant="secondary" className="w-full justify-center">
                    Sign in
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
