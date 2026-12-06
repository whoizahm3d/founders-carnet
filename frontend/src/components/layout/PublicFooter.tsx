'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Logo } from '@/components/ui/Logo';

export interface PublicFooterProps {
  basePath?: string;
  variant?: 'default' | 'compact';
}

export function PublicFooter({ basePath, variant = 'default' }: PublicFooterProps) {
  const pathname = usePathname();
  const isLanding = pathname === '/';
  const prefix = basePath !== undefined ? basePath : (isLanding ? '' : '/');

  if (variant === 'compact') {
    const compactLinks = [
      { label: 'Privacy', href: '/privacy' },
      { label: 'Terms', href: '/terms' },
      { label: 'Contact', href: `${prefix}#contact` },
    ];

    return (
      <footer className="w-full max-w-[720px] mx-auto px-4 sm:px-6 pt-4 pb-6 z-10">
        <div className="glass-footer px-5 py-3 md:py-2 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
            <Logo size={28} showWordmark={true} href="/" />
            <p className="font-mono text-xs text-ink">
              &copy; 2026
            </p>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm font-sans text-ink"
          >
            {compactLinks.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                className="inline-flex items-center min-h-[44px] px-3 py-2 rounded-pill text-ink hover:text-accent hover:bg-fill/70 active:bg-fill transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    );
  }

  const footerLinks = [
    { label: 'What it is', href: `${prefix}#what-it-is` },
    { label: 'How it works', href: `${prefix}#how-it-works` },
    { label: 'Roles', href: `${prefix}#roles` },
    { label: 'Contact', href: `${prefix}#contact` },
    { label: 'Privacy', href: '/privacy' },
    { label: 'Terms', href: '/terms' },
  ];

  return (
    <footer className="w-full max-w-[720px] mx-auto px-4 sm:px-6 pt-6 pb-8 z-10">
      <div className="glass-footer px-6 py-4 flex flex-col items-center justify-between gap-3 text-center">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
          <Logo size={28} showWordmark={true} href="/" />
          <p className="font-mono text-xs text-ink">
            &copy; 2026 The Founder&apos;s Carnet
          </p>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm font-sans text-ink"
        >
          {footerLinks.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              className="inline-flex items-center min-h-[44px] px-3 py-2 rounded-pill text-ink hover:text-accent hover:bg-fill/70 active:bg-fill transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
