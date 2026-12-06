'use client';

import React from 'react';
import { Card } from '@/components/ui/Card';
import type { UserRole } from '@/types/auth';

interface PlatformGuideCardProps {
  role: Exclude<UserRole, 'admin'>;
}

const ROLE_TIPS: Record<Exclude<UserRole, 'admin'>, string[]> = {
  founder: [
    'Keep your startup stage, sector, and monthly traction metrics up to date for better matches.',
    'Review the 7 readiness dimensions and work on your lowest score before investor outreach.',
    'Use pitch practice to test your answers before sending introduction requests.',
  ],
  talent: [
    'List concrete technical skills and preferred work mode so startups can find your fit.',
    'Upload your PDF resume in Resume optimizer for line-level suggestions tailored to a role.',
    'Check your profile completeness so matching uses your full experience and education.',
  ],
  mentor: [
    'Set your availability to open when you are ready to receive new founder requests.',
    'Add specific advisory skills and preferred startup stages to improve match relevance.',
    'Complete SECP or portfolio verification to unlock verified visibility.',
  ],
  investor: [
    'Specify your sector thesis, preferred stages, and PKR ticket range for accurate matches.',
    'Complete accreditation verification so founders can see your verified investor status.',
    'Review match similarity factors before sending an introduction request.',
  ],
};

export function PlatformGuideCard({ role }: PlatformGuideCardProps) {
  const tips = ROLE_TIPS[role];

  return (
    <Card variant="white" padding="featured" className="space-y-4">
      <div className="border-b border-row-line pb-3">
        <h2 className="text-xl font-bold tracking-tight text-ink">
          How Carnet <span className="font-serif italic font-normal text-accent">works</span>
        </h2>
        <p className="text-base text-text-secondary mt-1">
          A quick guide to matching, requests, and contact privacy.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-base text-text-secondary leading-relaxed">
        <div className="space-y-2">
          <h3 className="text-base font-semibold text-ink">Matching and privacy</h3>
          <ul className="space-y-1.5 list-disc pl-5">
            <li>
              <strong className="text-ink">What matches mean:</strong> percentages reflect profile similarity across sector, stage, city, and skills, not a prediction of funding or hiring.
            </li>
            <li>
              <strong className="text-ink">How requests work:</strong> either side can send an introduction request; the other side can accept or decline.
            </li>
            <li>
              <strong className="text-ink">When contact details appear:</strong> email details are revealed only after both sides accept.
            </li>
          </ul>
        </div>

        <div className="space-y-2">
          <h3 className="text-base font-semibold text-ink">Tips for your role</h3>
          <ul className="space-y-1.5 list-disc pl-5">
            {tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </div>
      </div>
    </Card>
  );
}
