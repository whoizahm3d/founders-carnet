'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge, Button, Card, FormMessage, Spinner } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { authStorage } from '@/lib/auth';
import { formatDimensionLabel } from '@/lib/readiness';
import type { ActionItemRead, ActionItemStatus } from '@/types/founder';

export interface ActionPlanCardProps {
  /** When provided, filters items to this session and renders the session "Action plan" card. */
  sessionId?: number | null;
  /** Card title override. Defaults to "Action plan" for session mode or "My action plan" for combined mode. */
  title?: string;
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString();
}

export function ActionPlanCard({ sessionId, title }: ActionPlanCardProps) {
  const isSessionMode = sessionId != null;
  const heading = title ?? (isSessionMode ? 'Action plan' : 'My action plan');

  const [items, setItems] = useState<ActionItemRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [syncing, setSyncing] = useState(false);

  const loadItems = useCallback(async () => {
    const token = authStorage.getToken();
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError('');
      const data = await api.get<ActionItemRead[]>('/founders/me/action-items', { token });
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.detail || 'Could not load action plan.'
          : 'Could not load action plan.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadItems());
  }, [loadItems]);

  const visibleItems = useMemo(() => {
    if (!isSessionMode) return items;
    return items.filter((item) => item.session_id === sessionId);
  }, [items, isSessionMode, sessionId]);

  const doneCount = useMemo(
    () => visibleItems.filter((item) => item.status === 'done').length,
    [visibleItems]
  );

  const groupedBySession = useMemo(() => {
    const groups: {
      key: string;
      sessionId: number | null;
      label: string;
      items: ActionItemRead[];
    }[] = [];
    const byKey = new Map<string, (typeof groups)[number]>();

    for (const item of visibleItems) {
      const key = item.session_id != null ? `session-${item.session_id}` : 'general';
      let group = byKey.get(key);
      if (!group) {
        const label = item.session_persona
          ? `${item.session_persona} (${formatShortDate(item.created_at) || 'Session'})`
          : item.session_id != null
            ? `Session #${item.session_id}`
            : 'General action items';
        group = { key, sessionId: item.session_id, label, items: [] };
        byKey.set(key, group);
        groups.push(group);
      }
      group.items.push(item);
    }
    return groups;
  }, [visibleItems]);

  const handleToggle = async (item: ActionItemRead) => {
    const token = authStorage.getToken();
    if (!token) return;
    const nextStatus: ActionItemStatus = item.status === 'done' ? 'todo' : 'done';
    setUpdatingId(item.id);
    setError('');
    try {
      const updated = await api.patch<ActionItemRead>(
        `/founders/me/action-items/${item.id}`,
        { status: nextStatus },
        { token }
      );
      setItems((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.detail || 'Could not update action item.'
          : 'Could not update action item.'
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSyncFromSession = async () => {
    if (!sessionId) return;
    const token = authStorage.getToken();
    if (!token) return;
    setSyncing(true);
    setError('');
    try {
      const synced = await api.post<ActionItemRead[]>(
        `/founders/me/sessions/${sessionId}/action-items`,
        {},
        { token }
      );
      if (Array.isArray(synced) && synced.length > 0) {
        setItems((prev) => {
          const map = new Map(prev.map((row) => [row.id, row]));
          for (const row of synced) {
            map.set(row.id, row);
          }
          return Array.from(map.values());
        });
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.detail || 'Could not generate action items from session.'
          : 'Could not generate action items from session.'
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleDownloadText = () => {
    if (visibleItems.length === 0) return;
    const lines: string[] = [
      heading,
      `Progress: ${doneCount} of ${visibleItems.length} done`,
      'Completion is self-reported.',
      '',
    ];
    for (const group of groupedBySession) {
      if (!isSessionMode) {
        lines.push(group.label);
      }
      for (const item of group.items) {
        const mark = item.status === 'done' ? '[x]' : '[ ]';
        const created = formatShortDate(item.created_at);
        const completed = item.completed_at ? `, completed ${formatShortDate(item.completed_at)}` : '';
        lines.push(`${mark} ${item.text} (created ${created}${completed})`);
      }
      lines.push('');
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = isSessionMode ? `action-plan-session-${sessionId}.txt` : 'my-action-plan.txt';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <Card variant="white" padding="default" className="space-y-4" data-testid="action-plan-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-sans text-lg font-bold text-ink">{heading}</h2>
          <p className="text-sm text-text-secondary">
            {visibleItems.length > 0
              ? `${doneCount} of ${visibleItems.length} done`
              : 'No action items yet.'}{' '}
            · Completion is self-reported.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isSessionMode && visibleItems.length === 0 && !loading && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-[44px]"
              disabled={syncing}
              onClick={() => void handleSyncFromSession()}
            >
              {syncing ? 'Adding...' : 'Save session actions'}
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="min-h-[44px]"
            disabled={visibleItems.length === 0}
            onClick={handleDownloadText}
          >
            Download as text
          </Button>
        </div>
      </div>

      {error && <FormMessage variant="error">{error}</FormMessage>}

      {loading ? (
        <div className="py-4 flex items-center gap-2 text-sm text-text-secondary">
          <Spinner size="sm" />
          <span>Loading action plan...</span>
        </div>
      ) : visibleItems.length === 0 ? (
        <p className="text-base text-text-secondary leading-relaxed">
          {isSessionMode
            ? 'No action items saved for this session yet.'
            : 'Complete a pitch or advisor session to build your action plan.'}
        </p>
      ) : (
        <div className="space-y-4">
          {groupedBySession.map((group) => (
            <div key={group.key} className="space-y-2">
              {!isSessionMode && (
                <h3 className="font-mono text-xs uppercase tracking-wider text-text-muted font-semibold">
                  {group.label}
                </h3>
              )}
              <ul className="divide-y divide-row-line">
                {group.items.map((item) => {
                  const isDone = item.status === 'done';
                  const createdLabel = formatShortDate(item.created_at);
                  const completedLabel = formatShortDate(item.completed_at);
                  return (
                    <li key={item.id} className="py-2.5">
                      <label className="flex items-start gap-3 cursor-pointer min-h-[44px]">
                        <input
                          type="checkbox"
                          checked={isDone}
                          disabled={updatingId === item.id}
                          onChange={() => void handleToggle(item)}
                          className="mt-1 h-4 w-4 accent-accent cursor-pointer shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <span
                            className={`text-base block leading-snug ${
                              isDone ? 'line-through text-text-muted' : 'text-ink'
                            }`}
                          >
                            {item.text}
                          </span>
                          <div className="flex flex-wrap items-center gap-2 mt-1">
                            {item.dimension && (
                              <Badge variant="outlined">
                                {formatDimensionLabel(item.dimension)}
                              </Badge>
                            )}
                            <span className="text-xs text-text-secondary">
                              Created {createdLabel}
                              {isDone && completedLabel ? ` · Completed ${completedLabel}` : ''}
                            </span>
                          </div>
                        </div>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
