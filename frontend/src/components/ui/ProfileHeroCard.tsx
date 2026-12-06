'use client';

import React from 'react';
import { UserAvatar } from '@/components/ui/UserAvatar';

interface ProfileHeroCardProps {
  roleLabel: string;
  fullName: string;
  hasPhoto?: boolean;
  initials: string;
  subtitle?: string;
  description?: string;
  location?: string;
  tags?: string[];
  statusLabel?: string;
  statusVariant?: 'approved' | 'rejected' | 'pending' | 'neutral';
}

export function ProfileHeroCard({
  roleLabel,
  fullName,
  hasPhoto,
  initials,
  subtitle,
  description,
  location,
  tags = [],
  statusLabel,
  statusVariant = 'neutral',
}: ProfileHeroCardProps) {
  const statusPillClass =
    statusVariant === 'approved'
      ? 'bg-[var(--surface-message-success)] text-[var(--color-message-text)] border-status-success/40'
      : statusVariant === 'rejected'
        ? 'bg-[var(--surface-message-error)] text-[var(--color-message-text)] border-status-error/40'
        : 'bg-white/10 text-carnet-yellow border-white/20';

  return (
    <section
      aria-label="Profile summary"
      className="w-full rounded-card bg-ink text-white border border-ink-border p-6 sm:p-8 shadow-elevated relative overflow-hidden"
    >
      <div className="flex flex-col sm:flex-row sm:items-start gap-5 relative z-10">
        <UserAvatar
          hasPhoto={hasPhoto}
          initials={initials}
          alt={`${fullName} profile photo`}
          size="lg"
          inverted
        />

        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs uppercase tracking-[0.08em] text-carnet-yellow font-semibold">
              {roleLabel}
            </span>
            {statusLabel && (
              <span
                className={`inline-flex items-center px-3 py-1 rounded-pill border font-mono text-xs uppercase tracking-[0.05em] font-semibold ${statusPillClass}`}
              >
                {statusLabel}
              </span>
            )}
          </div>

          <h2 className="font-sans text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {fullName}
          </h2>

          {subtitle && (
            <p className="font-sans text-base font-medium text-white/90">
              {subtitle}
            </p>
          )}

          {description && (
            <p className="font-sans text-base text-white/80 leading-relaxed max-w-3xl">
              {description}
            </p>
          )}

          {location && (
            <p className="font-mono text-xs text-white/70 pt-1">
              {location}, Pakistan
            </p>
          )}

          {tags.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-2">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="px-3 py-1 rounded-sm bg-white/10 border border-white/15 text-white font-mono text-xs uppercase tracking-[0.04em]"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
