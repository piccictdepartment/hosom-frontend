'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { getSecretariatDashboard } from '@/lib/communications-api';
import { portalHref } from '@/lib/demo-data';

type DashboardStats = Awaited<ReturnType<typeof getSecretariatDashboard>>;

type MetricKey = keyof DashboardStats;

interface DashboardMetric {
  key: MetricKey;
  label: string;
  detail: string;
  section: string;
}

const attentionMetrics: DashboardMetric[] = [
  { key: 'applicationsAwaitingReview', label: 'Applications to review', detail: 'Submitted or under review', section: 'Applications' },
  { key: 'batchesAwaitingApproval', label: 'Selections awaiting approval', detail: 'Submitted to Head of Programs', section: 'Admissions' },
  { key: 'approvedBatches', label: 'Approved selections', detail: 'Awaiting final admission processing', section: 'Admissions' },
  { key: 'pendingRequisitions', label: 'Requisitions in progress', detail: 'Awaiting Director or Finance', section: 'Requisition' },
  { key: 'pendingEvents', label: 'Events awaiting action', detail: 'Awaiting approval or Finance review', section: 'Events' },
  { key: 'unreadNotifications', label: 'Unread notifications', detail: 'New workflow and workspace updates', section: 'Notifications' },
];

const journeyMetrics: DashboardMetric[] = [
  { key: 'applications', label: 'Applications received', detail: 'All candidate applications', section: 'Applications' },
  { key: 'applicationsProcessed', label: 'Applications processed', detail: 'Reviewed or moved to an outcome', section: 'Applications' },
  { key: 'admittedCandidates', label: 'Candidates admitted', detail: 'Approved and progressing to enrolment', section: 'Admissions' },
  { key: 'enrolledCandidates', label: 'Candidates enrolled', detail: 'Admission records completed into student records', section: 'Enrolment' },
  { key: 'totalStudents', label: 'Student records', detail: 'All students in the directory', section: 'Manage Students' },
  { key: 'activeStudents', label: 'Active students', detail: 'Currently active student records', section: 'Manage Students' },
];

const completedMetrics: DashboardMetric[] = [
  { key: 'finalizedBatches', label: 'Admission batches finalised', detail: 'Approved lists confirmed by Secretariat', section: 'Admissions' },
  { key: 'completedRequisitions', label: 'Requisitions completed', detail: 'Approved, paid or rejected', section: 'Requisition' },
  { key: 'completedEvents', label: 'Events completed', detail: 'Completed institutional events', section: 'Events' },
  { key: 'archivedDocuments', label: 'Archived documents', detail: 'Student, requisition and payment records', section: 'Documents' },
  { key: 'announcements', label: 'Published announcements', detail: 'Published by your workspace', section: 'Announcements' },
];

function MetricGroup({
  title,
  description,
  metrics,
  stats,
  attention = false,
}: {
  title: string;
  description: string;
  metrics: DashboardMetric[];
  stats: DashboardStats;
  attention?: boolean;
}) {
  const hasOpenItems = metrics.some((metric) => stats[metric.key] > 0);

  return (
    <section className={`connected-panel dashboard-category${attention ? ' dashboard-category-attention' : ''}`} aria-label={title}>
      <div className="connected-panel-heading">
        <div>
          <h2>{title}</h2>
          <span>{description}</span>
        </div>
        {attention && !hasOpenItems && <span className="dashboard-clear-status">All caught up</span>}
      </div>
      {attention && !hasOpenItems && (
        <p className="dashboard-clear-message">There are no outstanding items in these work queues.</p>
      )}
      <div className="secretariat-metric-grid">
        {metrics.map((metric) => (
          <Link
            className={`secretariat-metric-card dashboard-metric-link${attention && stats[metric.key] > 0 ? ' dashboard-metric-open' : ''}`}
            href={portalHref('secretariat', metric.section)}
            key={metric.key}
          >
            <span>{metric.label}</span>
            <strong>{stats[metric.key].toLocaleString()}</strong>
            <small>{metric.detail}</small>
            <span className="dashboard-metric-action">View {metric.section} <span aria-hidden="true">→</span></span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function SecretariatDashboard() {
  const { token, demoMode } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token || demoMode) return;
    let active = true;
    getSecretariatDashboard()
      .then((result) => {
        if (active) setStats(result);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to load Secretariat dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [demoMode, token]);

  return (
    <section className="connected-workspace">
      <header className="connected-heading">
        <div>
          <p className="eyebrow">SECRETARIAT · LIVE WORKSPACE</p>
          <h1>Dashboard</h1>
          <p>Prioritise open work, follow the student journey and review completed Secretariat activity.</p>
        </div>
        {stats && <span className="dashboard-live-badge"><span aria-hidden="true" /> Live workspace data</span>}
      </header>
      {error && <div className="connected-error" role="alert">{error}</div>}
      {!token || demoMode ? (
        <div className="connected-panel">Sign in to view live Secretariat metrics.</div>
      ) : loading ? (
        <div className="connected-panel connected-empty">Loading live workspace metrics…</div>
      ) : stats ? (
        <>
          <MetricGroup
            title="Needs attention"
            description="Open items across Secretariat workflows and approval handoffs."
            metrics={attentionMetrics}
            stats={stats}
            attention
          />
          <MetricGroup
            title="Student and admissions journey"
            description="Track candidates from application through admission and enrolment."
            metrics={journeyMetrics}
            stats={stats}
          />
          <MetricGroup
            title="Completed work and workspace records"
            description="Completed processes, communications and documents kept in the archive."
            metrics={completedMetrics}
            stats={stats}
          />
        </>
      ) : (
        <div className="connected-panel connected-empty">No dashboard metrics are available.</div>
      )}
    </section>
  );
}
