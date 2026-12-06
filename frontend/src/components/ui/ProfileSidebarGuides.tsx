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
    'Explain how your product reaches customers and earns revenue in plain terms.',
    'List the core technical or operational skills your team already has or needs next.',
    'Include a working product or portfolio URL when submitting for verification review.',
  ],
  talent: [
    'Use a specific headline that names your primary role and domain focus.',
    'List concrete technical, product, or operational skills you have used in real work.',
    'Include your preferred work mode, employment type, and realistic PKR salary range.',
    'Keep experience and education dates accurate for better matching.',
    'Add a portfolio, GitHub, or LinkedIn URL so teams can review your work.',
  ],
  mentor: [
    'List specific sectors and advisory skills where you have hands-on experience.',
    'Describe the startup stages where your guidance is most practical.',
    'Set availability to open when you are ready for founder introductions.',
    'Explain clearly what founders can expect from a mentoring conversation with you.',
    'Add your SECP or portfolio link so human verification can complete quickly.',
  ],
  investor: [
    'State your sector focus, preferred stages, and realistic PKR ticket range clearly.',
    'Summarize what kind of startups and founders fit your thesis.',
    'List the operating or domain expertise you bring beyond capital.',
    'Keep your location and availability accurate so founders know when to reach out.',
    'Complete accreditation verification to appear in verified founder matches.',
  ],
};

const REVIEWER_CHECKS: Record<Exclude<UserRole, 'admin'>, string[]> = {
  founder: [
    'Startup name and description match your public product or website link.',
    'Sector, stage, and hub location are consistent across your profile.',
    'Business model and traction summary avoid contradictory or placeholder text.',
  ],
  talent: [
    'Headline, skills, and experience entries align with your stated background.',
    'External portfolio, GitHub, or LinkedIn links resolve and belong to you.',
    'Availability and work preferences are filled before sending requests.',
  ],
  mentor: [
    'Portfolio or LinkedIn link confirms your advisory or operating background.',
    'SECP entity details (if provided) match official registration records.',
    'Sector focus and summary clearly describe your mentorship scope.',
  ],
  investor: [
    'SECP or entity registration details match your stated organization.',
    'Portfolio or firm website link is reachable and matches your thesis.',
    'Preferred stages and PKR ticket range are realistic and consistent.',
  ],
};

export function ProfileSidebarGuides({ role, completion }: ProfileSidebarGuidesProps) {
  const tips = ROLE_TIPS[role];
  const reviewerChecks = REVIEWER_CHECKS[role];

  return (
    <div className="flex flex-col gap-6">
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

      <div className="bg-card border border-row-line rounded-card p-6 shadow-card space-y-4">
        <h3 className="font-sans text-lg font-bold text-ink">Before you submit for review</h3>
        <ul className="space-y-2 text-sm text-text-secondary">
          {completion.reviewChecklist.map((item) => (
            <li key={item.label} className="flex items-center justify-between gap-3">
              <span className={item.filled ? 'text-ink font-medium' : 'text-text-secondary'}>
                {item.label}
              </span>
              <span
                className={
                  item.filled
                    ? 'font-mono text-xs font-semibold text-status-success shrink-0'
                    : 'font-mono text-xs text-text-muted shrink-0'
                }
              >
                {item.filled ? 'Ready' : 'Missing'}
              </span>
            </li>
          ))}
        </ul>
        <div className="pt-3 border-t border-row-line space-y-2">
          <h4 className="font-sans text-sm font-semibold text-ink">What reviewers check</h4>
          <ul className="space-y-1.5 text-sm text-text-secondary list-disc pl-5 leading-relaxed">
            {reviewerChecks.map((check) => (
              <li key={check}>{check}</li>
            ))}
          </ul>
        </div>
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

      <div className="bg-card border border-row-line rounded-card p-6 shadow-card space-y-3">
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
