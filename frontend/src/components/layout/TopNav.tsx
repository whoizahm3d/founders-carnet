'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Logo } from '@/components/ui/Logo';
import { MenuIcon, LogOutIcon } from '@/components/ui/icons';
import { MenuOverlay } from '@/components/layout/MenuOverlay';
import { ROLE_NAVIGATION } from '@/lib/navigation';
import type { UserRole, User } from '@/types/auth';

interface TopNavProps {
  user: User | null;
  onLogout: () => void;
}

export function TopNav({ user, onLogout }: TopNavProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [karachiTime, setKarachiTime] = useState<string>('');

  // Karachi time formatter
  useEffect(() => {
    const updateTime = () => {
      try {
        const now = new Date();
        const formatted = new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Karachi',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
          day: 'numeric',
          month: 'short',
        }).format(now);
        setKarachiTime(formatted);
      } catch {
        setKarachiTime('Karachi PKT');
      }
    };

    updateTime();
    const timer = setInterval(updateTime, 60000);
    return () => clearInterval(timer);
  }, []);

  const role: UserRole = user?.role || 'founder';
  const roleConfig = ROLE_NAVIGATION[role] || ROLE_NAVIGATION.founder;
  const navItems = roleConfig.items;
  const roleLabel = role === 'founder'
    ? 'Startup founder'
    : role === 'talent'
      ? 'Job seeker'
      : role.charAt(0).toUpperCase() + role.slice(1);

  const displayName = user?.fullName || user?.email || 'User';
  const initials = (user?.fullName || user?.email || 'FC')
    .split(' ')
    .filter(Boolean)
    .map((n: string) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <>
      <header className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-2">
        <nav
          aria-label="Primary Navigation"
          className="glass-nav px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4"
        >
          {/* Left: Brand Logo & Role Chip */}
          <div className="flex items-center gap-3">
            <Logo href={navItems[0]?.href || '/'} size={32} />
            {user && (
              <span className="hidden sm:inline-flex font-mono text-xs uppercase tracking-[0.05em] px-2.5 py-0.5 rounded-pill bg-fill text-text-secondary border border-hairline-subtle font-medium">
                {roleLabel}
              </span>
            )}
          </div>

          {/* Center: Desktop Nav Pills */}
          <div className="hidden xl:flex items-center gap-1">
            {navItems.map((item) => {
              const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`whitespace-nowrap font-mono text-sm uppercase tracking-[0.05em] px-3 py-1.5 rounded-pill transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    isActive
                      ? 'bg-ink text-canvas font-semibold shadow-sm'
                      : 'text-text-secondary hover:text-ink hover:bg-fill active:bg-trough'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>

          {/* Right: Karachi Time & User Avatar */}
          <div className="flex items-center gap-2 sm:gap-3">
            {karachiTime && (
              <div
                title="Karachi Local Time"
                className="hidden xl:flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.05em] text-text-secondary px-3 py-1 rounded-pill glass-chip whitespace-nowrap"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                <span>{karachiTime}</span>
              </div>
            )}

            {user ? (
              <div className="flex items-center gap-2">
                <Link
                  href={`/${role}/settings`}
                  aria-label="Account settings"
                  title={`Account settings · ${displayName}`}
                  className="min-w-[44px] min-h-[44px] px-1.5 rounded-full inline-flex items-center justify-center hover:bg-fill transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span className="w-8 h-8 rounded-full bg-fill border border-hairline flex items-center justify-center font-mono text-xs font-semibold text-ink">
                    {initials}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={onLogout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="hidden sm:inline-flex flex-col min-w-[44px] min-h-[44px] px-1 py-1 items-center justify-center gap-0.5 rounded-control hover:bg-fill text-text-secondary hover:text-ink transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <LogOutIcon size={16} />
                  <span className="font-mono text-xs leading-none whitespace-nowrap">Sign out</span>
                </button>
              </div>
            ) : null}

            {/* Mobile Menu Trigger */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open mobile navigation"
              className="xl:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center glass-chip hover:bg-fill text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <MenuIcon size={20} />
            </button>
          </div>
        </nav>
      </header>

      {/* Mobile Drawer Overlay */}
      <MenuOverlay
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        items={navItems}
        user={user}
        onLogout={onLogout}
      />
    </>
  );
}
