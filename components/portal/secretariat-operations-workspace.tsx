'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  FileArchive,
  FileText,
  GraduationCap,
  RefreshCw,
  Users,
} from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { getSecretariatDashboard, listEvents, type EventRecord } from '@/lib/communications-api';
import { listRequisitions, type RequisitionRecord } from '@/lib/requisitions-api';

type DashboardStats = Awaited<ReturnType<typeof getSecretariatDashboard>>;

export function SecretariatOperationsWorkspace() {
  const { token, demoMode } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [requisitions, setRequisitions] = useState<RequisitionRecord[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const [dashboard, reqRes, eventRes] = await Promise.all([
        getSecretariatDashboard(),
        listRequisitions({ limit: 6 }),
        listEvents({ limit: 6 }),
      ]);
      setStats(dashboard);
      setRequisitions(reqRes.items);
      setEvents(eventRes.items);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load Secretariat operations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token || demoMode) {
      setLoading(false);
      return;
    }
    const timer = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(timer);
  }, [demoMode, loadData, token]);

  return (
    <div className="workflow-page fee-accounts-dashboard">
      <header className="fee-accounts-header reports-header-divider">
        <div className="fee-accounts-title">
          <span className="balances-title-icon">
            <ClipboardList aria-hidden="true" />
          </span>
          <div>
            <p className="eyebrow">SECRETARIAT · WORKSPACE</p>
            <h1>Operations</h1>
            <p>Track live admissions queues, student records, requisitions, and scheduled events.</p>
          </div>
        </div>

        <div className="fee-accounts-header-actions">
          <button
            type="button"
            className="fee-header-button fee-header-secondary"
            disabled={demoMode || !token || loading}
            onClick={() => void loadData()}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </header>

      {(demoMode || !token) && (
        <p className="flow-hint" role="status">
          Sign in to view live Secretariat operational queues.
        </p>
      )}

      {error && (
        <p className="flow-hint" role="alert">
          {error}
        </p>
      )}

      <section className="fee-account-metrics" aria-label="Operations summary">
        <article className="fee-account-metric fee-metric-blue">
          <span>
            <FileText aria-hidden="true" />
          </span>
          <div>
            <small>Applications Awaiting Review</small>
            <strong>{loading ? '…' : stats?.applicationsAwaitingReview ?? 0}</strong>
            <em>{stats ? `${stats.applications} total applications` : 'Live queue'}</em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-green">
          <span>
            <GraduationCap aria-hidden="true" />
          </span>
          <div>
            <small>Active Students</small>
            <strong>{loading ? '…' : stats?.activeStudents ?? 0}</strong>
            <em>{stats ? `${stats.totalStudents} total registered` : 'Student registry'}</em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-orange">
          <span>
            <ClipboardList aria-hidden="true" />
          </span>
          <div>
            <small>Pending Requisitions</small>
            <strong>{loading ? '…' : stats?.pendingRequisitions ?? 0}</strong>
            <em>{stats ? `${stats.completedRequisitions} completed` : 'Office requests'}</em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-purple">
          <span>
            <FileArchive aria-hidden="true" />
          </span>
          <div>
            <small>Archived Documents</small>
            <strong>{loading ? '…' : stats?.archivedDocuments ?? 0}</strong>
            <em>Verified records</em>
          </div>
        </article>
      </section>

      <div className="receipts-workspace-grid">
        <section className="fee-account-panel" aria-label="Recent requisitions">
          <div className="fee-account-panel-heading">
            <div>
              <h2>
                <ClipboardList aria-hidden="true" />
                Recent Requisitions
              </h2>
            </div>
            <Link href="/portal/secretariat/requisition" className="receipts-view-all-btn">
              Open Requisitions <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>

          <div className="receipts-table-wrap">
            <table className="payments-table">
              <thead>
                <tr>
                  <th>Request No.</th>
                  <th>Title</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={3} className="fee-table-empty">Loading requisitions…</td>
                  </tr>
                ) : requisitions.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="fee-table-empty">No requisitions recorded yet.</td>
                  </tr>
                ) : (
                  requisitions.map((req) => (
                    <tr key={req.id}>
                      <td className="receipts-number-cell">{req.requestNumber}</td>
                      <td>{req.title}</td>
                      <td>
                        <span className="reports-category-pill is-collections">{req.status.replaceAll('_', ' ')}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="fee-account-panel" aria-label="Quick links and events">
          <div className="fee-account-panel-heading">
            <div>
              <h2>
                <CalendarDays aria-hidden="true" />
                Upcoming Events
              </h2>
            </div>
            <Link href="/portal/secretariat/events" className="receipts-view-all-btn">
              View All <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>

          {loading ? (
            <p className="fee-table-empty">Loading events…</p>
          ) : events.length === 0 ? (
            <p className="fee-table-empty">No institutional events scheduled.</p>
          ) : (
            <div style={{ display: 'grid', gap: '0.65rem' }}>
              {events.map((ev) => (
                <div
                  key={ev.id}
                  style={{
                    padding: '0.75rem',
                    borderRadius: '9px',
                    border: '1px solid #e1e9f2',
                    background: '#fbfdff',
                  }}
                >
                  <strong style={{ display: 'block', fontSize: '12px', color: '#142f4f' }}>{ev.title}</strong>
                  <small style={{ display: 'block', fontSize: '10.5px', color: '#637a96', marginTop: 3 }}>
                    {ev.location} · {new Date(ev.startsAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </small>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'grid', gap: '0.5rem', marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid #edf2f8' }}>
            <Link href="/portal/secretariat/applications" className="fee-header-button fee-header-secondary" style={{ justifyContent: 'space-between', textDecoration: 'none' }}>
              <span><Users size={13} style={{ marginRight: 6, verticalAlign: 'middle' }} />Admissions Queue</span>
              <ArrowRight size={13} />
            </Link>
            <Link href="/portal/secretariat/results-publication" className="fee-header-button fee-header-secondary" style={{ justifyContent: 'space-between', textDecoration: 'none' }}>
              <span><CheckCircle2 size={13} style={{ marginRight: 6, verticalAlign: 'middle' }} />Results Publication</span>
              <ArrowRight size={13} />
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
