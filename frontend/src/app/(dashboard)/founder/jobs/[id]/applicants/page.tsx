import React, { Suspense } from 'react';
import { Spinner } from '@/components/ui';
import { ApplicantsClient } from './ApplicantsClient';

export default function FounderJobApplicantsPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full flex items-center justify-center py-20">
          <Spinner size="large" variant="white" />
        </div>
      }
    >
      <ApplicantsClient />
    </Suspense>
  );
}
