'use client';

import { useAuth } from '@/context/AuthContext';
import { ToastProvider } from '@/context/ToastContext';
import { TopNav } from '@/components/layout/TopNav';
import { PublicFooter } from '@/components/layout/PublicFooter';
import { Button, Dialog, Tour } from '@/components/ui';
import { useInactivityTimeout } from '@/hooks/useInactivityTimeout';
import { ROLE_TOURS } from '@/lib/tours';
import { useRouter, usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading, logout, recordOnboardingEvent } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const seenSentForUserRef = useRef<number | null>(null);

  const isVerified = Boolean(user && (user.role === 'admin' || user.emailVerified));

  const handleInactivityTimeout = useCallback(async () => {
    try {
      window.sessionStorage.setItem('carnet_inactivity_notice', '1');
    } catch {
      // storage unavailable, the URL parameter still carries the notice
    }
    await logout();
    router.replace('/login?inactivity=1');
  }, [logout, router]);

  const { warningOpen, secondsLeft, staySignedIn, signOutNow } =
    useInactivityTimeout({
      enabled: Boolean(!isLoading && user && isVerified),
      onTimeout: handleInactivityTimeout,
    });

  // 1. If unauthenticated, redirect to /login
  // 2. If unverified, hard-gate to /verify-email and render no dashboard content
  // 3. Role-based route guard: prevent user from visiting another role's routes
  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        router.replace('/login');
        return;
      }

      if (!isVerified) {
        router.replace('/verify-email');
        return;
      }

      const roles = ['founder', 'talent', 'mentor', 'investor', 'admin'] as const;
      const targetRole = roles.find((r) => pathname.startsWith(`/${r}`));
      if (targetRole && targetRole !== user.role) {
        router.replace(`/${user.role}/dashboard`);
      }
    }
  }, [user, isLoading, isVerified, pathname, router]);

  const isDashboardPage = Boolean(user && pathname === `/${user.role}/dashboard`);

  // Record first-visit "seen" event once after dashboard renders
  useEffect(() => {
    if (isLoading || !user || !isVerified || !isDashboardPage) return;
    if (user.onboardingSeenAt) return;
    if (seenSentForUserRef.current === user.id) return;
    seenSentForUserRef.current = user.id;
    recordOnboardingEvent('seen').catch(() => {
      // Non-blocking: ignore transient errors on seen ping
    });
  }, [isLoading, user, isVerified, isDashboardPage, recordOnboardingEvent]);

  // Auto-start guided tour once on the role dashboard when tourCompletedAt is null
  useEffect(() => {
    if (isLoading || !user || !isVerified || !isDashboardPage) return;
    if (user.tourCompletedAt) return;
    const timer = window.setTimeout(() => {
      setTourOpen(true);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [isLoading, user, isVerified, isDashboardPage]);

  const handleTourComplete = useCallback(() => {
    setTourOpen(false);
    recordOnboardingEvent('tour_completed').catch(() => {
      // Non-blocking
    });
  }, [recordOnboardingEvent]);

  const handleTourDismiss = useCallback(() => {
    setTourOpen(false);
    recordOnboardingEvent('tour_dismissed').catch(() => {
      // Non-blocking
    });
  }, [recordOnboardingEvent]);

  if (isLoading || !user || !isVerified) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="glass-card px-8 py-6 flex items-center gap-4">
          <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          <span className="font-mono text-xs uppercase tracking-[0.05em] text-text-secondary">
            Verifying session...
          </span>
        </div>
      </div>
    );
  }

  return (
    <ToastProvider>
      <div className="min-h-screen flex flex-col">
        {/* Floating Glass Top Navigation */}
        <TopNav
          user={user}
          onLogout={logout}
          mobileMenuOpen={mobileMenuOpen}
          onMobileMenuOpenChange={setMobileMenuOpen}
        />

        {/* Main Content Area */}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>

        {tourOpen && isDashboardPage && (
          <Tour
            open={tourOpen}
            steps={ROLE_TOURS[user.role] || []}
            onComplete={handleTourComplete}
            onDismiss={handleTourDismiss}
            onRequestMobileMenu={setMobileMenuOpen}
          />
        )}

        {/* Footer: compact PublicFooter variant */}
        <PublicFooter variant="compact" />

        {/* Inactivity Warning Dialog */}
        <Dialog
          open={warningOpen}
          onOpenChange={(open) => {
            if (!open) staySignedIn();
          }}
          title="You will be signed out soon"
        >
          <div className="space-y-5 pt-2">
            <p className="text-base text-text-secondary leading-relaxed">
              For your security, you will be signed out in {secondsLeft} seconds due to inactivity.
            </p>
            <div className="flex flex-col sm:flex-row sm:justify-end gap-3">
              <Button
                type="button"
                variant="secondary"
                className="min-h-[44px]"
                onClick={signOutNow}
              >
                Sign out now
              </Button>
              <Button
                type="button"
                variant="primary"
                className="min-h-[44px]"
                onClick={staySignedIn}
              >
                Stay signed in
              </Button>
            </div>
          </div>
        </Dialog>
      </div>
    </ToastProvider>
  );
}
