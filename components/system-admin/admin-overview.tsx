'use client';

import Link from 'next/link';
import { LecturerHero, LecturerStats } from '@/components/lecturer/lecturer-pages';
import { Banner, LoadingState, useLoader, useNow } from '@/components/learning/shared';
import { portalHref } from '@/lib/demo-data';
import { fullName, relativeTime } from '@/lib/learning-api';
import { formatBytes, formatDuration, getAdminOverview, ROLE_LABELS } from '@/lib/system-admin-api';
import { ActivityBars, KeyValueList, LabelledBars } from './admin-shared';

const href = (section: string) => portalHref('system-admin', section);

export function SystemAdminOverview() {
  const overview = useLoader(getAdminOverview);
  const now = useNow(60_000);
  const data = overview.data;

  if (!data) {
    return (
      <div className="lp-page sa-page">
        <h1>System overview</h1>
        {overview.error ? <Banner error={overview.error} /> : <LoadingState label="Reading platform status…" />}
      </div>
    );
  }

  const { users, academic, security, system } = data;

  return (
    <div className="lp-page sa-page">
      <h1>System overview</h1>
      <LecturerHero
        eyebrow="PLATFORM ADMINISTRATION · LIVE"
        title={
          data.attention.some((item) => item.level === 'critical')
            ? 'Some items need your attention now.'
            : system.maintenance
              ? 'Maintenance mode is on.'
              : 'The platform is running normally.'
        }
        copy={`${users.active} active accounts, ${data.sessions.active} people signed in right now and ${security.events24h} recorded changes in the last 24 hours.`}
        action={
          <button className="lp-outline" onClick={() => void overview.reload()} disabled={overview.loading}>
            {overview.loading ? 'Refreshing…' : 'Refresh'}
          </button>
        }
      />
      <Banner error={overview.error} />
      <LecturerStats
        items={[
          ['User accounts', `${users.active} / ${users.total}`],
          ['Signed in now', data.sessions.active],
          ['Failed sign-ins (24h)', security.failedSignIns24h],
          ['Students', academic.students],
        ]}
      />

      <div className="sa-grid">
        <div className="sa-stack">
          <section className="lp-panel">
            <div className="lp-panel-heading">
              <div>
                <h2>Needs attention</h2>
                <p className="lp-muted">Checked from live records each time this page loads.</p>
              </div>
            </div>
            {data.attention.length ? (
              <ul className="sa-attention">
                {data.attention.map((item) => (
                  <li key={item.title}>
                    <span className={`sa-level ${item.level}`}>{item.level}</span>
                    <div>
                      <strong>{item.title}</strong>
                      <small>{item.detail}</small>
                    </div>
                    <Link className="lp-link" href={href(item.section)}>
                      {item.section} →
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sa-all-clear">Nothing needs attention. Backups, security and setup all look healthy.</p>
            )}
          </section>

          <section className="lp-panel">
            <div className="lp-panel-heading">
              <div>
                <h2>Recorded activity, last 14 days</h2>
                <p className="lp-muted">Sign-ins and every change made through the portal. Hover a bar for the day’s detail.</p>
              </div>
              <Link className="lp-link" href={href('Audit Trail')}>
                Audit trail →
              </Link>
            </div>
            <ActivityBars days={data.activity} metric="events" label="Recorded events" />
          </section>

          <section className="lp-panel">
            <div className="lp-panel-heading">
              <h2>Latest activity</h2>
              <Link className="lp-link" href={href('Audit Trail')}>
                View all →
              </Link>
            </div>
            {data.recentEvents.length ? (
              <ul className="sa-feed">
                {data.recentEvents.map((event) => (
                  <li key={event.id}>
                    <span className={`sa-dot ${event.outcome}`} aria-label={event.outcome.toLowerCase()} />
                    <div>
                      <strong>{event.summary ?? event.action}</strong>
                      <small>
                        {event.actor ? fullName(event.actor) : (event.actorEmail ?? 'Unknown')}
                        {event.actorRole ? ` · ${ROLE_LABELS[event.actorRole]}` : ''}
                        {event.outcome !== 'SUCCESS' ? ` · ${event.outcome.toLowerCase()}` : ''}
                      </small>
                    </div>
                    <time dateTime={event.createdAt}>{now ? relativeTime(event.createdAt, now) : ''}</time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="lp-muted">No activity recorded yet. Sign-ins and changes appear here as they happen.</p>
            )}
          </section>
        </div>

        <div className="sa-stack">
          <section className="lp-panel">
            <div className="lp-panel-heading">
              <h2>Accounts by role</h2>
              <Link className="lp-link" href={href('Users')}>
                Users →
              </Link>
            </div>
            <LabelledBars
              rows={users.byRole
                .filter((row) => row.total > 0)
                .sort((a, b) => b.total - a.total)
                .map((row) => ({
                  label: ROLE_LABELS[row.role],
                  value: row.total,
                  detail: row.active === row.total ? 'all active' : `${row.active} active`,
                }))}
            />
            <KeyValueList
              items={[
                ['New in the last 30 days', users.newLast30Days],
                ['Signed in during the last 7 days', users.signedInLast7Days],
                ['Never signed in', users.neverSignedIn],
                ['Inactive accounts', users.inactive],
              ]}
            />
          </section>

          <section className="lp-panel">
            <div className="lp-panel-heading">
              <h2>Academic setup</h2>
              <Link className="lp-link" href={href('Academic Setup')}>
                Academic setup →
              </Link>
            </div>
            <KeyValueList
              items={[
                ['Current period', academic.currentPeriod ? academic.currentPeriod.name : 'Not set'],
                ['Enrolments this period', academic.currentPeriod ? academic.currentPeriod.enrollments : '—'],
                ['Programmes (active)', `${academic.activePrograms} / ${academic.programs}`],
                ['Courses', academic.courses],
                ['Active courses without a lecturer', academic.coursesWithoutLecturer],
              ]}
            />
          </section>

          <section className="lp-panel">
            <div className="lp-panel-heading">
              <h2>System health</h2>
              <Link className="lp-link" href={href('System Settings')}>
                Settings →
              </Link>
            </div>
            <KeyValueList
              items={[
                ['Maintenance mode', system.maintenance ? 'On' : 'Off'],
                ['Database response', `${system.dbLatencyMs} ms`],
                ['API uptime', formatDuration(system.uptimeSeconds)],
                ['Server memory', `${system.memoryMb} MB`],
                ['Uploaded files', `${system.storage.files} · ${formatBytes(system.storage.bytes)}`],
                [
                  'Last backup',
                  data.backups.latest ? (now ? relativeTime(data.backups.latest.createdAt, now) : '…') : 'Never',
                ],
                ['Email delivery', data.integrations.emailConfigured ? 'Configured' : 'Not configured'],
                ['Runtime', `${system.environment} · Node ${system.nodeVersion}`],
              ]}
            />
          </section>
        </div>
      </div>
    </div>
  );
}
