'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { errorMessage, openResource } from '@/lib/learning-api';
import './learning-live.css';

/**
 * Shows the live, API-backed experience for signed-in users and keeps the
 * original illustrative screens for demo mode.
 */
export function DemoSwitch({ demo, live }: { demo: ReactNode; live: ReactNode }) {
  const { demoMode, loading } = useAuth();
  if (loading) return <LoadingState label="Loading your workspace…" />;
  return <>{demoMode ? demo : live}</>;
}

/**
 * Loads data on mount and whenever deps change, ignoring stale responses.
 * `reload()` refetches and resolves once the new data is in place.
 */
export function useLoader<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const { token, demoMode } = useAuth();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const loadRef = useRef(load);
  const waiters = useRef<(() => void)[]>([]);
  const enabled = Boolean(token) && !demoMode;

  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    loadRef
      .current()
      .then(
        (result) => {
          if (cancelled) return;
          setData(result);
          setError('');
        },
        (err: unknown) => {
          if (!cancelled) setError(errorMessage(err));
        },
      )
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
        waiters.current.splice(0).forEach((resolve) => resolve());
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, version, ...deps]);

  const reload = useCallback(
    () =>
      new Promise<void>((resolve) => {
        if (!enabled) {
          resolve();
          return;
        }
        waiters.current.push(resolve);
        setLoading(true);
        setVersion((value) => value + 1);
      }),
    [enabled],
  );

  return { data, setData, error, loading: enabled && loading, reload };
}

/** Current time that refreshes on an interval, for countdowns and "opens soon" checks. */
export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, intervalMs);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [intervalMs]);
  return now;
}

/** Reads a remembered value from sessionStorage once, on the client. */
export function useStoredValue(key: string) {
  const [value] = useState(() => (typeof window === 'undefined' ? null : window.sessionStorage.getItem(key)));
  return value;
}

/** Runs a mutation with shared busy / notice / error handling. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const run = useCallback(async (action: () => Promise<unknown>, success?: string) => {
    setBusy(true);
    setError('');
    try {
      await action();
      if (success) setNotice(success);
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  return { busy, notice, error, setNotice, setError, run };
}

export function Banner({
  notice,
  error,
  onClear,
}: {
  notice?: string;
  error?: string;
  onClear?: () => void;
}) {
  if (!notice && !error) return null;
  return (
    <div className={`ll-banner ${error ? 'error' : 'ok'}`} role={error ? 'alert' : 'status'}>
      <span>{error || notice}</span>
      {onClear && (
        <button type="button" aria-label="Dismiss message" onClick={onClear}>
          ×
        </button>
      )}
    </div>
  );
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="ll-loading" role="status" aria-live="polite">
      <span className="ll-spinner" aria-hidden="true" />
      {label}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="ll-empty">
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

/** Opens or downloads a resource, fetching stored files with the session token. */
export function ResourceButton({
  url,
  fileName,
  download = false,
  className = 'lp-outline',
  children,
}: {
  url: string;
  fileName?: string | null;
  download?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError('');
          try {
            await openResource(url, { download, fileName });
          } catch (err) {
            setError(errorMessage(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? 'Opening…' : children}
      </button>
      {error && <small className="ll-inline-error">{error}</small>}
    </>
  );
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  const safe = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="ll-progress" role="progressbar" aria-label={label} aria-valuenow={safe} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${safe}%` }} />
    </div>
  );
}

export function phaseLabel(phase: string) {
  return (
    {
      LIVE: 'Live now',
      UPCOMING: 'Upcoming',
      PAST: 'Completed',
      DRAFT: 'Draft',
      CANCELLED: 'Cancelled',
    } as Record<string, string>
  )[phase] ?? phase;
}

export function statusTone(status: string) {
  if (['FAILURE', 'DENIED', 'FAILED', 'ERROR', 'SUSPENDED'].includes(status)) return 'bad';
  if (['PUBLISHED', 'ACTIVE', 'LIVE', 'PRESENT', 'APPROVED', 'COMPLETED', 'MARKED', 'SUCCESS', 'CONNECTED', 'SENT'].includes(status)) return 'good';
  if (['DRAFT', 'UPCOMING', 'SUBMITTED', 'AWAITING_MARKING', 'READY_FOR_REVIEW', 'LATE', 'SCHEDULED', 'CONFIGURED', 'PLANNED', 'RUNNING', 'SENDING', 'PENDING', 'ON_LEAVE'].includes(status)) return 'info';
  if (['CANCELLED', 'ABSENT', 'CHANGES_REQUESTED', 'DROPPED', 'CLOSED', 'ARCHIVED', 'PARTIAL', 'DISABLED', 'EXITED', 'INACTIVE'].includes(status)) return 'warn';
  return '';
}

export function StatusPill({ status, label }: { status: string; label?: string }) {
  return <span className={`ll-pill ${statusTone(status)}`}>{label ?? status.replaceAll('_', ' ').toLowerCase()}</span>;
}
