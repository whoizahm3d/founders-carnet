import type { ReactNode } from 'react';

// The dashboard auth wrapper intentionally renders a client-side session check
// before its children, so this route cannot participate in Next's server-side
// instant-navigation validation. This does not affect normal navigation.
export const instant = false;

export default function PitchPracticeLayout({ children }: { children: ReactNode }) {
  return children;
}
