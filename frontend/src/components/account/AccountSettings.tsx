'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge, Button, FormMessage, Input, PasswordStrength, Spinner } from '@/components/ui';
import { ProfilePhotoControl } from '@/components/ui/ProfilePhotoControl';
import { EyeIcon, EyeOffIcon } from '@/components/ui/icons';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError } from '@/lib/api';
import { getRoleDisplayLabel } from '@/lib/roles';
import { validatePersonName } from '@/lib/validation';
import {
  changePasswordApi,
  getAuthMethod,
  requestAccountDeletionApi,
  resendVerificationApi,
  updateProfileNameApi,
} from '@/lib/auth';
import styles from './AccountSettings.module.css';

export function AccountSettings() {
  const router = useRouter();
  const { user, isLoading, resetOnboardingTour } = useAuth();
  const { showToast } = useToast();
  const [tourResetting, setTourResetting] = useState(false);
  const [tourResetError, setTourResetError] = useState('');

  const [draftName, setDraftName] = useState<string | null>(null);
  const [fullNameError, setFullNameError] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');

  const [resendSending, setResendSending] = useState(false);
  const [resendError, setResendError] = useState('');
  const [resendSuccess, setResendSuccess] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');

  const [confirmDeletionOpen, setConfirmDeletionOpen] = useState(false);
  const [deletionSubmitting, setDeletionSubmitting] = useState(false);
  const [deletionError, setDeletionError] = useState('');

  const fullName = draftName ?? user?.fullName ?? '';

  if (isLoading || !user) {
    return (
      <div className="w-full flex items-center justify-center py-20">
        <Spinner size="large" />
      </div>
    );
  }

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');
    setProfileSuccess('');

    const trimmed = fullName.trim();
    const nameError = validatePersonName(trimmed);
    if (nameError) {
      setFullNameError(nameError);
      setProfileError(nameError);
      return;
    }
    setFullNameError('');

    try {
      setProfileSaving(true);
      await updateProfileNameApi(trimmed);
      setDraftName(null);
      showToast('Profile details updated.', 'success');
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
          setProfileError('Too many requests. Please wait a moment and try again.');
        } else if (err.status === 422) {
          setProfileError(err.detail || 'Please enter a valid full name.');
        } else {
          setProfileError(err.detail || 'Could not update profile details.');
        }
      } else {
        setProfileError('Could not reach the server. Please try again.');
      }
    } finally {
      setProfileSaving(false);
    }
  };

  const handleResendVerification = async () => {
    setResendError('');
    setResendSuccess('');
    try {
      setResendSending(true);
      const msg = await resendVerificationApi();
      showToast(msg || 'Verification email sent. Check your inbox.', 'info');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 429) {
        setResendError('Too many requests. Please wait a moment and try again.');
      } else if (err instanceof ApiError) {
        setResendError(err.detail || 'Could not send verification email.');
      } else {
        setResendError('Could not send verification email.');
      }
    } finally {
      setResendSending(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    if (!currentPassword) {
      setPasswordError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      setPasswordError('New password must be between 8 and 128 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    try {
      setPasswordSaving(true);
      await changePasswordApi(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Your password has been updated.', 'success');
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 400) {
          setPasswordError(err.detail || 'Current password is incorrect.');
        } else if (err.status === 429) {
          setPasswordError('Too many requests. Please wait a moment and try again.');
        } else if (err.status === 422) {
          setPasswordError(err.detail || 'Please check your password requirements.');
        } else {
          setPasswordError(err.detail || 'Could not update your password.');
        }
      } else {
        setPasswordError('Could not reach the server. Please try again.');
      }
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleRequestDeletion = async () => {
    setDeletionError('');
    try {
      setDeletionSubmitting(true);
      await requestAccountDeletionApi();
      router.push('/login');
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setDeletionError(err.detail || 'Could not submit account deletion request.');
      } else {
        setDeletionError('Could not reach the server. Please try again.');
      }
      setDeletionSubmitting(false);
    }
  };

  const roleLabel = getRoleDisplayLabel(user.role);

  return (
    <div className={styles.container}>
      <PageHeader
        title="Account settings"
        subtitle="Update your display name, check email verification, and manage your password."
      />

      <div className={styles.grid}>
        {/* Profile Section */}
        <section aria-label="Profile settings" className={styles.card}>
          <div>
            <h2 className={styles.cardTitle}>Profile</h2>
            <p className={styles.cardSubtitle}>
              Your display name, account email, role, and verification status.
            </p>
          </div>

          {profileError && (
            <FormMessage variant="error">{profileError}</FormMessage>
          )}

          {profileSuccess && (
            <FormMessage variant="success">{profileSuccess}</FormMessage>
          )}

          <ProfilePhotoControl />

          <form onSubmit={handleProfileSubmit} noValidate className="space-y-4">
            <Input
              id="settings-full-name"
              label="Full name"
              type="text"
              maxLength={100}
              value={fullName}
              onChange={(e) => {
                setDraftName(e.target.value);
                if (fullNameError) setFullNameError('');
              }}
              error={fullNameError || undefined}
              disabled={profileSaving}
              placeholder="Enter your full name"
            />

            <div className={styles.fieldGroup}>
              <label htmlFor="settings-email" className={styles.label}>
                Email address
              </label>
              <input
                id="settings-email"
                type="email"
                value={user.email}
                readOnly
                disabled
                className={styles.input}
              />
            </div>

            <div className={styles.fieldGroup}>
              <label htmlFor="settings-role" className={styles.label}>
                Role
              </label>
              <input
                id="settings-role"
                type="text"
                value={roleLabel}
                readOnly
                disabled
                className={styles.input}
              />
            </div>

            <div className={styles.readOnlyRow}>
              <div className="flex items-center gap-2">
                <span className={styles.label}>Email verification</span>
                <Badge variant={user.emailVerified ? 'success' : 'warning'}>
                  {user.emailVerified ? 'Verified' : 'Unverified'}
                </Badge>
              </div>

              {!user.emailVerified && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="min-h-[44px]"
                  loading={resendSending}
                  disabled={resendSending}
                  onClick={handleResendVerification}
                >
                  {resendSending ? 'Sending...' : 'Resend'}
                </Button>
              )}
            </div>

            {resendError && (
              <FormMessage variant="error">{resendError}</FormMessage>
            )}

            {resendSuccess && (
              <FormMessage variant="success">{resendSuccess}</FormMessage>
            )}

            <div className={styles.actionsRow}>
              <Button
                type="submit"
                variant="primary"
                loading={profileSaving}
                disabled={profileSaving}
              >
                {profileSaving ? 'Saving...' : 'Save profile'}
              </Button>
            </div>
          </form>
        </section>

        {/* Change Password Section */}
        <section aria-label="Change password" className={styles.card}>
          <div>
            <h2 className={styles.cardTitle}>Change password</h2>
            <p className={styles.cardSubtitle}>
              Updating your password signs out other active sessions while keeping this one signed in.
            </p>
          </div>

          {passwordError && (
            <FormMessage variant="error">{passwordError}</FormMessage>
          )}

          {passwordSuccess && (
            <FormMessage variant="success">{passwordSuccess}</FormMessage>
          )}

          <form onSubmit={handlePasswordSubmit} noValidate className="space-y-4">
            <div className={styles.fieldGroup}>
              <label htmlFor="settings-current-password" className={styles.label}>
                Current password
              </label>
              <div className={styles.inputWrap}>
                <input
                  id="settings-current-password"
                  type={showCurrent ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  disabled={passwordSaving}
                  autoComplete="current-password"
                  placeholder="Enter current password"
                  className={`${styles.input} ${styles.inputWithToggle}`}
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((prev) => !prev)}
                  aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                  className={styles.toggleButton}
                >
                  {showCurrent ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
                </button>
              </div>
            </div>

            <div className={styles.fieldGroup}>
              <label htmlFor="settings-new-password" className={styles.label}>
                New password
              </label>
              <div className={styles.inputWrap}>
                <input
                  id="settings-new-password"
                  type={showNew ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={passwordSaving}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  className={`${styles.input} ${styles.inputWithToggle}`}
                />
                <button
                  type="button"
                  onClick={() => setShowNew((prev) => !prev)}
                  aria-label={showNew ? 'Hide new password' : 'Show new password'}
                  className={styles.toggleButton}
                >
                  {showNew ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
                </button>
              </div>
              <PasswordStrength password={newPassword} />
            </div>

            <div className={styles.fieldGroup}>
              <label htmlFor="settings-confirm-password" className={styles.label}>
                Confirm new password
              </label>
              <div className={styles.inputWrap}>
                <input
                  id="settings-confirm-password"
                  type={showConfirm ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={passwordSaving}
                  autoComplete="new-password"
                  placeholder="Re-enter new password"
                  className={`${styles.input} ${styles.inputWithToggle}`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((prev) => !prev)}
                  aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                  className={styles.toggleButton}
                >
                  {showConfirm ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
                </button>
              </div>
            </div>

            <div className={styles.actionsRow}>
              <Button
                type="submit"
                variant="primary"
                loading={passwordSaving}
                disabled={passwordSaving}
              >
                {passwordSaving ? 'Updating...' : 'Update password'}
              </Button>
            </div>
          </form>

          <div className="pt-4 border-t border-row-line space-y-2">
            <h3 className="text-sm font-semibold text-ink">Password tips</h3>
            <ul className="space-y-1.5 text-sm text-text-secondary list-disc pl-5">
              <li>Use at least 8 characters with a mix of letters, numbers, and symbols.</li>
              <li>Avoid reusing passwords you use on other websites or accounts.</li>
              <li>Changing your password signs out your other active sessions.</li>
            </ul>
          </div>
        </section>
      </div>

      {/* Sign-in method and Privacy & data */}
      <div className={styles.grid}>
        <section aria-label="Sign-in method" className={`${styles.card} h-full justify-between`}>
          <div>
            <h2 className={styles.cardTitle}>Sign-in method</h2>
            <p className={styles.cardSubtitle}>
              How you currently authenticate to this account.
            </p>
          </div>
          <div className={styles.readOnlyRow}>
            <span className={styles.label}>Current session</span>
            <span className={styles.readOnlyValue}>
              {getAuthMethod() === 'oauth'
                ? 'Connected provider (Google, GitHub, or LinkedIn)'
                : 'Email and password'}
            </span>
          </div>
          <p className="text-sm text-text-muted">
            Signed in as {user.email}.
          </p>
        </section>

        <section aria-label="Privacy and data" className={`${styles.card} h-full justify-between`}>
          <div>
            <h2 className={styles.cardTitle}>Privacy and data</h2>
            <p className={styles.cardSubtitle}>
              How your profile details and contact information are shared.
            </p>
          </div>
          <p className="text-base text-text-secondary leading-relaxed">
            Contact details stay hidden until both sides accept an introduction request.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-row-line">
            <Link
              href="/privacy"
              className="text-sm font-semibold text-accent-deep hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
            >
              Privacy policy
            </Link>
            <Link
              href="/terms"
              className="text-sm font-semibold text-accent-deep hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
            >
              Terms of service
            </Link>
          </div>
          <div className="pt-3 border-t border-row-line flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-ink">Guided tour</p>
                <p className="text-xs text-text-secondary">
                  Walk through the main screens of your workspace on the dashboard.
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                className="min-h-[44px]"
                loading={tourResetting}
                disabled={tourResetting}
                onClick={async () => {
                  setTourResetError('');
                  setTourResetting(true);
                  try {
                    await resetOnboardingTour();
                    router.push(`/${user.role}/dashboard`);
                  } catch (err: unknown) {
                    setTourResetError(
                      err instanceof ApiError
                        ? err.detail || 'Could not reset guided tour.'
                        : 'Could not reset guided tour.'
                    );
                  } finally {
                    setTourResetting(false);
                  }
                }}
              >
                Replay tour
              </Button>
            </div>
            {tourResetError && (
              <FormMessage variant="error">{tourResetError}</FormMessage>
            )}
          </div>
        </section>
      </div>

      {/* Account Deletion Section (public roles) */}
      {user.role !== 'admin' && (
        <section aria-label="Request account deletion" className={styles.dangerCard}>
          <div>
            <h2 className={styles.cardTitle}>Request account deletion</h2>
            <p className={styles.cardSubtitle}>
              Submitting a deletion request disables your account immediately. You have a 14 day window to restore it by signing in; afterwards your account and data are permanently deleted.
            </p>
          </div>

          {deletionError && (
            <FormMessage variant="error">{deletionError}</FormMessage>
          )}

          {!confirmDeletionOpen ? (
            <div className={styles.actionsRow}>
              <Button
                type="button"
                variant="secondary"
                className="min-h-[44px]"
                onClick={() => setConfirmDeletionOpen(true)}
              >
                Request account deletion
              </Button>
            </div>
          ) : (
            <div className={styles.dangerBox}>
              <p className="text-sm text-ink font-medium">
                Confirm that you want to disable this account. You have 14 days to restore it by signing in, and your data will be permanently deleted afterwards. You will be signed out immediately.
              </p>
              <div className={styles.actionsRow}>
                <Button
                  type="button"
                  variant="primary"
                  className="min-h-[44px]"
                  loading={deletionSubmitting}
                  disabled={deletionSubmitting}
                  onClick={handleRequestDeletion}
                >
                  {deletionSubmitting ? 'Submitting...' : 'Confirm deletion request'}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  className="min-h-[44px]"
                  disabled={deletionSubmitting}
                  onClick={() => setConfirmDeletionOpen(false)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
