import React from 'react';
import Link from 'next/link';
import { Button } from './Button';
import { FormMessage } from './FormMessage';
import { Spinner } from './Spinner';

export interface ProfileCompletionCardProps {
  percent: number;
  missing: string[];
  profileHref: string;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  actionLabel?: string;
}

export function ProfileCompletionCard({
  percent,
  profileHref,
  loading = false,
  error = '',
  onRetry,
  actionLabel,
}: ProfileCompletionCardProps) {
  const clampedPercent = Math.min(100, Math.max(0, Math.round(percent)));
  const buttonText =
    actionLabel || (clampedPercent < 100 ? 'Complete profile' : 'Edit profile');

  return (
    <section
      aria-labelledby="profile-completion-heading"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-card border border-white/20 bg-ink/80 p-5 text-white"
    >
      <div className="space-y-2 flex-1 min-w-0">
        <div className="flex items-baseline gap-2">
          <h2 id="profile-completion-heading" className="font-sans text-lg font-semibold text-white">
            Profile completion
          </h2>
          <span className="font-mono text-sm font-bold text-carnet-yellow tabular-nums">
            {loading || error ? '0%' : `${clampedPercent}%`}
          </span>
        </div>

        {loading ? (
          <div className="flex items-center gap-3 py-1 text-sm text-white/80">
            <Spinner size="sm" variant="white" />
            <span>Loading profile completion...</span>
          </div>
        ) : error ? (
          <FormMessage variant="error" onRetry={onRetry}>
            {error}
          </FormMessage>
        ) : (
          <div
            role="progressbar"
            aria-label="Profile completion"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={clampedPercent}
            className="h-2 w-full max-w-sm overflow-hidden rounded-pill bg-white/20"
          >
            <div
              className="h-full rounded-pill bg-carnet-yellow transition-[width] duration-300 ease-carnet"
              style={{ width: `${clampedPercent}%` }}
            />
          </div>
        )}

        <p className="text-sm text-white/80">
          More profile details help us find more accurate matches.
        </p>
      </div>

      {!loading && !error && (
        <Link href={profileHref} className="shrink-0">
          <Button variant="primary" onDark size="sm">
            {buttonText}
          </Button>
        </Link>
      )}
    </section>
  );
}
