import React from 'react';
import Link from 'next/link';
import { Card } from './Card';
import { ProgressBar } from './ProgressBar';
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
  missing,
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
    <Card
      variant="white"
      padding="default"
      className="border border-hairline shadow-card"
    >
      <section aria-labelledby="profile-completion-heading" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2
              id="profile-completion-heading"
              className="font-sans text-lg font-semibold text-ink"
            >
              Profile completeness: {loading || error ? '0' : clampedPercent}%
            </h2>
            <p className="text-sm text-text-secondary">
              Completeness of your profile fields, not a match or funding score.
            </p>
          </div>

          {!loading && !error && (
            <Link href={profileHref} className="shrink-0">
              <Button variant={clampedPercent < 100 ? 'primary' : 'secondary'} size="sm">
                {buttonText}
              </Button>
            </Link>
          )}
        </div>

        {loading ? (
          <div className="flex items-center gap-3 py-2 text-sm text-text-secondary">
            <Spinner size="sm" />
            <span>Loading profile completeness...</span>
          </div>
        ) : error ? (
          <FormMessage variant="error" onRetry={onRetry}>
            {error}
          </FormMessage>
        ) : (
          <div className="space-y-2">
            <ProgressBar
              value={clampedPercent}
              label={`Profile completeness: ${clampedPercent}%`}
              showValueText={false}
              variant={clampedPercent === 100 ? 'success' : 'accent'}
              size="large"
            />
            {clampedPercent < 100 && (
              <p className="text-sm text-text-secondary">
                Add more details for more accurate matches
                {missing.length > 0 ? `. Missing: ${missing.join(', ')}.` : '.'}
              </p>
            )}
          </div>
        )}
      </section>
    </Card>
  );
}
