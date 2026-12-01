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
      <footer className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-6 z-10">
        <div className="glass-nav px-6 py-4 md:py-2.5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          {/* Left: Logo and Copyright */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4 shrink-0">
            <Logo size={32} showWordmark={true} href="/" />
            <span className="hidden sm:inline text-text-muted select-none">•</span>
            <p className="font-mono text-sm text-text-secondary uppercase tracking-wider whitespace-nowrap">
              &copy; 2026 The Founder&apos;s Carnet
            </p>
          </div>

          {/* Right: Privacy, Terms, Contact */}
          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center gap-x-2 sm:gap-x-4 gap-y-2 text-sm font-sans text-text-secondary"
          >
            {compactLinks.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                className="inline-flex items-center min-h-[44px] px-3 py-2 rounded-pill hover:text-ink hover:bg-fill/60 active:bg-fill active:text-accent transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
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
    <footer className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-8 z-10">
      <div className="glass-nav px-6 py-4 lg:py-3 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 lg:gap-6">
        {/* Left: Logo with wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <Logo size={32} showWordmark={true} href="/" />
        </div>

        {/* Center / Row: Sentence-case Hanken Grotesk footer links */}
        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center justify-start gap-x-1 sm:gap-x-3 gap-y-2 text-sm font-sans text-text-secondary"
        >
          {footerLinks.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              className="inline-flex items-center min-h-[44px] px-3 py-2 rounded-pill hover:text-ink hover:bg-fill/60 active:bg-fill active:text-accent transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        {/* Right: Copyright */}
        <p className="font-mono text-sm text-text-secondary uppercase tracking-wider whitespace-nowrap">
          &copy; 2026 The Founder&apos;s Carnet
        </p>
      </div>
    </footer>
  );
}
