'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Button, FormMessage, Input, Spinner } from '@/components/ui';
import { AuthHeroPanel } from '@/components/auth/AuthHeroPanel';
import { ApiError, formatValidationMessage } from '@/lib/api';
import { forgotPasswordApi } from '@/lib/auth';
import { ArrowLeftIcon } from '@/components/ui/icons';
import styles from './ForgotPassword.module.css';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && user) {
      router.replace(`/${user.role}/dashboard`);
    }
  }, [user, isLoading, router]);

  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldError('');
    setError('');
    setStatusMessage('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
      setFieldError('Please enter a valid email address.');
      return;
    }

    try {
      setSubmitting(true);
      const message = await forgotPasswordApi(trimmedEmail);
      setStatusMessage(message);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 503) {
          setError('Password reset by email is not available right now. Please try again later.');
        } else if (err.status === 429) {
          setError('Too many requests. Please wait a moment and try again.');
        } else if (err.status === 422) {
          setError(
            err.fieldErrors
              ? Object.values(err.fieldErrors).join(' ')
              : formatValidationMessage(err.detail, '')
          );
        } else if (err.status === 0) {
          setError('Could not reach the server. Check your connection and try again.');
        } else {
          setError(err.detail || 'An unexpected error occurred. Please try again.');
        }
      } else {
        setError('Could not reach the server. Check your connection and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading || user) {
    return (
      <div className="w-full flex items-center justify-center py-20">
        <Spinner variant="white" size="large" />
      </div>
    );
  }

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 items-start">
      <section aria-label="Introduction" className="lg:col-span-7 animate-entrance-delayed">
        <AuthHeroPanel />
      </section>

      <section
        aria-label="Forgot password form"
        className="lg:col-span-5 w-full flex justify-center lg:justify-end animate-entrance"
      >
        <div className={styles.card}>
          <div className={styles.header}>
            <h2 className={styles.title}>
              Reset your <span className={styles.titleAccent}>password</span>
            </h2>
            <p className={styles.subtitle}>
              Enter the email you registered with and we will send a reset link if an account exists.
            </p>
            <p className={styles.nextNote}>
              What happens next: check your inbox and spam folder. The link works once and expires after a short time.
            </p>
          </div>

          {statusMessage && (
            <div className="mb-5">
              <FormMessage variant="success">{statusMessage}</FormMessage>
            </div>
          )}

          {error && (
            <div className="mb-5">
              <FormMessage variant="error">{error}</FormMessage>
            </div>
          )}

          <form onSubmit={handleSubmit} className={styles.form} noValidate>
            <Input
              id="forgot-email"
              label="Email address"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              autoComplete="email"
              required
              disabled={submitting}
              error={fieldError || undefined}
            />

            <Button
              type="submit"
              variant="primary"
              block
              hasBadge
              loading={submitting}
              disabled={submitting}
            >
              {submitting ? 'Sending reset link' : 'Send reset link'}
            </Button>
          </form>

          <div className={styles.footerLinks}>
            <Link href="/login" className={styles.backLink}>
              <ArrowLeftIcon size={14} />
              <span>Back to sign in</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
