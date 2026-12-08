'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Logo } from '@/components/ui/Logo';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { MenuIcon, LogOutIcon } from '@/components/ui/icons';
import { MenuOverlay } from '@/components/layout/MenuOverlay';
import { ROLE_NAVIGATION, getNavTourKey } from '@/lib/navigation';
import { getRoleDisplayLabel } from '@/lib/roles';
import type { UserRole, User } from '@/types/auth';

interface TopNavProps {
  user: User | null;
  onLogout: () => void;
  mobileMenuOpen?: boolean;
  onMobileMenuOpenChange?: (open: boolean) => void;
}

export function TopNav({
  user,
  onLogout,
  mobileMenuOpen: controlledMobileMenuOpen,
  onMobileMenuOpenChange,
}: TopNavProps) {
  const pathname = usePathname();
  const [internalMobileMenuOpen, setInternalMobileMenuOpen] = useState(false);
  const mobileMenuOpen = controlledMobileMenuOpen ?? internalMobileMenuOpen;
  const setMobileMenuOpen = onMobileMenuOpenChange ?? setInternalMobileMenuOpen;

  const role: UserRole = user?.role || 'founder';
  const roleConfig = ROLE_NAVIGATION[role] || ROLE_NAVIGATION.founder;
  const navItems = roleConfig.items;
  const roleLabel = getRoleDisplayLabel(role);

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
          className="glass-nav px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 overflow-hidden"
        >
          {/* Left: Brand Logo */}
          <div className="flex items-center gap-3 shrink-0">
            <Logo href={navItems[0]?.href || '/'} size={32} />
          </div>

          {/* Center: Desktop Nav Pills (hidden below xl so Sign out never spills) */}
          <div className="hidden xl:flex items-center gap-1 min-w-0">
            {navItems.map((item) => {
              const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  data-tour={getNavTourKey(item.href)}
                  className={`whitespace-nowrap font-mono text-xs uppercase tracking-[0.05em] px-3 py-1.5 rounded-pill transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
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

          {/* Right: User Avatar & Sign out */}
          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <div className="flex items-center gap-1.5 shrink-0">
                <Link
                  href={`/${role}/settings`}
                  aria-label={`Account settings (${roleLabel})`}
                  title={`Account settings · ${displayName} (${roleLabel})`}
                  className="min-w-[44px] min-h-[44px] px-1.5 rounded-full inline-flex items-center justify-center hover:bg-fill transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent shrink-0"
                >
                  <UserAvatar
                    hasPhoto={user.hasPhoto}
                    initials={initials}
                    alt={`${displayName} profile photo`}
                    size="sm"
                  />
                </Link>
                <button
                  type="button"
                  onClick={onLogout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="hidden sm:inline-flex flex-col min-w-[44px] min-h-[44px] px-2.5 py-1 items-center justify-center gap-0.5 rounded-control hover:bg-fill text-text-secondary hover:text-ink transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent shrink-0"
                >
                  <LogOutIcon size={16} />
                  <span className="font-mono text-xs leading-none whitespace-nowrap">Sign out</span>
                </button>
              </div>
            ) : null}

            {/* Mobile Menu Trigger (shown below xl / 1280px) */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open mobile navigation"
              className="xl:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center glass-chip hover:bg-fill text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent shrink-0"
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
