'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { getAdministrationReport, type AdministrationReport } from '@/lib/reports-api';

type Section = 'overview' | 'staff' | 'records' | 'requisitions' | 'communications';
type CountRow = { label: string; value: number };

const sections: { value: Section; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'staff', label: 'Staff' },
  { value: 'records', label: 'Records & approvals' },
  { value: 'requisitions', label: 'Requisitions' },
  { value: 'communications', label: 'Events & notices' },
];

const currency = (value: number) => new Intl.NumberFormat('en-MW', { style: 'currency', currency: 'MWK', maximumFractionDigits: 2 }).format(value);

function Chart({ title, rows }: { title: string; rows: CountRow[] }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return <article className="report-chart">
    <h3>{title}</h3>
    {rows.length ? <div className="report-bars">{rows.map((row) => <div className="report-bar-row" key={row.label}>
      <span>{row.label}</span><div className="report-bar-track"><i style={{ width: `${Math.max(3, row.value / max * 100)}%` }} /></div><strong>{row.value.toLocaleString()}</strong>
    </div>)}</div> : <p className="report-no-data">No records in this period.</p>}
  </article>;
}

function downloadCsv(report: AdministrationReport) {
  const s = report.summary;
  const c = report.charts;
  const rows: (string | number)[][] = [
    ['HOSOM Administration report', `Generated ${new Date(report.generatedAt).toLocaleString()}`],
    ['From', report.period.from ?? 'All time'], ['To', report.period.to ?? 'All time'],
    ['Staff metrics are a current snapshot; other metrics use the selected creation period.'], [],
    ['Metric', 'Value'],
    ['Staff accounts', s.staffAccounts], ['Staff profiles', s.staffProfiles], ['Missing staff profiles', s.missingProfiles],
    ['Institutional records', s.records], ['Record approval actions', s.approvalActions], ['Kept documents', s.keptDocuments],
    ['Requisitions', s.requisitions], ['Requested amount (MWK)', s.requestedAmount], ['Paid amount (MWK)', s.paidAmount],
    ['Events', s.events], ['Announcements', s.announcements],
  ];
  const addCounts = (title: string, values: CountRow[]) => { rows.push([], [title, 'Count'], ...values.map((row) => [row.label, row.value])); };
  addCounts('Staff status', c.staffStatuses);
  addCounts('Staff department', c.staffDepartments);
  addCounts('Record status', c.recordStatuses);
  addCounts('Record category', c.recordCategories);
  addCounts('Record approval action', c.approvalActions);
  rows.push([], ['Requisition status', 'Count', 'Requested (MWK)', 'Paid (MWK)'], ...c.requisitionStatuses.map((row) => [row.label, row.value, row.requestedAmount, row.paidAmount]));
  addCounts('Event status', c.eventStatuses);
  addCounts('Announcement status', c.announcementStatuses);
  const csv = rows.map((row) => row.map((value) => `"${String(value ?? '').replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `hosom-administration-report-${new Date().toISOString().slice(0, 10)}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function AdministrationReports() {
  const { token, demoMode } = useAuth();
  const [report, setReport] = useState<AdministrationReport | null>(null);
  const [section, setSection] = useState<Section>('overview');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const invalidPeriod = Boolean(from && to && from > to);

  useEffect(() => {
    if (!token || demoMode || invalidPeriod) return;
    let active = true;
    getAdministrationReport({ from: from || undefined, to: to || undefined }).then((result) => {
      if (!active) return;
      setReport(result);
      setError('');
      setLoading(false);
    }).catch((reason: unknown) => {
      if (!active) return;
      setReport(null);
      setError(reason instanceof Error ? reason.message : 'Unable to load the Administration report.');
      setLoading(false);
    });
    return () => { active = false; };
  }, [demoMode, from, invalidPeriod, refresh, to, token]);

  const s = report?.summary;
  const c = report?.charts;
  return <main className="connected-workspace report-workspace">
    <header className="connected-heading">
      <div><p className="eyebrow">ADMINISTRATION · LIVE REPORTING</p><h1>Reports</h1><p>Staff, institutional records, approvals, requisitions, and communications from saved operational data.</p></div>
      <div className="report-export-actions">
        <button type="button" className="connected-secondary" disabled={!report || loading || invalidPeriod} onClick={() => report && downloadCsv(report)}>Download CSV</button>
        <button type="button" className="connected-primary" disabled={!report || loading || invalidPeriod} onClick={() => window.print()}>Print / Save PDF</button>
      </div>
    </header>
    {demoMode || !token ? <div className="connected-notice">Sign in with a connected HOSOM account to view live Administration reports.</div> : <>
      <section className="connected-panel report-controls">
        <div className="report-date-fields">
          <label>From<input type="date" value={from} max={to || undefined} onChange={(event) => { setLoading(true); setFrom(event.target.value); }} /></label>
          <label>To<input type="date" value={to} min={from || undefined} onChange={(event) => { setLoading(true); setTo(event.target.value); }} /></label>
        </div>
        <span>Staff figures show the current directory. Other figures use records created in the selected period; approval actions use their action dates.</span>
        <button type="button" className="connected-secondary" disabled={loading || invalidPeriod} onClick={() => { setError(''); setLoading(true); setRefresh((value) => value + 1); }}>Refresh</button>
      </section>
      {invalidPeriod && <div className="connected-error" role="alert">The start date must be on or before the end date.</div>}
      {error && !invalidPeriod && <div className="connected-error" role="alert">{error}</div>}
      {!invalidPeriod && (loading ? <div className="connected-empty">Preparing live report…</div> : report && s && c && <>
        <section className="report-metrics" aria-label="Administration report summary">
          <article><span>Staff profiles</span><strong>{s.staffProfiles.toLocaleString()}</strong><small>{s.missingProfiles} of {s.staffAccounts} accounts need a profile</small></article>
          <article><span>Institutional records</span><strong>{s.records.toLocaleString()}</strong><small>{s.approvalActions} approval actions</small></article>
          <article><span>Requisitions</span><strong>{s.requisitions.toLocaleString()}</strong><small>{currency(s.paidAmount)} paid of {currency(s.requestedAmount)}</small></article>
          <article><span>Communications</span><strong>{(s.events + s.announcements).toLocaleString()}</strong><small>{s.events} events · {s.announcements} announcements</small></article>
        </section>
        <nav className="report-tabs" aria-label="Administration report categories">{sections.map((item) => <button type="button" key={item.value} className={section === item.value ? 'is-active' : ''} aria-current={section === item.value ? 'page' : undefined} onClick={() => setSection(item.value)}>{item.label}</button>)}</nav>
        <section className="report-section-panel">
          {section === 'overview' && <div className="report-chart-grid"><Chart title="Staff status" rows={c.staffStatuses} /><Chart title="Record status" rows={c.recordStatuses} /><Chart title="Requisition status" rows={c.requisitionStatuses} /><Chart title="Event status" rows={c.eventStatuses} /></div>}
          {section === 'staff' && <div className="report-chart-grid"><Chart title="Staff profiles by status" rows={c.staffStatuses} /><Chart title="Staff profiles by department" rows={c.staffDepartments} /><article className="report-chart report-note"><h3>Profiles to complete</h3><strong>{s.missingProfiles.toLocaleString()}</strong><p>Staff accounts without an HR profile. Staff figures are a current snapshot.</p></article></div>}
          {section === 'records' && <div className="report-chart-grid"><Chart title="Institutional records by status" rows={c.recordStatuses} /><Chart title="Records by category" rows={c.recordCategories} /><Chart title="Approval actions" rows={c.approvalActions} /><article className="report-chart report-note"><h3>Kept documents</h3><strong>{s.keptDocuments.toLocaleString()}</strong><p>Documents retained from institutional records.</p></article></div>}
          {section === 'requisitions' && <div className="report-chart-grid"><Chart title="Requisitions by status" rows={c.requisitionStatuses} /><article className="report-chart report-note"><h3>Payment position</h3><strong>{currency(s.paidAmount)}</strong><p>Recorded as paid from {currency(s.requestedAmount)} requested.</p></article></div>}
          {section === 'communications' && <div className="report-chart-grid"><Chart title="Events by status" rows={c.eventStatuses} /><Chart title="Announcements by status" rows={c.announcementStatuses} /></div>}
        </section>
        <footer className="report-generated">Generated {new Date(report.generatedAt).toLocaleString()}</footer>
      </>)}
    </>}
  </main>;
}
