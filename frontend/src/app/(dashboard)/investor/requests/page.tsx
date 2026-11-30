'use client';

/**
 * Investor Requests Feed (/investor/requests)
 * Displays incoming and outgoing match requests for the logged-in investor.
 * Data: GET /api/v1/matching/me (same endpoint as mentor/requests, talent/matches).
 * Actions: POST /matching/{id}/request, /accept, /decline.
 * FR-6, FR-23, NFR-6.
 */

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { PageHeader } from '@/components/layout/PageHeader';
import { Spinner, DossierStrip } from '@/components/ui';
import { MatchRequestFeed } from '@/components/ui/MatchRequestFeed';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import type { MatchRead } from '@/types/founder';
import styles from './InvestorRequests.module.css';

function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 429) return 'Too many requests. Please wait a moment before trying again.';
    if (err.status === 502) return 'Matching service is currently unavailable. Please try again later.';
    if (err.status === 503) return 'Matching service is temporarily offline. Please try again later.';
    if (err.status === 409) return err.detail || 'A request for this match is already open or processed.';
    if (err.status === 422) return err.detail || 'Invalid request. Please check your profile and try again.';
    return err.detail || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

export default function InvestorRequestsPage() {
  const { isLoading: authLoading } = useAuth();

  const [matches, setMatches] = useState<MatchRead[] | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [actionError, setActionError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);

  const isLoading = authLoading || (!loaded && !fetchError);

  useEffect(() => {
    if (authLoading) return;

    let cancelled = false;
    const token = authStorage.getToken();

    async function load() {
      try {
        const list = await api.get<MatchRead[]>('/matching/me', { token });
        if (!cancelled) setMatches(list || []);
      } catch (err) {
        if (!cancelled) setFetchError(formatApiError(err, 'Failed to load requests.'));
      } finally {
        if (!cancelled) setLoaded(true);
      }
    }

    load().catch((err) => {
      if (!cancelled) {
        setFetchError(err instanceof Error ? err.message : 'Failed to load requests.');
        setLoaded(true);
      }
    });

    return () => { cancelled = true; };
  }, [authLoading]);

  const handleRequest = async (matchId: number) => {
    setActionError('');
    setSuccessMessage('');
    setActionLoadingId(matchId);
    try {
      const token = authStorage.getToken();
      const updated = await api.post<MatchRead>(`/matching/${matchId}/request`, {}, { token });
      setMatches((prev) => prev ? prev.map((m) => (m.id === matchId ? updated : m)) : null);
      setSuccessMessage('Match request sent successfully.');
    } catch (err) {
      setActionError(formatApiError(err, 'Failed to send request.'));
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleAccept = async (matchId: number) => {
    setActionError('');
    setSuccessMessage('');
    setActionLoadingId(matchId);
    try {
      const token = authStorage.getToken();
      const updated = await api.post<MatchRead>(`/matching/${matchId}/accept`, {}, { token });
      setMatches((prev) => prev ? prev.map((m) => (m.id === matchId ? updated : m)) : null);
      setSuccessMessage('Match accepted. Contact details are now shared.');
    } catch (err) {
      setActionError(formatApiError(err, 'Failed to accept match.'));
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDecline = async (matchId: number) => {
    setActionError('');
    setSuccessMessage('');
    setActionLoadingId(matchId);
    try {
      const token = authStorage.getToken();
      const updated = await api.post<MatchRead>(`/matching/${matchId}/decline`, {}, { token });
      setMatches((prev) => prev ? prev.map((m) => (m.id === matchId ? updated : m)) : null);
      setSuccessMessage('Match declined.');
    } catch (err) {
      setActionError(formatApiError(err, 'Failed to decline match.'));
    } finally {
      setActionLoadingId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="w-full flex items-center justify-center py-20">
        <Spinner size="large" />
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <DossierStrip label="Investor Workspace" />
      <PageHeader
        title="Requests"
        subtitle="Track active connection requests, intros, and mutual contact reveals."
      />

      <MatchRequestFeed
        variant="investor"
        matches={matches}
        fetchError={fetchError}
        actionError={actionError}
        successMessage={successMessage}
        actionLoadingId={actionLoadingId}
        onRequest={handleRequest}
        onAccept={handleAccept}
        onDecline={handleDecline}
      />
    </div>
  );
}
