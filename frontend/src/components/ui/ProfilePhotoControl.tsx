'use client';

import React, { useRef, useState } from 'react';
import { Button, FormMessage } from '@/components/ui';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError } from '@/lib/api';
import { deleteProfilePhotoApi, uploadProfilePhotoApi } from '@/lib/auth';

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

interface ProfilePhotoControlProps {
  compact?: boolean;
}

export function ProfilePhotoControl({ compact = false }: ProfilePhotoControlProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState('');

  if (!user) return null;

  const initials = (user.fullName || user.email || 'FC')
    .split(' ')
    .filter(Boolean)
    .map((n: string) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError('');
    if (!ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
      setError('Only JPG, PNG, and WebP images are supported.');
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setError('Profile photo exceeds the 2 MB upload limit.');
      return;
    }

    try {
      setUploading(true);
      await uploadProfilePhotoApi(file);
      showToast('Profile photo updated.', 'success');
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setError(err.detail || 'Could not upload profile photo.');
      } else {
        setError('Could not upload profile photo. Please try again.');
      }
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = async () => {
    setError('');
    try {
      setRemoving(true);
      await deleteProfilePhotoApi();
      showToast('Profile photo removed.', 'info');
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setError(err.detail || 'Could not remove profile photo.');
      } else {
        setError('Could not remove profile photo. Please try again.');
      }
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className={compact ? 'space-y-2' : 'space-y-3'} data-testid="profile-photo-control">
      <div className="flex flex-wrap items-center gap-4">
        <UserAvatar
          hasPhoto={user.hasPhoto}
          initials={initials}
          alt={`${user.fullName || 'User'} profile photo`}
          size="lg"
        />

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              disabled={uploading || removing}
              className="sr-only"
              aria-label="Choose profile photo"
              data-testid="profile-photo-input"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-[44px]"
              disabled={uploading || removing}
              loading={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploading ? 'Uploading...' : user.hasPhoto ? 'Change photo' : 'Upload photo'}
            </Button>

            {user.hasPhoto && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-[44px]"
                disabled={uploading || removing}
                loading={removing}
                onClick={handleRemove}
              >
                {removing ? 'Removing...' : 'Remove photo'}
              </Button>
            )}
          </div>
          <p className="text-sm text-text-muted">
            JPG, PNG, or WebP up to 2 MB.
          </p>
        </div>
      </div>

      {error && <FormMessage variant="error">{error}</FormMessage>}
    </div>
  );
}
