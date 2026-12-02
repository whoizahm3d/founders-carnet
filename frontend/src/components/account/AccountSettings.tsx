'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge, Button, DossierStrip, Spinner } from '@/components/ui';
import { AlertCircleIcon, EyeIcon, EyeOffIcon } from '@/components/ui/icons';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api';
import {
  changePasswordApi,
  requestAccountDeletionApi,
  resendVerificationApi,
  updateProfileNameApi,
} from '@/lib/auth';
import styles from './AccountSettings.module.css';

function formatRoleLabel(role: string): string {
  if (!role) return 'User';
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export function AccountSettings() {
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [draftName, setDraftName] = useState<string | null>(null);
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
    if (!trimmed || trimmed.length > 255) {
      setProfileError('Please enter your full name (1 to 255 characters).');
      return;
    }

    try {
      setProfileSaving(true);
      await updateProfileNameApi(trimmed);
      setDraftName(null);
      setProfileSuccess('Profile details updated.');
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
      setResendSuccess(msg || 'Verification email sent. Check your inbox.');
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
      setPasswordSuccess('Your password has been updated.');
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

  const roleLabel = formatRoleLabel(user.role);

  return (
    <div className={styles.container}>
      <DossierStrip
        label={`${roleLabel} Workspace`}
        context={`${roleLabel.toUpperCase()} ACCOUNT SETTINGS`}
        noticeLabel="Account"
        noticeText="Manage your name, email verification, and password"
      />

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
            <div role="alert" className={styles.alertError}>
              <AlertCircleIcon size={18} className="shrink-0 mt-0.5" />
              <span>{profileError}</span>
            </div>
          )}

          {profileSuccess && (
            <div role="status" className={styles.alertSuccess}>
              {profileSuccess}
            </div>
          )}

          <form onSubmit={handleProfileSubmit} noValidate className="space-y-4">
            <div className={styles.fieldGroup}>
              <label htmlFor="settings-full-name" className={styles.label}>
                Full name
              </label>
              <input
                id="settings-full-name"
                type="text"
                maxLength={255}
                value={fullName}
                onChange={(e) => setDraftName(e.target.value)}
                disabled={profileSaving}
                placeholder="Enter your full name"
                className={styles.input}
              />
            </div>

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
              <div role="alert" className={styles.alertError}>
                <AlertCircleIcon size={18} className="shrink-0 mt-0.5" />
                <span>{resendError}</span>
              </div>
            )}

            {resendSuccess && (
              <div role="status" className={styles.alertSuccess}>
                {resendSuccess}
              </div>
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
            <div role="alert" className={styles.alertError}>
              <AlertCircleIcon size={18} className="shrink-0 mt-0.5" />
              <span>{passwordError}</span>
            </div>
          )}

          {passwordSuccess && (
            <div role="status" className={styles.alertSuccess}>
              {passwordSuccess}
            </div>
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
        </section>
      </div>

      {/* Account Deletion Section (public roles) */}
      {user.role !== 'admin' && (
        <section aria-label="Request account deletion" className={styles.dangerCard}>
          <div>
            <h2 className={styles.cardTitle}>Request account deletion</h2>
            <p className={styles.cardSubtitle}>
              Submitting a deletion request disables your account immediately and schedules data removal after 30 days.
            </p>
          </div>

          {deletionError && (
            <div role="alert" className={styles.alertError}>
              <AlertCircleIcon size={18} className="shrink-0 mt-0.5" />
              <span>{deletionError}</span>
            </div>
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
                Confirm that you want to disable this account and schedule it for deletion. You will be signed out immediately.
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
