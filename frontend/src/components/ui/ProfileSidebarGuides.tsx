'use client';

import React from 'react';
import type { ProfileCompletionResult } from '@/lib/profileCompletion';
import type { UserRole } from '@/types/auth';

interface ProfileSidebarGuidesProps {
  role: Exclude<UserRole, 'admin'>;
  completion: ProfileCompletionResult;
}

const ROLE_TIPS: Record<Exclude<UserRole, 'admin'>, string[]> = {
  founder: [
    'Use a concrete one-line description naming your customer and the problem solved.',
    'Add accurate customer counts and monthly revenue in PKR instead of broad estimates.',
    'Include a working product or portfolio URL when submitting for verification review.',
  ],
  talent: [
    'Use a specific headline and list concrete technical or domain skills.',
    'Include your preferred work mode, employment type, and realistic PKR salary range.',
    'Keep experience and education dates accurate for better matching.',
  ],
  mentor: [
    'List specific sectors and advisory skills where you have hands-on experience.',
    'Set availability to open when you are ready for founder introductions.',
    'Add your SECP or portfolio link so human verification can complete quickly.',
  ],
  investor: [
    'State your sector focus, preferred stages, and realistic PKR ticket range clearly.',
    'Summarize what kind of startups and founders fit your thesis.',
    'Complete accreditation verification to appear in verified founder matches.',
  ],
};

export function ProfileSidebarGuides({ role, completion }: ProfileSidebarGuidesProps) {
  const tips = ROLE_TIPS[role];

  return (
    <div className="flex flex-col gap-6 flex-1">
      <div className="bg-card border border-row-line rounded-card p-6 shadow-card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-sans text-lg font-bold text-ink">Profile completeness</h3>
          <span className="font-mono text-sm font-bold text-accent-deep">
            {completion.percent}%
          </span>
        </div>
        <div
          className="w-full h-2 rounded-pill bg-fill overflow-hidden"
          role="progressbar"
          aria-valuenow={completion.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Profile completeness"
        >
          <div
            className="h-full bg-accent rounded-pill transition-all duration-300"
            style={{ width: `${completion.percent}%` }}
          />
        </div>
        {completion.missing.length === 0 ? (
          <p className="text-base text-text-secondary">
            All required profile fields are filled.
          </p>
        ) : (
          <div className="space-y-1.5">
            <p className="text-sm text-text-secondary">Missing fields:</p>
            <ul className="space-y-1 list-disc pl-5 text-sm text-text-secondary">
              {completion.missing.map((field) => (
                <li key={field}>{field}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="bg-card border border-row-line rounded-card p-6 shadow-card space-y-3">
        <h3 className="font-sans text-lg font-bold text-ink">What others see</h3>
        <ul className="space-y-2 text-base text-text-secondary leading-relaxed list-disc pl-5">
          <li>
            <strong className="text-ink">Before mutual acceptance:</strong> your role, sector, stage, city, and summary are used for matching without revealing your email.
          </li>
          <li>
            <strong className="text-ink">After both sides accept:</strong> your contact email is revealed so you can coordinate directly.
          </li>
        </ul>
      </div>

      <div className="bg-card border border-row-line rounded-card p-6 shadow-card space-y-3 flex-1">
        <h3 className="font-sans text-lg font-bold text-ink">Tips for a strong profile</h3>
        <ul className="space-y-2 text-base text-text-secondary leading-relaxed list-disc pl-5">
          {tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
