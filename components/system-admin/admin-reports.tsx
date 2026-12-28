'use client';

import { useState, type ReactNode } from 'react';
import { LecturerHero, LecturerStats, LecturerTable } from '@/components/lecturer/lecturer-pages';
import { Banner, LoadingState, useLoader } from '@/components/learning/shared';
import { formatDateTime } from '@/lib/learning-api';
import { downloadCsv, getSystemReports } from '@/lib/system-admin-api';
import { ActivityBars } from './admin-shared';

const PERIODS = [7, 30, 90];

function ReportPanel({
  title,
  description,
  rows,
  fileName,
  children,
}: {
  title: string;
  description: string;
  rows: Record<string, unknown>[];
  fileName: string;
  children?: ReactNode;
}) {
  const headings = rows[0] ? Object.keys(rows[0]) : [];
  const label = (key: string) => key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^\w/, (c) => c.toUpperCase());
  return (
    <section className="lp-panel">
      <div className="lp-panel-heading">
        <div>
          <h2>{title}</h2>
          <p className="lp-muted">{description}</p>
        </div>
        <div className="sa-report-actions">
          <button type="button" className="lp-outline" disabled={!rows.length} onClick={() => downloadCsv(fileName, rows)}>
            Download CSV
          </button>
        </div>
      </div>
      {children}
      {rows.length ? (
        <LecturerTable headings={headings.map(label)}>
          {rows.map((row, index) => (
            <tr key={index}>
              {headings.map((key, column) => {
                const value = row[key];
                const text = key === 'createdAt' && typeof value === 'string' ? formatDateTime(value) : String(value ?? '');
                return <td key={key}>{column === 0 ? <strong>{text}</strong> : text}</td>;
              })}
            </tr>
          ))}
        </LecturerTable>
      ) : (
        <p className="lp-muted">No records for this report yet.</p>
      )}
    </section>
  );
}

export function SystemReportsLive() {
  const [days, setDays] = useState(30);
  const reports = useLoader(() => getSystemReports(days), [days]);
  const data = reports.data;
  const stamp = new Date().toISOString().slice(0, 10);

  const signIns = data?.signIns.reduce((sum, day) => sum + day.signIns, 0) ?? 0;
  const failures = data?.signIns.reduce((sum, day) => sum + day.failures, 0) ?? 0;
  const changes = data?.activity.reduce((sum, row) => sum + row.total, 0) ?? 0;
  const accounts = data?.accounts.reduce((sum, row) => sum + row.total, 0) ?? 0;

  return (
    <div className="lp-page sa-page">
      <h1>System Reports</h1>
      <LecturerHero
        eyebrow="PLATFORM INSIGHTS · LIVE"
        title="Accounts, security, academic and operations reports."
        copy="Every report is computed from live records when you open this page. Download any of them as CSV."
        action={
          <div className="sa-toolbar">
            <label>
              Period
              <select value={days} onChange={(event) => setDays(Number(event.target.value))}>
                {PERIODS.map((value) => (
                  <option key={value} value={value}>
                    Last {value} days
                  </option>
                ))}
              </select>
            </label>
          </div>
        }
      />
      <LecturerStats
        items={[
          ['User accounts', data ? accounts : '…'],
          [`Sign-ins (${days}d)`, data ? signIns : '…'],
          [`Failed / denied (${days}d)`, data ? failures : '…'],
          [`Changes recorded (${days}d)`, data ? changes : '…'],
        ]}
      />
      <Banner error={reports.error} />

      {reports.loading && !data ? (
        <LoadingState label="Building reports…" />
      ) : (
        data && (
          <>
            <ReportPanel
              title="Account report"
              description={`Accounts per role, with sign-in activity over the last ${data.days} days.`}
              rows={data.accounts}
              fileName={`account-report-${stamp}.csv`}
            />
            <ReportPanel
              title="Sign-in report"
              description="Successful sign-ins per day. Hover a bar for failures on that day."
              rows={data.signIns.map((day) => ({ date: day.date, signIns: day.signIns, failedOrDenied: day.failures, allEvents: day.events }))}
              fileName={`sign-in-report-${stamp}.csv`}
            >
              <ActivityBars days={data.signIns} metric="signIns" label="Sign-ins" />
            </ReportPanel>
            <ReportPanel
              title="Activity by area"
              description="Changes recorded in each part of the platform, split by outcome."
              rows={data.activity}
              fileName={`activity-report-${stamp}.csv`}
            />
            <ReportPanel
              title="Most active users"
              description="The ten people with the most recorded events in the period."
              rows={data.topActors}
              fileName={`active-users-${stamp}.csv`}
            />
            <div className="sa-grid-even">
              <ReportPanel
                title="Programmes"
                description="Courses and enrolment per programme."
                rows={data.academic}
                fileName={`programme-report-${stamp}.csv`}
              />
              <ReportPanel
                title="Academic periods"
                description="Offerings, enrolment and live classes per period."
                rows={data.periods}
                fileName={`period-report-${stamp}.csv`}
              />
            </div>
            <div className="sa-grid-even">
              <ReportPanel
                title="Staff by department"
                description="Staff profiles per department and status."
                rows={data.staff}
                fileName={`staff-report-${stamp}.csv`}
              />
              <ReportPanel
                title="File storage"
                description="Uploaded files per category on the API server."
                rows={data.storage}
                fileName={`storage-report-${stamp}.csv`}
              />
            </div>
            <div className="sa-grid-even">
              <ReportPanel title="Backups" description="The 20 most recent backups." rows={data.backups} fileName={`backup-report-${stamp}.csv`} />
              <ReportPanel
                title="Integrations"
                description="Registered external services and their last check."
                rows={data.integrations}
                fileName={`integration-report-${stamp}.csv`}
              />
            </div>
            <p className="lp-footnote">Generated {formatDateTime(data.generatedAt)}.</p>
          </>
        )
      )}
    </div>
  );
}
