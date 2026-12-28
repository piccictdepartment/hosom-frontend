'use client';

import { useState, type ReactNode } from 'react';
import { LecturerDialog } from '@/components/lecturer/lecturer-pages';
import type { DailyActivity } from '@/lib/system-admin-api';
import './system-admin-live.css';

export interface ConfirmRequest {
  title: string;
  body: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<unknown> | unknown;
}

/** A confirm step for destructive or outward-facing actions. */
export function useConfirm() {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const [busy, setBusy] = useState(false);

  const dialog = request ? (
    <LecturerDialog label={request.title} onClose={() => !busy && setRequest(null)}>
      <h2>{request.title}</h2>
      <div className="sa-confirm-body">{request.body}</div>
      <div className="lp-actions">
        <button
          type="button"
          className={`lp-primary${request.danger ? ' ll-danger' : ''}`}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await request.onConfirm();
            } finally {
              setBusy(false);
              setRequest(null);
            }
          }}
        >
          {busy ? 'Working…' : request.confirmLabel}
        </button>
        <button type="button" className="lp-outline" disabled={busy} onClick={() => setRequest(null)}>
          Cancel
        </button>
      </div>
    </LecturerDialog>
  ) : null;

  return { confirm: setRequest, dialog };
}

/** Daily activity as one series of bars; each bar has a hover label and the totals sit beside the chart. */
export function ActivityBars({
  days,
  metric,
  label,
}: {
  days: DailyActivity[];
  metric: 'events' | 'signIns' | 'failures';
  label: string;
}) {
  const max = Math.max(1, ...days.map((day) => day[metric]));
  const total = days.reduce((sum, day) => sum + day[metric], 0);
  const peak = days.reduce((best, day) => (day[metric] > best[metric] ? day : best), days[0] ?? { date: '', events: 0, signIns: 0, failures: 0 });
  const short = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

  return (
    <figure className="sa-activity" aria-label={`${label}, last ${days.length} days`}>
      <div className="sa-activity-plot" role="list">
        {days.map((day) => (
          <div
            className="sa-activity-col"
            key={day.date}
            role="listitem"
            tabIndex={0}
            aria-label={`${short(day.date)}: ${day[metric]} ${label.toLowerCase()}`}
          >
            <span className="sa-activity-bar" style={{ height: `${Math.max(day[metric] ? 4 : 0, (day[metric] / max) * 100)}%` }} />
            <span className="sa-activity-tip" aria-hidden="true">
              <strong>{day[metric]}</strong> {short(day.date)}
              <small>
                {day.signIns} sign-ins · {day.failures} failed / denied
              </small>
            </span>
          </div>
        ))}
      </div>
      <figcaption className="sa-activity-axis">
        <span>{days[0] ? short(days[0].date) : ''}</span>
        <span>
          {total} total{peak && peak[metric] ? ` · peak ${peak[metric]} on ${short(peak.date)}` : ''}
        </span>
        <span>{days.length ? short(days[days.length - 1]!.date) : ''}</span>
      </figcaption>
    </figure>
  );
}

/** Horizontal bars with direct labels: name on the left, value on the right. */
export function LabelledBars({ rows, empty = 'No data yet.' }: { rows: { label: ReactNode; value: number; detail?: ReactNode }[]; empty?: string }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  if (!rows.length) return <p className="lp-muted">{empty}</p>;
  return (
    <div className="ll-bars">
      {rows.map((row, index) => (
        <div className="ll-bar-row" key={index}>
          <div>
            <strong>{row.label}</strong>
            {row.detail && <small>{row.detail}</small>}
          </div>
          <div className="ll-bar">
            <span style={{ width: `${(row.value / max) * 100}%` }} />
          </div>
          <strong>{row.value}</strong>
        </div>
      ))}
    </div>
  );
}

export function KeyValueList({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="sa-kv">
      {items.map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Shortens a user agent to "Chrome on Windows". */
export function describeDevice(userAgent: string | null) {
  if (!userAgent) return 'Unknown device';
  const browser = /Edg\//.test(userAgent)
    ? 'Edge'
    : /OPR\//.test(userAgent)
      ? 'Opera'
      : /Chrome\//.test(userAgent)
        ? 'Chrome'
        : /Firefox\//.test(userAgent)
          ? 'Firefox'
          : /Safari\//.test(userAgent)
            ? 'Safari'
            : /curl|node|undici|PostmanRuntime/i.test(userAgent)
              ? 'API client'
              : 'Browser';
  const os = /Windows/.test(userAgent)
    ? 'Windows'
    : /Android/.test(userAgent)
      ? 'Android'
      : /iPhone|iPad/.test(userAgent)
        ? 'iOS'
        : /Mac OS X/.test(userAgent)
          ? 'macOS'
          : /Linux/.test(userAgent)
            ? 'Linux'
            : '';
  return os ? `${browser} on ${os}` : browser;
}
