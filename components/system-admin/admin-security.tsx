'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { LecturerDialog, LecturerHero, LecturerNote, LecturerStats, LecturerTable } from '@/components/lecturer/lecturer-pages';
import { Banner, EmptyState, LoadingState, StatusPill, useAction, useLoader, useNow } from '@/components/learning/shared';
import { portalHref } from '@/lib/demo-data';
import { formatDateTime, fullName, relativeTime } from '@/lib/learning-api';
import {
  ALL_BACKEND_ROLES,
  exportAuditCsv,
  getAuditStats,
  getSecuritySummary,
  listActiveSessions,
  listAuditEvents,
  purgeAuditEvents,
  revokeSession,
  revokeUserSessions,
  ROLE_LABELS,
  unlockSignIn,
  type AuditEvent,
  type AuditFilters,
  type SessionRecord,
} from '@/lib/system-admin-api';
import { describeDevice, KeyValueList, LabelledBars, useConfirm } from './admin-shared';

// ---------------------------------------------------------------- Security & sessions

export function SecuritySessionsLive() {
  const summary = useLoader(getSecuritySummary);
  const sessions = useLoader(() => listActiveSessions());
  const action = useAction();
  const { confirm, dialog } = useConfirm();
  const now = useNow(60_000);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (sessions.data ?? []).filter(
      (session) =>
        (!role || session.user.role === role) &&
        (!term || [fullName(session.user), session.user.email, session.ipAddress].filter(Boolean).some((value) => String(value).toLowerCase().includes(term))),
    );
  }, [sessions.data, search, role]);

  const reloadAll = () => Promise.all([summary.reload(), sessions.reload()]);
  const data = summary.data;

  function confirmRevoke(session: SessionRecord) {
    confirm({
      title: 'Sign this device out?',
      body: (
        <p>
          {fullName(session.user)} will be signed out on {describeDevice(session.userAgent)} ({session.ipAddress ?? 'unknown address'}). They can sign in
          again straight away.
        </p>
      ),
      confirmLabel: 'Sign out device',
      danger: true,
      onConfirm: async () => {
        const ok = await action.run(() => revokeSession(session.id), `Signed ${fullName(session.user)} out of that device.`);
        if (ok) await reloadAll();
      },
    });
  }

  function confirmRevokeAll(session: SessionRecord) {
    confirm({
      title: `Sign ${fullName(session.user)} out everywhere?`,
      body: <p>Every session for {session.user.email} ends now{session.isCurrent ? ', except the one you are using' : ''}.</p>,
      confirmLabel: 'Sign out everywhere',
      danger: true,
      onConfirm: async () => {
        await action.run(async () => {
          const result = await revokeUserSessions(session.user.id);
          action.setNotice(`Ended ${result.revoked} session${result.revoked === 1 ? '' : 's'} for ${fullName(session.user)}.`);
        });
        await reloadAll();
      },
    });
  }

  return (
    <div className="lp-page sa-page">
      <h1>Security &amp; Sessions</h1>
      <LecturerHero
        eyebrow="SECURITY · LIVE"
        title="Who is signed in, and what is failing."
        copy="Sessions end after inactivity or when revoked here. Repeated failed sign-ins lock an email address for a while."
        action={
          <button className="lp-outline" onClick={() => void reloadAll()} disabled={summary.loading}>
            Refresh
          </button>
        }
      />
      <LecturerStats
        items={[
          ['Active sessions', data?.stats.activeSessions ?? '…'],
          ['Failed sign-ins (24h)', data?.stats.failures24h ?? '…'],
          ['Locked out now', data?.stats.lockouts ?? '…'],
          ['Ended in 24h', data?.stats.revoked24h ?? '…'],
        ]}
      />
      <Banner
        notice={action.notice}
        error={action.error || summary.error || sessions.error}
        onClear={() => {
          action.setNotice('');
          action.setError('');
        }}
      />

      {data && data.lockouts.length > 0 && (
        <section className="lp-panel">
          <div className="lp-panel-heading">
            <div>
              <h2>Locked out</h2>
              <p className="lp-muted">
                Each address unlocks automatically {data.policy.lockoutMinutes} minutes after its latest failure. Unlock early only after
                confirming who is signing in.
              </p>
            </div>
          </div>
          <LecturerTable headings={['Email', 'Failures', 'Addresses', 'Unlocks', '']}>
            {data.lockouts.map((lockout) => (
              <tr key={lockout.email}>
                <td>
                  <strong>{lockout.email}</strong>
                </td>
                <td>{lockout.failures}</td>
                <td className="sa-mono">{lockout.ipAddresses.join(', ') || '—'}</td>
                <td>{now ? relativeTime(lockout.unlocksAt, now) : ''}</td>
                <td>
                  <button
                    type="button"
                    className="lp-link"
                    onClick={() =>
                      confirm({
                        title: `Unlock ${lockout.email}?`,
                        body: <p>Sign-in attempts for this address are allowed again immediately. The failed attempts stay in the audit trail.</p>,
                        confirmLabel: 'Unlock',
                        onConfirm: async () => {
                          const ok = await action.run(() => unlockSignIn(lockout.email), `${lockout.email} can sign in again.`);
                          if (ok) await summary.reload();
                        },
                      })
                    }
                  >
                    Unlock
                  </button>
                </td>
              </tr>
            ))}
          </LecturerTable>
        </section>
      )}

      <section className="lp-panel">
        <div className="lp-panel-heading">
          <h2>Signed-in sessions</h2>
          <span>
            {visible.length} of {sessions.data?.length ?? 0}
          </span>
        </div>
        <div className="sa-toolbar">
          <label>
            Search
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, email or IP address" />
          </label>
          <label>
            Role
            <select value={role} onChange={(event) => setRole(event.target.value)}>
              <option value="">All roles</option>
              {ALL_BACKEND_ROLES.map((value) => (
                <option key={value} value={value}>
                  {ROLE_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {sessions.loading && !sessions.data ? (
          <LoadingState />
        ) : visible.length ? (
          <LecturerTable headings={['User', 'Device', 'IP address', 'Signed in', 'Last active', 'Actions']}>
            {visible.map((session) => (
              <tr key={session.id}>
                <td>
                  <strong>{fullName(session.user)}</strong>
                  <small>
                    {ROLE_LABELS[session.user.role]} · {session.user.email}
                  </small>
                </td>
                <td>
                  {describeDevice(session.userAgent)}
                  {session.isCurrent && <small>this session</small>}
                </td>
                <td className="sa-mono">{session.ipAddress ?? '—'}</td>
                <td>{formatDateTime(session.createdAt)}</td>
                <td>{session.lastUsedAt && now ? relativeTime(session.lastUsedAt, now) : '—'}</td>
                <td>
                  <div className="ll-row-actions">
                    {!session.isCurrent && (
                      <button type="button" className="lp-link ll-danger-link" onClick={() => confirmRevoke(session)}>
                        Sign out
                      </button>
                    )}
                    <button type="button" className="lp-link" onClick={() => confirmRevokeAll(session)}>
                      All devices
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </LecturerTable>
        ) : (
          <EmptyState title="No matching sessions">Nobody matching these filters is signed in.</EmptyState>
        )}
      </section>

      <div className="sa-grid-even">
        <section className="lp-panel">
          <div className="lp-panel-heading">
            <h2>Recent failed sign-ins</h2>
            <Link className="lp-link" href={portalHref('system-admin', 'Audit Trail')}>
              Audit trail →
            </Link>
          </div>
          {data?.recentFailures.length ? (
            <ul className="sa-feed">
              {data.recentFailures.slice(0, 12).map((row) => (
                <li key={row.id}>
                  <span className={`sa-dot ${row.outcome}`} aria-hidden="true" />
                  <div>
                    <strong>{row.actorEmail ?? 'Unknown email'}</strong>
                    <small>
                      {row.summary} · {row.ipAddress ?? 'unknown address'} · {describeDevice(row.userAgent)}
                    </small>
                  </div>
                  <time dateTime={row.createdAt}>{now ? relativeTime(row.createdAt, now) : ''}</time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="lp-muted">No failed sign-ins recorded.</p>
          )}
        </section>

        <section className="lp-panel">
          <div className="lp-panel-heading">
            <h2>Policy in force</h2>
            <Link className="lp-link" href={portalHref('system-admin', 'System Settings')}>
              Change →
            </Link>
          </div>
          {data && (
            <KeyValueList
              items={[
                ['Sign out after inactivity', `${data.policy.idleTimeoutMinutes} minutes`],
                ['Maximum session lifetime', data.policy.sessionLifetime],
                ['Lockout after', data.policy.lockoutThreshold ? `${data.policy.lockoutThreshold} failed sign-ins` : 'Off'],
                ['Lockout lasts', `${data.policy.lockoutMinutes} minutes`],
                ['Active accounts never signed in', data.stats.neverSignedIn],
              ]}
            />
          )}
        </section>
      </div>

      <div className="sa-grid-even">
        <section className="lp-panel">
          <div className="lp-panel-heading">
            <div>
              <h2>Dormant staff accounts</h2>
              <p className="lp-muted">Active staff accounts with no sign-in for 90 days. Consider deactivating them on the Users page.</p>
            </div>
          </div>
          {data?.dormantStaff.length ? (
            <LecturerTable headings={['Name', 'Role', 'Last sign-in']}>
              {data.dormantStaff.map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong>{fullName(row)}</strong>
                    <small>{row.email}</small>
                  </td>
                  <td>{ROLE_LABELS[row.role]}</td>
                  <td>{row.loggedInAt ? formatDateTime(row.loggedInAt) : 'Never'}</td>
                </tr>
              ))}
            </LecturerTable>
          ) : (
            <p className="lp-muted">Every active staff account has signed in within 90 days.</p>
          )}
        </section>
        <section className="lp-panel">
          <div className="lp-panel-heading">
            <h2>Inactive accounts</h2>
            <Link className="lp-link" href={portalHref('system-admin', 'Users')}>
              Users →
            </Link>
          </div>
          {data?.inactiveAccounts.length ? (
            <LecturerTable headings={['Name', 'Role', 'Changed']}>
              {data.inactiveAccounts.map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong>{fullName(row)}</strong>
                    <small>{row.email}</small>
                  </td>
                  <td>{ROLE_LABELS[row.role]}</td>
                  <td>{formatDateTime(row.updatedAt)}</td>
                </tr>
              ))}
            </LecturerTable>
          ) : (
            <p className="lp-muted">No accounts are deactivated.</p>
          )}
        </section>
      </div>
      {dialog}
    </div>
  );
}

// ---------------------------------------------------------------- Audit trail

const EMPTY_FILTERS: AuditFilters = { search: '', resource: '', outcome: '', from: '', to: '' };

export function AuditTrailLive() {
  const [draft, setDraft] = useState<AuditFilters>(EMPTY_FILTERS);
  const [filters, setFilters] = useState<AuditFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const events = useLoader(() => listAuditEvents(filters, page, 50), [filters, page]);
  const stats = useLoader(getAuditStats);
  const action = useAction();
  const { confirm, dialog } = useConfirm();
  const [open, setOpen] = useState<AuditEvent | null>(null);

  const result = events.data;
  const statsData = stats.data;

  function apply(next: AuditFilters) {
    setFilters(next);
    setPage(1);
  }

  return (
    <div className="lp-page sa-page">
      <h1>Audit Trail</h1>
      <LecturerHero
        eyebrow="AUDIT · APPEND-ONLY"
        title="Every sign-in and every change, with who made it."
        copy="The server records each state-changing request after it completes: actor, action, record, outcome and address. Request bodies are never stored."
        action={
          <button
            className="lp-outline"
            disabled={action.busy}
            onClick={() => void action.run(() => exportAuditCsv(filters), 'Export downloaded.')}
          >
            {action.busy ? 'Preparing…' : 'Export CSV'}
          </button>
        }
      />
      <LecturerStats
        items={[
          ['Events recorded', statsData?.total ?? '…'],
          ['Last 24 hours', statsData?.last24h ?? '…'],
          ['Failures (24h)', statsData?.failures24h ?? '…'],
          ['Denied (24h)', statsData?.denied24h ?? '…'],
        ]}
      />
      <Banner
        notice={action.notice}
        error={action.error || events.error || stats.error}
        onClear={() => {
          action.setNotice('');
          action.setError('');
        }}
      />

      <div className="sa-grid">
        <section className="lp-panel">
          <form
            className="sa-toolbar"
            onSubmit={(event) => {
              event.preventDefault();
              apply(draft);
            }}
          >
            <label>
              Search
              <input
                type="search"
                value={draft.search}
                onChange={(event) => setDraft({ ...draft, search: event.target.value })}
                placeholder="Person, email, action, IP…"
              />
            </label>
            <label>
              Area
              <select
                value={draft.resource}
                onChange={(event) => {
                  const next = { ...draft, resource: event.target.value };
                  setDraft(next);
                  apply(next);
                }}
              >
                <option value="">All areas</option>
                {statsData?.resources.map((resource) => (
                  <option key={resource} value={resource}>
                    {resource.replaceAll('-', ' ')}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Outcome
              <select
                value={draft.outcome}
                onChange={(event) => {
                  const next = { ...draft, outcome: event.target.value as AuditFilters['outcome'] };
                  setDraft(next);
                  apply(next);
                }}
              >
                <option value="">All outcomes</option>
                <option value="SUCCESS">Success</option>
                <option value="FAILURE">Failure</option>
                <option value="DENIED">Denied</option>
              </select>
            </label>
            <label>
              From
              <input type="date" value={draft.from} onChange={(event) => setDraft({ ...draft, from: event.target.value })} />
            </label>
            <label>
              To
              <input type="date" value={draft.to} onChange={(event) => setDraft({ ...draft, to: event.target.value })} />
            </label>
            <button type="submit" className="lp-primary">
              Apply
            </button>
            <button
              type="button"
              className="lp-outline"
              onClick={() => {
                setDraft(EMPTY_FILTERS);
                apply(EMPTY_FILTERS);
              }}
            >
              Clear
            </button>
          </form>

          {events.loading && !result ? (
            <LoadingState />
          ) : result?.rows.length ? (
            <>
              <LecturerTable headings={['Time', 'Who', 'What', 'Outcome', 'From', '']}>
                {result.rows.map((event) => (
                  <tr key={event.id}>
                    <td>{formatDateTime(event.createdAt)}</td>
                    <td>
                      <strong>{event.actor ? fullName(event.actor) : (event.actorEmail ?? 'Anonymous')}</strong>
                      <small>{event.actorRole ? ROLE_LABELS[event.actorRole] : 'not signed in'}</small>
                    </td>
                    <td>
                      {event.summary ?? event.action}
                      <small className="sa-mono">{event.action}</small>
                    </td>
                    <td>
                      <StatusPill status={event.outcome} label={`${event.outcome.toLowerCase()}${event.statusCode ? ` · ${event.statusCode}` : ''}`} />
                    </td>
                    <td className="sa-mono">{event.ipAddress ?? '—'}</td>
                    <td>
                      <button type="button" className="lp-link" onClick={() => setOpen(event)}>
                        Details
                      </button>
                    </td>
                  </tr>
                ))}
              </LecturerTable>
              <div className="sa-pager">
                <span>
                  Page {result.page} of {result.totalPages} · {result.total} events
                </span>
                <div>
                  <button type="button" className="lp-outline" disabled={page <= 1 || events.loading} onClick={() => setPage(page - 1)}>
                    ← Newer
                  </button>
                  <button type="button" className="lp-outline" disabled={page >= result.totalPages || events.loading} onClick={() => setPage(page + 1)}>
                    Older →
                  </button>
                </div>
              </div>
            </>
          ) : (
            <EmptyState title="No events match">Change the filters or clear them to see every event.</EmptyState>
          )}
        </section>

        <div className="sa-stack">
          <section className="lp-panel">
            <div className="lp-panel-heading">
              <h2>Busiest areas, last 7 days</h2>
            </div>
            <LabelledBars
              rows={(statsData?.week.byResource ?? []).slice(0, 10).map((row) => ({ label: row.resource.replaceAll('-', ' '), value: row.count }))}
              empty="No events in the last 7 days."
            />
          </section>
          <section className="lp-panel">
            <div className="lp-panel-heading">
              <h2>Retention</h2>
            </div>
            <KeyValueList
              items={[
                ['Keep events for', `${statsData?.retentionDays ?? '…'} days`],
                ['Oldest event', statsData?.oldestAt ? formatDateTime(statsData.oldestAt) : '—'],
              ]}
            />
            <div className="lp-actions">
              <button
                type="button"
                className="lp-outline"
                disabled={action.busy || !statsData}
                onClick={() =>
                  confirm({
                    title: 'Purge old audit events?',
                    body: (
                      <p>
                        Events older than {statsData?.retentionDays} days are permanently deleted. Anything from the last 30 days can never be
                        purged. This cannot be undone.
                      </p>
                    ),
                    confirmLabel: 'Purge old events',
                    danger: true,
                    onConfirm: async () => {
                      await action.run(async () => {
                        const purged = await purgeAuditEvents();
                        action.setNotice(`Purged ${purged.deleted} event${purged.deleted === 1 ? '' : 's'} older than ${formatDateTime(purged.cutoff)}.`);
                      });
                      await Promise.all([stats.reload(), events.reload()]);
                    },
                  })
                }
              >
                Purge past retention
              </button>
            </div>
          </section>
        </div>
      </div>

      <LecturerNote title="What is recorded">
        Sign-ins (successful, failed and blocked), and every create, update, delete or action request across the portal. Page views
        and request bodies are not recorded, so passwords and personal details never reach the audit trail.
      </LecturerNote>

      {open && (
        <LecturerDialog label="Audit event" onClose={() => setOpen(null)}>
          <h2>{open.summary ?? open.action}</h2>
          <KeyValueList
            items={[
              ['When', formatDateTime(open.createdAt)],
              ['Who', open.actor ? `${fullName(open.actor)} (${open.actor.email ?? ''})` : (open.actorEmail ?? 'Anonymous')],
              ['Role', open.actorRole ? ROLE_LABELS[open.actorRole] : '—'],
              ['Action', <span className="sa-mono" key="a">{open.action}</span>],
              ['Path', <span className="sa-mono" key="p">{open.path ?? '—'}</span>],
              ['Record ID', <span className="sa-mono" key="r">{open.resourceId ?? '—'}</span>],
              ['Outcome', `${open.outcome}${open.statusCode ? ` (HTTP ${open.statusCode})` : ''}`],
              ['IP address', open.ipAddress ?? '—'],
              ['Device', describeDevice(open.userAgent)],
            ]}
          />
        </LecturerDialog>
      )}
      {dialog}
    </div>
  );
}
