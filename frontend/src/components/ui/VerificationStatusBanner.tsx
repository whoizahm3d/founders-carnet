'use client';

import React, { useEffect, useState } from 'react';
import { Button, Card, Dialog, FormMessage, Input, Spinner, Textarea } from '@/components/ui';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/context/ToastContext';
import { api, ApiError, formatValidationMessage } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import type {
  ProfileVerificationRead,
  VerificationAppealWrite,
  VerificationStatusRead,
} from '@/types/verification';

export function VerificationStatusBanner() {
  const { showToast } = useToast();
  const [statusData, setStatusData] = useState<VerificationStatusRead | null>(null);
  const [appealOpen, setAppealOpen] = useState(false);
  const [appealReason, setAppealReason] = useState('');
  const [appealEvidence, setAppealEvidence] = useState('');
  const [appealSubmitting, setAppealSubmitting] = useState(false);
  const [appealError, setAppealError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const token = authStorage.getToken();
    if (!token) return;

    async function loadStatus() {
      try {
        const res = await api.get<VerificationStatusRead>('/users/me/verification-status', {
          token,
        });
        if (!cancelled) setStatusData(res);
      } catch {
        // Non-blocking: empty-state banner stays hidden if status cannot be fetched
      }
    }

    void loadStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!statusData || !statusData.status) {
    return null;
  }

  const { status, reason, can_appeal } = statusData;

  if (status === 'verified' || status === 'auto_verified') {
    return null;
  }

  const isPending = status === 'pending_review' || status === 'appeal_pending';
  const isRejected = status === 'rejected' || status === 'auto_rejected';

  if (!isPending && !isRejected) {
    return null;
  }

  const handleAppealSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAppealError('');

    const trimmedReason = appealReason.trim();
    const trimmedEvidence = appealEvidence.trim();

    if (trimmedReason.length < 10) {
      setAppealError('Appeal reason must be at least 10 characters.');
      return;
    }
    if (trimmedEvidence.length < 10) {
      setAppealError('Additional evidence must be at least 10 characters.');
      return;
    }

    try {
      setAppealSubmitting(true);
      const token = authStorage.getToken();
      const payload: VerificationAppealWrite = {
        reason: trimmedReason,
        added_evidence: trimmedEvidence,
      };
      const updated = await api.post<ProfileVerificationRead>(
        '/verification/me/appeals',
        payload,
        { token }
      );
      setStatusData({
        status: updated.status,
        reason: updated.reason,
        can_appeal: false,
      });
      setAppealOpen(false);
      setAppealReason('');
      setAppealEvidence('');
      showToast('Appeal submitted for human review.', 'success');
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 422) {
          setAppealError(
            err.detail ? formatValidationMessage(err.detail, '') : 'Validation error.'
          );
        } else {
          setAppealError(err.detail || 'Could not submit appeal.');
        }
      } else {
        setAppealError(err instanceof Error ? err.message : 'Could not submit appeal.');
      }
    } finally {
      setAppealSubmitting(false);
    }
  };

  return (
    <>
      <Card
        variant="white"
        padding="default"
        className="space-y-3"
        data-testid="verification-status-banner"
      >
        {isPending && (
          <FormMessage variant="info">
            Your profile is under review. Matches and requests unlock once it is approved.
          </FormMessage>
        )}

        {isRejected && (
          <div className="space-y-3">
            <FormMessage variant="error">
              {reason || 'Your profile verification was rejected.'}
            </FormMessage>

            <div className="flex flex-wrap items-center justify-between gap-3">
              {can_appeal ? (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  className="min-h-[44px]"
                  onClick={() => {
                    setAppealError('');
                    setAppealOpen(true);
                  }}
                >
                  Appeal decision
                </Button>
              ) : (
                <span className="text-sm font-medium text-text-secondary">
                  Appeal already used
                </span>
              )}
            </div>
          </div>
        )}
      </Card>

      <Dialog
        open={appealOpen}
        onOpenChange={(open) => {
          if (!open && !appealSubmitting) {
            setAppealOpen(false);
            setAppealError('');
          }
        }}
        title="Appeal verification decision"
        description="Submit updated context or evidence for a human reviewer. Only one appeal is allowed."
      >
        <form onSubmit={handleAppealSubmit} className="space-y-4 pt-2" noValidate>
          {appealError && <FormMessage variant="error">{appealError}</FormMessage>}

          <div className="space-y-1">
            <label htmlFor="banner-appeal-reason" className="block text-sm font-semibold text-ink">
              Reason for appeal <span className="text-status-error">*</span>
            </label>
            <Input
              id="banner-appeal-reason"
              value={appealReason}
              onChange={(e) => setAppealReason(e.target.value)}
              placeholder="Explain what was updated or clarified (min 10 characters)"
              disabled={appealSubmitting}
              required
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="banner-appeal-evidence" className="block text-sm font-semibold text-ink">
              Additional evidence <span className="text-status-error">*</span>
            </label>
            <Textarea
              id="banner-appeal-evidence"
              rows={3}
              value={appealEvidence}
              onChange={(e) => setAppealEvidence(e.target.value)}
              placeholder="Provide updated registration details or public portfolio links (min 10 characters)"
              disabled={appealSubmitting}
              required
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-row-line">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-[44px]"
              disabled={appealSubmitting}
              onClick={() => {
                setAppealOpen(false);
                setAppealError('');
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              className="min-h-[44px]"
              disabled={appealSubmitting}
            >
              {appealSubmitting ? <Spinner size="sm" variant="white" /> : 'Submit appeal'}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

export interface VerificationStatusBadgeProps {
  /** Optional fallback label when verification status has not been submitted yet. */
  fallbackLabel?: string;
}

export function VerificationStatusBadge({ fallbackLabel }: VerificationStatusBadgeProps) {
  const [status, setStatus] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const token = authStorage.getToken();
    if (!token) {
      void Promise.resolve().then(() => setLoaded(true));
      return;
    }

    async function loadStatus() {
      try {
        const res = await api.get<VerificationStatusRead>('/users/me/verification-status', {
          token,
        });
        if (!cancelled) {
          setStatus(res.status ?? null);
          setLoaded(true);
        }
      } catch {
        if (!cancelled) setLoaded(true);
      }
    }

    void loadStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!loaded) {
    return fallbackLabel ? <Badge variant="default">{fallbackLabel}</Badge> : null;
  }

  if (status === 'verified' || status === 'auto_verified' || status === 'approved') {
    return <Badge variant="success">Approved</Badge>;
  }

  if (status === 'rejected' || status === 'auto_rejected') {
    return <Badge variant="error">Rejected</Badge>;
  }

  if (status === 'pending_review' || status === 'appeal_pending' || status === 'pending') {
    return <Badge variant="warning">Pending review</Badge>;
  }

  if (fallbackLabel) {
    return <Badge variant="default">{fallbackLabel}</Badge>;
  }

  return null;
}
