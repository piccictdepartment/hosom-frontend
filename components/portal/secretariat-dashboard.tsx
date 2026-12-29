'use client';

import './secretariat-dashboard.css';
import { ArrowRight, CalendarDays, ChartColumn, ChartNoAxesCombined, Check, CircleCheck, ClipboardList, Clock3, FileText, GraduationCap, History, Mail, ShieldCheck, Users, Zap } from 'lucide-react';
import { listNotifications, type NotificationRecord } from '@/lib/communications-api';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { getSecretariatDashboard } from '@/lib/communications-api';
import { portalHref } from '@/lib/demo-data';

type DashboardStats = Awaited<ReturnType<typeof getSecretariatDashboard>>;

type MetricKey = Exclude<keyof DashboardStats, 'nextEvent'>;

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

  const [activity, setActivity] = useState<NotificationRecord[] | null>(null);
  useEffect(() => {
    if (!token || demoMode) return;
    let active = true;
    listNotifications({ limit: 4 }).then(({ items }) => {
      if (active) setActivity(items);
    }).catch(() => { if (active) setActivity(null); });
    return () => { active = false; };
  }, [token, demoMode]);

  const preview = demoMode;
  const event = stats?.nextEvent;
  const date = event && new Date(event.startsAt);
  const rate = (value: number, total: number) => total ? Math.round(value * 100 / total) + '%' : '—';
  const figures = stats ? [
    rate(stats.applicationsProcessed, stats.applications),
    rate(stats.enrolledCandidates, stats.admittedCandidates + stats.enrolledCandidates),
    stats.applicationsAwaitingReview.toLocaleString(),
  ] : preview ? ['98%', '95%', '12'] : [];
  return (
    <div className="sd">
      <header className="sd-hero">
        <h1><span>Welcome to HOSOM</span>Secretariat Workspace</h1>
        <p>Manage applications, admissions and student records efficiently.</p>
      </header>
      {error && <div className="connected-error" role="alert">{error}</div>}
      <div className="sd-cards">
        {cards.map(([key, label, section, action, Icon, sample], i) =>
          <Link className={'sd-card tone'+i} key={key} href={href(section)}>
            <div><i><Icon /></i><div><strong>{preview ? sample : stats?.[key]?.toLocaleString() ?? (loading ? '...' : '—')}</strong>{label}</div></div>
            <b>View {action} <ArrowRight size={17}/></b>
          </Link>)}
      </div>
      <div className="sd-middle">
        <section>
          <h2><Zap/>Key Workflows <a href="#sd-more" onClick={() => { const el = document.querySelector('details#sd-more'); if (el instanceof HTMLDetailsElement) el.open = true; }}>Quick Actions <ArrowRight/></a></h2>
          <div className="sd-flows">
            {flows.map(([label, detail, section, Icon], i) =>
              <Link className={'tone'+i} key={label} href={href(section)}>
                <Icon/><strong>{label}</strong><span>{detail}</span><i><ArrowRight/></i>
              </Link>)}
          </div>
        </section>
        <section>
          <h2><History/>Recent Activities<Link href={href('Notifications')}>View All <ArrowRight/></Link></h2>
          <div className="sd-feed">
            {(preview ? samples : activity)?.map(({ id, title, message, createdAt }, i) => {
              const Icon = [FileText, CircleCheck, ShieldCheck, Mail][i % 4];
              return <Link key={id} className={'tone'+i} href={href('Notifications')}>
                <i><Icon/></i><div><strong>{title}</strong><span>{message}</span></div>
                <small>{preview ? createdAt : new Date(createdAt).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}</small>
              </Link>;
            })}
            {!preview && !activity?.length && <p>{activity ? 'No recent notifications.' : loading ? 'Loading activity...' : 'Activity unavailable.'}</p>}
          </div>
        </section>
      </div>
      <div className="sd-bottom">
        <section>
          <h2><CalendarDays/>Upcoming Actions<Link href={href('Events')}>View Calendar <ArrowRight/></Link></h2>
          <Link className="sd-event" href={href('Events')}>
            <div>{date ? <><strong>{date.getDate()}</strong>{date.toLocaleDateString('en-GB',{month:'short'})}<br/>{date.getFullYear()}</> : <CalendarDays/>}</div>
            <div><strong>{event?.title ?? (preview ? 'Review Admission Batch' : loading ? 'Loading schedule...' : stats ? 'No upcoming scheduled events' : 'Schedule unavailable')}</strong>
            {date ? date.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})+' · '+event?.location : preview ? 'Batch: HOSOM-ASB-2026-11' : 'Open the events workspace'}</div>
          </Link>
        </section>
        <section>
          <h2><ChartColumn/>Quick Statistics</h2>
          <div className="sd-rates">{([['Applications Processed',ChartNoAxesCombined],['Enrolment Rate',Users],['Awaiting Review',Clock3]] as const).map(([label, Icon],i) =>
            <div key={label}><Icon/><div><strong>{figures[i] ?? '—'}</strong>{label}</div></div>)}</div>
        </section>
      </div>
      <details id="sd-more"><summary>All workspace metrics</summary>
        {stats ? <>
          <MetricGroup title="Needs attention" description="Open items and approval handoffs" metrics={attentionMetrics} stats={stats} attention/>
          <MetricGroup title="Student and admissions journey" description="From application to enrolment" metrics={journeyMetrics} stats={stats}/>
          <MetricGroup title="Completed work and workspace records" description="Communications and archived documents" metrics={completedMetrics} stats={stats}/>
        </> : <p>{preview ? 'Demo figures shown. Sign in to view live metrics.' : 'Live metrics unavailable.'}</p>}
      </details>
    </div>
  );
}

const href = (section: string) => portalHref('secretariat', section);
const cards = [
  ['applications','Total Applications','Applications','Applications',FileText,128],
  ['qualifiedCandidates','Qualified Candidates','Admissions','Admissions',GraduationCap,86],
  ['totalStudents','Registered Students','Manage Students','Students',Users,742],
  ['batchesAwaitingApproval','Pending Approvals','Admissions','Approvals',Check,12],
] as const;
const flows = [
  ['Review Applications','Check and assess applications','Applications',ClipboardList],
  ['Create Admission Selection','Select qualified candidates','Admissions',CircleCheck],
  ['Track Approvals','Check approval of selections','Admissions',ShieldCheck],
  ['Manage Enrolment','Process approved candidates','Enrolment',Users],
] as const;
const samples = [
  ['New application received','from Grace Chisomo Banda','2h ago'],
  ['Admission selection created','Batch: HOSOM-ASB-2026-12','4h ago'],
  ['Approval completed','Batch: HOSOM-ASB-2026-11','1d ago'],
  ['Notification sent','To 95 selected candidates','1d ago'],
].map(([title,message,createdAt]) => ({id:title,title,message,createdAt}));
