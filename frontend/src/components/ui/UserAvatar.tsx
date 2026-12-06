'use client';

import React, { useEffect, useState } from 'react';
import { API_BASE_URL } from '@/lib/api';
import { authStorage } from '@/lib/auth';

interface UserAvatarProps {
  hasPhoto?: boolean;
  initials: string;
  alt?: string;
  size?: 'sm' | 'md' | 'lg';
  inverted?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-xs',
  lg: 'w-16 h-16 text-lg',
};

export function UserAvatar({
  hasPhoto,
  initials,
  alt = 'Profile photo',
  size = 'sm',
  inverted = false,
  className = '',
}: UserAvatarProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const handlePhotoUpdate = () => setVersion((v) => v + 1);
    window.addEventListener('carnet:photo-updated', handlePhotoUpdate);
    return () => window.removeEventListener('carnet:photo-updated', handlePhotoUpdate);
  }, []);

  useEffect(() => {
    if (!hasPhoto) {
      void Promise.resolve().then(() => setObjectUrl(null));
      return;
    }

    const token = authStorage.getToken();
    if (!token) {
      void Promise.resolve().then(() => setObjectUrl(null));
      return;
    }

    let cancelled = false;
    let activeUrl: string | null = null;

    async function loadPhoto() {
      try {
        const res = await fetch(`${API_BASE_URL}/users/me/photo`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: 'no-store',
        });
        if (!res.ok) {
          if (!cancelled) setObjectUrl(null);
          return;
        }
        const blob = await res.blob();
        if (cancelled) return;
        activeUrl = URL.createObjectURL(blob);
        setObjectUrl(activeUrl);
      } catch {
        if (!cancelled) setObjectUrl(null);
      }
    }

    void loadPhoto();

    return () => {
      cancelled = true;
      if (activeUrl) {
        URL.revokeObjectURL(activeUrl);
      }
    };
  }, [hasPhoto, version]);

  const sizeClass = SIZE_CLASSES[size];
  const fallbackSurface = inverted
    ? 'bg-ink-raised border-ink-border text-accent'
    : 'bg-fill border-hairline text-ink';

  if (objectUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={objectUrl}
        alt={alt}
        className={`${sizeClass} rounded-full object-cover border border-hairline shrink-0 ${className}`}
      />
    );
  }

  return (
    <span
      className={`${sizeClass} rounded-full border flex items-center justify-center font-mono font-semibold shrink-0 ${fallbackSurface} ${className}`}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
