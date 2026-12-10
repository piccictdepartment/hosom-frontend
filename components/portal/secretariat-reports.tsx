'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { getSecretariatReport, type SecretariatReport } from '@/lib/reports-api';

type ReportSection = 'overview' | 'admissions' | 'enrolment' | 'requisitions' | 'archive';

const sections: { value: ReportSection; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'admissions', label: 'Applications & admissions' },
  { value: 'enrolment', label: 'Enrolment' },
  { value: 'requisitions', label: 'Requisitions' },
  { value: 'archive', label: 'Archive' },
];

function currency(value: number) {
  return new Intl.NumberFormat('en-MW', { style: 'currency', currency: 'MWK', maximumFractionDigits: 2 }).format(value);
}

function Chart({ title, rows }: { title: string; rows: { label: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <section className="report-chart">
      <h3>{title}</h3>
      {rows.length === 0 ? <p className="report-no-data">No records in this period.</p> : (
        <div className="report-bars">
          {rows.map((row) => (
            <div className="report-bar-row" key={row.label}>
              <span>{row.label}</span>
              <div className="report-bar-track"><i style={{ width: `${Math.max(3, (row.value / max) * 100)}%` }} /></div>
              <strong>{row.value.toLocaleString()}</strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function downloadCsv(report: SecretariatReport) {
  const rows: (string | number)[][] = [
    ['HOSOM Secretariat report', `Generated ${new Date(report.generatedAt).toLocaleString()}`],
    ['Metric', 'Value'],
    ['Applications', report.summary.applications],
    ['Admission selection batches', report.summary.admissionBatches],
    ['Active enrolled students', report.summary.activeStudents],
    ['Requisitions', report.summary.requisitions],
    ['Amount requested (MWK)', report.summary.requestedAmount],
    ['Amount paid (MWK)', report.summary.paidAmount],
    [],
    ['Application status', 'Count'],
    ...report.charts.applicationStatuses.map((row) => [row.label, row.value]),
    [],
    ['Admission batch status', 'Count'],
    ...report.charts.admissionBatches.map((row) => [row.label, row.value]),
    [],
    ['Active students by programme', 'Count'],
    ...report.charts.activeStudentsByProgramme.map((row) => [row.label, row.value]),
    [],
    ['Requisition status', 'Count', 'Requested (MWK)', 'Paid (MWK)'],
    ...report.charts.requisitionStatuses.map((row) => [row.label, row.value, row.requestedAmount, row.paidAmount]),
    [],
    ['Archive category', 'Documents'],
    ['Application documents', report.archive.applicationDocuments],
    ['Institutional documents', report.archive.institutionalDocuments],
    ['Requisition documents', report.archive.requisitionDocuments],
    ['Payment receipts', report.archive.paymentReceipts],
  ];
  const csv = rows.map((row) => row.map((value) => {
    const safeValue = String(value ?? '').replace(/^[=+\-@]/, "'$&");
    return `"${safeValue.replaceAll('"', '""')}"`;
  }).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `hosom-secretariat-report-${new Date().toISOString().slice(0, 10)}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function SecretariatReports() {
  const { token, demoMode } = useAuth();
  const [report, setReport] = useState<SecretariatReport | null>(null);
  const [section, setSection] = useState<ReportSection>('overview');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchReport = useCallback(
    () => getSecretariatReport({ from: from || undefined, to: to || undefined }),
    [from, to],
  );

  useEffect(() => {
    if (!token || demoMode) return;
    let active = true;
    fetchReport().then((result) => {
      if (!active) return;
      setReport(result);
      setLoading(false);
    }).catch((reason: unknown) => {
      if (!active) return;
      setError(reason instanceof Error ? reason.message : 'Unable to load live reports.');
      setLoading(false);
    });
    return () => { active = false; };
  }, [demoMode, fetchReport, token]);

  return (
    <main className="connected-workspace report-workspace">
      <header className="connected-heading">
        <div><p className="eyebrow">SECRETARIAT · LIVE ANALYTICS</p><h1>Reports</h1><p>Operational reporting for applications, admissions, enrolment, requisitions and archived records.</p></div>
        <div className="report-export-actions">
          <button className="connected-secondary" disabled={!report} onClick={() => report && downloadCsv(report)}>Download CSV</button>
          <button className="connected-primary" disabled={!report} onClick={() => window.print()}>Print / Save PDF</button>
        </div>
      </header>
      {demoMode || !token ? (
        <div className="connected-notice">Sign in with a connected HOSOM account to view live analytics. No sample report data is shown.</div>
      ) : (
        <>
          <section className="connected-panel report-controls">
            <div className="report-date-fields">
              <label>From<input type="date" value={from} onChange={(event) => { setLoading(true); setFrom(event.target.value); }} /></label>
              <label>To<input type="date" value={to} onChange={(event) => { setLoading(true); setTo(event.target.value); }} /></label>
            </div>
            <span>Reports update from saved application, admission, student and requisition records.</span>
          </section>
          {error && <div className="connected-error" role="alert">{error}</div>}
          {loading ? <div className="connected-empty">Preparing live report…</div> : report && (
            <>
              <section className="report-metrics" aria-label="Report summary">
                <article><span>Applications</span><strong>{report.summary.applications.toLocaleString()}</strong><small>Received in the selected period</small></article>
                <article><span>Admission batches</span><strong>{report.summary.admissionBatches.toLocaleString()}</strong><small>Selection batches created</small></article>
                <article><span>Active students</span><strong>{report.summary.activeStudents.toLocaleString()}</strong><small>Enrolled student records</small></article>
                <article><span>Requisitions</span><strong>{report.summary.requisitions.toLocaleString()}</strong><small>{currency(report.summary.paidAmount)} paid of {currency(report.summary.requestedAmount)}</small></article>
              </section>
              <nav className="report-tabs" aria-label="Report categories">
                {sections.map((item) => <button key={item.value} className={section === item.value ? 'is-active' : ''} onClick={() => setSection(item.value)}>{item.label}</button>)}
              </nav>
              <section className="report-section-panel">
                {section === 'overview' && <div className="report-chart-grid">
                  <Chart title="Application status" rows={report.charts.applicationStatuses} />
                  <Chart title="Admission selection batches" rows={report.charts.admissionBatches} />
                  <Chart title="Active students by programme" rows={report.charts.activeStudentsByProgramme} />
                  <Chart title="Requisitions by status" rows={report.charts.requisitionStatuses} />
                </div>}
                {section === 'admissions' && <div className="report-chart-grid">
                  <Chart title="Applications by current status" rows={report.charts.applicationStatuses} />
                  <Chart title="Selection batches by status" rows={report.charts.admissionBatches} />
                </div>}
                {section === 'enrolment' && <div className="report-chart-grid">
                  <Chart title="Active enrolled students by programme" rows={report.charts.activeStudentsByProgramme} />
                  <article className="report-chart report-note"><h3>Enrolment coverage</h3><strong>{report.summary.activeStudents.toLocaleString()}</strong><p>Active student records in the selected period.</p></article>
                </div>}
                {section === 'requisitions' && <div className="report-chart-grid">
                  <Chart title="Requests by workflow status" rows={report.charts.requisitionStatuses} />
                  <article className="report-chart report-note"><h3>Payment position</h3><strong>{currency(report.summary.paidAmount)}</strong><p>Recorded as paid from {currency(report.summary.requestedAmount)} requested.</p></article>
                </div>}
                {section === 'archive' && <div className="report-chart-grid">
                  <Chart title="Archived documents" rows={[
                    { label: 'Application documents', value: report.archive.applicationDocuments },
                    { label: 'Institutional records', value: report.archive.institutionalDocuments },
                    { label: 'Requisition documents', value: report.archive.requisitionDocuments },
                    { label: 'Payment receipts', value: report.archive.paymentReceipts },
                  ]} />
                  <article className="report-chart report-note"><h3>Archive total</h3><strong>{Object.values(report.archive).reduce((sum, value) => sum + value, 0).toLocaleString()}</strong><p>Documents and payment receipts stored in the archive.</p></article>
                </div>}
              </section>
              <footer className="report-generated">Generated {new Date(report.generatedAt).toLocaleString()}</footer>
            </>
          )}
        </>
      )}
    </main>
  );
}
