'use client';

import { useId, useState, type ReactNode } from 'react';
import { ChevronDownIcon, ChevronUpIcon } from './icons';

interface CollapsibleSectionProps {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}

export function CollapsibleSection({
  title,
  defaultOpen = false,
  children,
}: CollapsibleSectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const contentId = useId();

  return (
    <section className="rounded-card border border-row-line bg-card shadow-sm">
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        aria-controls={contentId}
        className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between gap-3 text-left font-sans text-base font-semibold text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-card"
      >
        <span>{title}</span>
        {isOpen ? <ChevronUpIcon size={20} /> : <ChevronDownIcon size={20} />}
      </button>

      {isOpen && (
        <div id={contentId} className="px-4 pb-4 pt-3 border-t border-row-line">
          {children}
        </div>
      )}
    </section>
  );
}
