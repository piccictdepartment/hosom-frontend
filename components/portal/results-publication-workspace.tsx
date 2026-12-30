'use client';

import { RecordTable, RecordName } from './secretariat-records';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Award,
  BookOpen,

  CheckCircle2,
  ClipboardCheck,
  Megaphone,
  RefreshCw,
  Search,
  Send,
  Users,
} from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import {
  apiRequest,
  listAcademicPeriods,
  listCourses,
  type AcademicPeriodRecord,
  type AssignmentRecord,
  type CourseRecord,
} from '@/lib/api';
import {
  createAnnouncement,
  listAnnouncements,
  type AnnouncementRecord,
} from '@/lib/communications-api';

type EnrollmentStatus = 'ENROLLED' | 'COMPLETED' | 'DROPPED';

interface EnrollmentListItem {
  id: string;
  studentId: string;
  courseId: string;
  academicPeriodId: string;
  status: EnrollmentStatus;
  enrolledAt: string;
  student: {
    id: string;
    studentNumber: string | null;
    program: string | null;
    user: {
      id: string;
      firstName: string;
      surname: string;
      email: string;
    };
  };
  course: CourseRecord;
  academicPeriod: AcademicPeriodRecord;
}

function formatDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function ResultsPublicationWorkspace() {
  const { token, demoMode } = useAuth();
  const [courses, setCourses] = useState<CourseRecord[]>([]);
  const [periods, setPeriods] = useState<AcademicPeriodRecord[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentListItem[]>([]);
  const [assignments, setAssignments] = useState<AssignmentRecord[]>([]);
  const [publishedNotices, setPublishedNotices] = useState<AnnouncementRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [periodFilter, setPeriodFilter] = useState('ALL');
  const [courseFilter, setCourseFilter] = useState('ALL');
  const [resultPage,setResultPage] = useState(1);
  const [search, setSearch] = useState('');

  // Publish notice form
  const [publishTitle, setPublishTitle] = useState('');
  const [publishBody, setPublishBody] = useState('');

  const loadData = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const [courseRows, periodRows, enrollmentRes, assignmentRes, announcementRes] =
        await Promise.all([
          listCourses(),
          listAcademicPeriods(),
          apiRequest<EnrollmentListItem[]>('/api/enrollments'),
          apiRequest<AssignmentRecord[]>('/api/assignments'),
          listAnnouncements({ category: 'ACADEMIC_RESULTS', limit: 20 }),
        ]);
      setCourses(courseRows);
      setPeriods(periodRows);
      setEnrollments(enrollmentRes.data);
      setAssignments(assignmentRes.data);
      setPublishedNotices(announcementRes.items);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load results publication data.');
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

  const filteredEnrollments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrollments.filter((row) => {
      if (periodFilter !== 'ALL' && row.academicPeriodId !== periodFilter) return false;
      if (courseFilter !== 'ALL' && row.courseId !== courseFilter) return false;
      if (q) {
        const studentName = `${row.student.user.firstName} ${row.student.user.surname}`.toLowerCase();
        const studentNum = row.student.studentNumber?.toLowerCase() ?? '';
        const courseTitle = `${row.course.code} ${row.course.title}`.toLowerCase();
        if (!studentName.includes(q) && !studentNum.includes(q) && !courseTitle.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [courseFilter, enrollments, periodFilter, search]);

  const resultPages = Math.max(1, Math.ceil(filteredEnrollments.length / 10));
  const currentResult = Math.min(resultPage,resultPages);
  const metrics = useMemo(() => {
    const completed = enrollments.filter((e) => e.status === 'COMPLETED').length;
    const active = enrollments.filter((e) => e.status === 'ENROLLED').length;
    return {
      totalEnrollments: enrollments.length,
      completed,
      active,
      publishedCount: publishedNotices.length,
    };
  }, [enrollments, publishedNotices.length]);

  const assignmentsByCourse = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of assignments) {
      map.set(item.courseId, (map.get(item.courseId) ?? 0) + 1);
    }
    return map;
  }, [assignments]);

  async function updateEnrollmentStatus(row: EnrollmentListItem, status: EnrollmentStatus) {
    setBusyId(row.id);
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/enrollments/${row.id}`, {
        method: 'PATCH',
        body: { status },
      });
      setNotice(
        `Updated ${row.student.user.firstName} ${row.student.user.surname} (${row.course.code}) to ${status}.`,
      );
      await loadData();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update enrolment status.');
    } finally {
      setBusyId('');
    }
  }

  async function handlePublishResults(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPublishing(true);
    setError('');
    setNotice('');
    try {
      await createAnnouncement({
        title: publishTitle.trim(),
        body: publishBody.trim(),
        category: 'ACADEMIC_RESULTS',
        audience: 'STUDENTS',
        recipientIds: [],
      });
      setPublishTitle('');
      setPublishBody('');
      setNotice('Official academic results notice published to students.');
      await loadData();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to publish results notice.');
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="workflow-page fee-accounts-dashboard">
      <header className="fee-accounts-header reports-header-divider">
        <div className="fee-accounts-title">
          <span className="balances-title-icon">
            <Award aria-hidden="true" />
          </span>
          <div>
            <p className="eyebrow">SECRETARIAT · STUDENT ADMINISTRATION</p>
            <h1>Results Publication</h1>
            <p>Review course enrolments, finalise completion status, and publish official results notices.</p>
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
          Sign in to manage course completion statuses and publish official academic results.
        </p>
      )}

      {error && (
        <p className="flow-hint" role="alert">
          {error}
        </p>
      )}

      {notice && (
        <p className="flow-success" role="status">
          {notice}
        </p>
      )}

      <section className="fee-account-metrics" aria-label="Results publication summary">
        <article className="fee-account-metric fee-metric-blue">
          <span>
            <Users aria-hidden="true" />
          </span>
          <div>
            <small>Total Enrolments</small>
            <strong>{loading ? '…' : metrics.totalEnrollments}</strong>
            <em>Tracked records</em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-green">
          <span>
            <CheckCircle2 aria-hidden="true" />
          </span>
          <div>
            <small>Completed / Cleared</small>
            <strong>{loading ? '…' : metrics.completed}</strong>
            <em>Ready for transcript</em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-orange">
          <span>
            <BookOpen aria-hidden="true" />
          </span>
          <div>
            <small>In Progress</small>
            <strong>{loading ? '…' : metrics.active}</strong>
            <em>Active enrolments</em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-purple">
          <span>
            <Megaphone aria-hidden="true" />
          </span>
          <div>
            <small>Published Notices</small>
            <strong>{loading ? '…' : metrics.publishedCount}</strong>
            <em>Academic results releases</em>
          </div>
        </article>
      </section>

      <div className="receipts-workspace-grid">
        <section className="fee-account-panel" aria-label="Course enrolments and completion">
          <div className="fee-account-panel-heading" style={{ flexWrap: 'wrap' }}>
            <div>
              <h2>
                <ClipboardCheck aria-hidden="true" />
                Enrolment &amp; Completion Register
              </h2>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <select
                aria-label="Filter by academic period"
                className="announcements-filter-select"
                value={periodFilter}
                onChange={(e) => {setResultPage(1); setPeriodFilter(e.target.value);}}
              >
                <option value="ALL">All Periods</option>
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by course"
                className="announcements-filter-select"
                value={courseFilter}
                onChange={(e) => {setResultPage(1); setCourseFilter(e.target.value);}}
              >
                <option value="ALL">All Courses</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.title}
                  </option>
                ))}
              </select>

              <div className="balances-search-input-wrap" style={{ minWidth: 190 }}>
                <Search aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Student or course…"
                  value={search}
                  onChange={(e) => {setResultPage(1); setSearch(e.target.value);}}
                />
              </div>
            </div>
          </div>

          <div className="receipts-table-wrap">
            <table className="payments-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Course</th>
                  <th>Period</th>
                  <th>Assessments</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} className="fee-table-empty">Loading enrolments…</td>
                  </tr>
                ) : filteredEnrollments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="fee-table-empty">No enrolment records match these filters.</td>
                  </tr>
                ) : (
                  filteredEnrollments.slice((currentResult-1)*10,currentResult*10).map((row) => (
                    <tr key={row.id}>
                      <td>
                        <strong style={{ display: 'block', color: '#142f4f' }}>
                          {row.student.user.firstName} {row.student.user.surname}
                        </strong>
                        <small style={{ color: '#637a96' }}>
                          {row.student.studentNumber || row.student.user.email}
                        </small>
                      </td>
                      <td>
                        <strong style={{ display: 'block' }}>{row.course.code}</strong>
                        <small style={{ color: '#637a96' }}>{row.course.title}</small>
                      </td>
                      <td>{row.academicPeriod.name}</td>
                      <td>{assignmentsByCourse.get(row.courseId) ?? 0}</td>
                      <td>
                        <span
                          className={`balances-status-pill ${
                            row.status === 'COMPLETED'
                              ? 'is-paid'
                              : row.status === 'DROPPED'
                                ? 'is-outstanding'
                                : 'is-partial'
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td>
                        {row.status !== 'COMPLETED' ? (
                          <button
                            type="button"
                            className="reports-action-btn is-download"
                            disabled={busyId === row.id}
                            onClick={() => void updateEnrollmentStatus(row, 'COMPLETED')}
                          >
                            {busyId === row.id ? 'Saving…' : 'Mark Completed'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="reports-action-btn is-view"
                            disabled={busyId === row.id}
                            onClick={() => void updateEnrollmentStatus(row, 'ENROLLED')}
                          >
                            Reopen
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        {resultPages>1 && <div className="sr-pages"><span>{filteredEnrollments.length} records</span>
          <button disabled={currentResult===1} onClick={()=>setResultPage(currentResult-1)}>Previous</button>
          {currentResult} / {resultPages}<button disabled={currentResult===resultPages} onClick={()=>setResultPage(currentResult+1)}>Next</button></div>}
        </section>

        <aside className="receipts-sidebar-stack">
          <section className="fee-account-panel" aria-label="Publish results notice">
            <h2 className="receipts-options-title">Publish Results Notice</h2>
            <form className="flow-form" style={{ margin: 0, display: 'grid', gap: '0.75rem' }} onSubmit={handlePublishResults}>
              <label>
                Announcement Title
                <input
                  required
                  minLength={3}
                  maxLength={180}
                  value={publishTitle}
                  onChange={(e) => setPublishTitle(e.target.value)}
                  placeholder="e.g. Semester 1 Official Results Published"
                />
              </label>

              <label>
                Message to Students
                <textarea
                  required
                  minLength={5}
                  rows={4}
                  value={publishBody}
                  onChange={(e) => setPublishBody(e.target.value)}
                  placeholder="Inform students that official results are now available…"
                />
              </label>

              <button
                type="submit"
                className="fee-header-button fee-header-primary"
                disabled={demoMode || !token || publishing}
              >
                <Send size={14} aria-hidden="true" />
                {publishing ? 'Publishing…' : 'Publish to Students'}
              </button>
            </form>
          </section>

          <section className="fee-account-panel" aria-label="Recent results publications">
            <h2 className="receipts-options-title">Recent Publications</h2>
            {publishedNotices.length === 0 ? (
              <p className="fee-table-empty">No results notices published yet.</p>
            ) : (
            <RecordTable label="Results notices" rows={publishedNotices} rowKey={r=>r.id} size={5}
              columns={[{title:'Notice',value:r=>r.title,render:r=><RecordName title={r.title} note={formatDate(r.publishedAt)}/>}]} details={r=><p>{r.body}</p>}/>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
