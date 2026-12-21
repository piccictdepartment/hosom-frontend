'use client';

import Link from 'next/link';
import { useMemo, useState, type FormEvent } from 'react';
import { portalHref } from '@/lib/demo-data';
import { StudentModal } from '@/components/student/student-modal';
import {
  MATERIAL_TYPE_LABELS,
  SUBMISSION_STATUS_LABELS,
  formatDate,
  formatDateTime,
  fullName,
  getCourseWorkspace,
  isStoredFile,
  joinLiveClass,
  listMyCourses,
  openResource,
  relativeTime,
  setMaterialCompleted,
  submitAssignment,
  type CourseWorkspace,
  type MyCourse,
  type VideoWatchSummary,
  type WorkspaceAssignment,
  type WorkspaceMaterial,
} from '@/lib/learning-api';
import {
  Banner,
  EmptyState,
  LoadingState,
  ProgressBar,
  ResourceButton,
  StatusPill,
  phaseLabel,
  useAction,
  useLoader,
  useNow,
  useStoredValue,
} from './shared';
import { FileDrop } from '@/components/uploads/file-drop';
import { MaterialPreview, MaterialThumb } from './material-thumb';
import { YoutubeLessonPlayer } from './youtube-player';
import { formatDuration, previewKind } from '@/lib/thumbnails';
import { parseYouTubeVideoId } from '@/lib/youtube';

const COURSE_KEY = 'hosom:student-course';

function rememberCourse(courseId: string) {
  if (typeof window !== 'undefined') window.sessionStorage.setItem(COURSE_KEY, courseId);
}

function lecturerNames(course: MyCourse['course'] | CourseWorkspace['course']) {
  const sorted = [...course.lecturers].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
  return sorted.map((row) => fullName(row.lecturer)).join(', ') || 'Lecturer to be assigned';
}

// ------------------------------------------------------
// My Courses
// ------------------------------------------------------

const FILTERS = ['All courses', 'In progress', 'Completed'] as const;

export function LiveStudentCourses() {
  const courses = useLoader(() => listMyCourses());
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All courses');
  const [periodChoice, setPeriod] = useState<string | null>(null);

  const rows = useMemo(() => courses.data ?? [], [courses.data]);
  const periods = useMemo(
    () =>
      [...new Map(rows.filter((row) => row.academicPeriod).map((row) => [row.academicPeriod!.id, row.academicPeriod!])).values()].sort(
        (a, b) => Number(b.isCurrent) - Number(a.isCurrent) || b.academicYear.localeCompare(a.academicYear),
      ),
    [rows],
  );

  // Default to the current academic period until the student picks one.
  const period = periodChoice ?? periods.find((item) => item.isCurrent)?.id ?? '';

  const active = rows.filter((row) => row.enrollmentStatus === 'ACTIVE');
  const completed = rows.filter((row) => row.enrollmentStatus === 'COMPLETED' || row.progress === 100);
  const visible = rows.filter(
    (row) =>
      (!period || row.academicPeriod?.id === period) &&
      (filter === 'All courses' ||
        (filter === 'Completed' ? row.enrollmentStatus === 'COMPLETED' || row.progress === 100 : row.enrollmentStatus === 'ACTIVE' && row.progress < 100)) &&
      `${row.course.title} ${row.course.code}`.toLowerCase().includes(query.toLowerCase()),
  );
  const average = active.length ? Math.round(active.reduce((sum, row) => sum + row.progress, 0) / active.length) : 0;
  const dueSoon = active.reduce((sum, row) => sum + row.stats.assignmentsDueSoon, 0);

  return (
    <div className="student-courses-page">
      <h1 className="sc-page-title">My Courses</h1>
      <section className="courses-intro">
        <div>
          <span className="courses-kicker">YOUR LEARNING JOURNEY</span>
          <h2>Learn with purpose. Grow in your calling.</h2>
          <p>Your enrolled courses for each academic period, with materials, live classes and assignments.</p>
        </div>
        <div className="courses-overall">
          <strong>{average}%</strong>
          <span>Average progress this period</span>
        </div>
      </section>
      <section className="courses-summary" aria-label="Course summary">
        <div>
          <span>Active courses</span>
          <strong>{active.length}</strong>
        </div>
        <div>
          <span>Assignments due this week</span>
          <strong>{dueSoon}</strong>
        </div>
        <div>
          <span>Completed</span>
          <strong>{completed.length}</strong>
        </div>
      </section>
      <Banner error={courses.error} />
      <div className="courses-toolbar">
        <div className="courses-tabs" role="group" aria-label="Filter courses">
          {FILTERS.map((label) => (
            <button key={label} type="button" className={filter === label ? 'active' : ''} aria-pressed={filter === label} onClick={() => setFilter(label)}>
              {label}
            </button>
          ))}
        </div>
        <div className="ll-toolbar-fields">
          <select aria-label="Academic period" className="courses-search" value={period} onChange={(event) => setPeriod(event.target.value)}>
            <option value="">All academic periods</option>
            {periods.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
                {item.isCurrent ? ' (current)' : ''}
              </option>
            ))}
          </select>
          <input
            className="courses-search"
            type="search"
            aria-label="Search enrolled courses"
            placeholder="Search by course name or code"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>
      {courses.loading && !courses.data ? (
        <LoadingState label="Loading your courses…" />
      ) : (
        <section className="enrolled-course-grid" aria-label="Enrolled courses">
          {visible.length ? (
            visible.map((row, index) => (
              <article className="enrolled-course-card" key={row.enrollmentId}>
                <div className={`course-card-cover cover-${index % 3}`}>
                  <span className="course-code">{row.course.code}</span>
                  <span className="course-monogram" aria-hidden="true">
                    {row.course.title.split(' ').map((word) => word[0]).join('').slice(0, 2)}
                  </span>
                </div>
                <div className="course-card-body">
                  <div className="ll-row-between">
                    <span className="course-status">{row.enrollmentStatus === 'COMPLETED' ? 'Completed' : row.enrollmentStatus === 'ACTIVE' ? 'In progress' : row.enrollmentStatus.toLowerCase()}</span>
                    <small className="ll-muted">{row.academicPeriod?.name}</small>
                  </div>
                  <h3>{row.course.title}</h3>
                  <p className="course-card-description">
                    {lecturerNames(row.course)} · {row.course.credits} credits
                  </p>
                  <div className="ll-course-facts">
                    <span>
                      ▧ {row.stats.materialsCompleted}/{row.stats.materials} materials
                    </span>
                    <span>
                      ✎ {row.stats.assignmentsSubmitted}/{row.stats.assignments} assignments
                    </span>
                  </div>
                  {row.nextLiveClass && (
                    <p className={`ll-next-class ${row.nextLiveClass.phase === 'LIVE' ? 'live' : ''}`}>
                      {row.nextLiveClass.phase === 'LIVE' ? '● Live now: ' : 'Next class: '}
                      {row.nextLiveClass.title} · {formatDateTime(row.nextLiveClass.startsAt)}
                    </p>
                  )}
                  <div className="course-progress-label">
                    <span>Course progress</span>
                    <strong>{row.progress}%</strong>
                  </div>
                  <ProgressBar value={row.progress} label={`${row.course.title} progress`} />
                  {row.enrollmentStatus === 'ACTIVE' || row.enrollmentStatus === 'COMPLETED' ? (
                    <Link className="course-continue" href={portalHref('student', 'Learning Space')} onClick={() => rememberCourse(row.course.id)}>
                      {row.progress === 100 ? 'Review course →' : 'Continue learning →'}
                    </Link>
                  ) : (
                    <small className="ll-muted">This enrolment is {row.enrollmentStatus.toLowerCase()}.</small>
                  )}
                </div>
              </article>
            ))
          ) : (
            <div className="courses-empty">
              <h3>{rows.length ? 'No courses found' : 'You are not enrolled in any courses yet'}</h3>
              <p>
                {rows.length
                  ? 'Try a different name, period or filter.'
                  : 'Once Secretariat enrols you for an academic period, your courses will appear here.'}
              </p>
              {rows.length > 0 && (
                <button type="button" onClick={() => { setQuery(''); setFilter('All courses'); setPeriod(''); }}>
                  View all courses
                </button>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

// ------------------------------------------------------
// Learning Space
// ------------------------------------------------------

type SpaceTab = 'Lessons' | 'Live classes' | 'Assignments' | 'About';

/**
 * One row per course. A student can hold several enrolments in the same course (another term or
 * academic year); keep the active one, or else the most recent.
 */
function uniqueCourses(rows: MyCourse[]) {
  const rank = (row: MyCourse) => (row.enrollmentStatus === 'ACTIVE' ? 1 : 0);
  const byCourse = new Map<string, MyCourse>();
  for (const row of rows) {
    const current = byCourse.get(row.course.id);
    if (!current || rank(row) > rank(current) || (rank(row) === rank(current) && row.enrolledAt > current.enrolledAt)) {
      byCourse.set(row.course.id, row);
    }
  }
  return [...byCourse.values()];
}

export function LiveStudentLearningSpace() {
  const courses = useLoader(() => listMyCourses());
  const available = useMemo(
    () => uniqueCourses((courses.data ?? []).filter((row) => row.enrollmentStatus === 'ACTIVE' || row.enrollmentStatus === 'COMPLETED')),
    [courses.data],
  );
  const stored = useStoredValue(COURSE_KEY);
  const [picked, setCourseId] = useState('');
  const [tab, setTab] = useState<SpaceTab>('Lessons');
  const courseId =
    available.find((row) => row.course.id === picked)?.course.id ??
    available.find((row) => row.course.id === stored)?.course.id ??
    available[0]?.course.id ??
    '';

  const workspace = useLoader(() => (courseId ? getCourseWorkspace(courseId) : Promise.resolve(null)), [courseId]);
  const data = workspace.data;

  return (
    <div className="ll-space">
      <h1 className="sc-page-title">Learning Space</h1>
      {courses.loading && !courses.data ? (
        <LoadingState label="Loading your learning space…" />
      ) : !available.length ? (
        <EmptyState title="No active courses">Your learning space opens once you are enrolled in a course for the current academic period.</EmptyState>
      ) : (
        <>
          <section className="ll-space-hero">
            <div>
              <span>LEARNING SPACE</span>
              <h2>{data ? `${data.course.code} · ${data.course.title}` : 'Choose a course'}</h2>
              <p>{data ? `${lecturerNames(data.course)} · ${data.enrollment?.academicPeriod?.name ?? data.course.academicPeriod?.name ?? ''}` : ''}</p>
            </div>
            <div className="ll-space-hero-side">
              <label className="ll-field light">
                Course
                <select
                  value={courseId}
                  onChange={(event) => {
                    setCourseId(event.target.value);
                    rememberCourse(event.target.value);
                  }}
                >
                  {available.map((row) => (
                    <option key={row.course.id} value={row.course.id}>
                      {row.course.code} · {row.course.title}
                    </option>
                  ))}
                </select>
              </label>
              {data && (
                <div className="ll-ring" style={{ ['--value' as string]: `${data.progress}` }}>
                  <strong>{data.progress}%</strong>
                  <small>complete</small>
                </div>
              )}
            </div>
          </section>
          <div className="ll-tabs" role="tablist" aria-label="Learning space sections">
            {(['Lessons', 'Live classes', 'Assignments', 'About'] as SpaceTab[]).map((value) => (
              <button key={value} role="tab" aria-selected={tab === value} className={tab === value ? 'active' : ''} onClick={() => setTab(value)}>
                {value}
                {data && value === 'Live classes' && data.liveClasses.some((row) => row.phase === 'LIVE') && <span className="ll-dot" aria-label="A class is live" />}
                {data && value === 'Assignments' && (
                  <em>{data.assignments.filter((row) => row.isOpen && !row.mySubmission).length || ''}</em>
                )}
              </button>
            ))}
          </div>
          <Banner error={workspace.error} />
          {workspace.loading && !data ? (
            <LoadingState />
          ) : data ? (
            <>
              {tab === 'Lessons' && <LessonsTab data={data} onChange={workspace.reload} />}
              {tab === 'Live classes' && <ClassesTab data={data} onChange={workspace.reload} />}
              {tab === 'Assignments' && <AssignmentsTab data={data} onChange={workspace.reload} />}
              {tab === 'About' && <AboutTab data={data} />}
            </>
          ) : null}
        </>
      )}
    </div>
  );
}

function LessonsTab({ data, onChange }: { data: CourseWorkspace; onChange: () => Promise<void> }) {
  const [open, setOpen] = useState<WorkspaceMaterial | null>(null);
  const [watchByMaterial, setWatchByMaterial] = useState<Record<string, VideoWatchSummary>>({});
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');

  function watchFor(material: WorkspaceMaterial) {
    return watchByMaterial[material.id] ?? material.watch ?? null;
  }

  function rememberWatch(materialId: string, watch: VideoWatchSummary, completed: boolean) {
    setWatchByMaterial((current) => ({ ...current, [materialId]: watch }));
    setOpen((current) =>
      current?.id === materialId
        ? { ...current, watch, completedAt: watch.completedAt ?? current.completedAt }
        : current,
    );
    if (completed) void onChange();
  }
  const sections = [
    ...data.units.map((unit) => ({ id: unit.id, title: unit.title, description: unit.description, materials: unit.materials })),
    ...(data.generalMaterials.length
      ? [{ id: 'general', title: data.units.length ? 'Further resources' : 'Course resources', description: null, materials: data.generalMaterials }]
      : []),
  ].filter((section) => section.materials.length);

  async function toggle(material: WorkspaceMaterial) {
    setPending(material.id);
    setError('');
    try {
      await setMaterialCompleted(material.id, !material.completedAt);
      await onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update progress.');
    } finally {
      setPending('');
    }
  }

  if (!sections.length) {
    return <EmptyState title="No materials published yet">Your lecturer has not published learning materials for this course yet.</EmptyState>;
  }

  return (
    <div className="ll-units">
      <Banner error={error} />
      {sections.map((section, index) => {
        const done = section.materials.filter((item) => item.completedAt).length;
        return (
          <details className="ll-unit" key={section.id} open={index === 0 || done < section.materials.length}>
            <summary>
              <div>
                <strong>{section.title}</strong>
                {section.description && <small>{section.description}</small>}
              </div>
              <span>
                {done}/{section.materials.length} done
              </span>
            </summary>
            <ul>
              {section.materials.map((material) => (
                <li key={material.id} className={material.completedAt ? 'done' : ''}>
                  <MaterialThumb material={material} done={Boolean(material.completedAt)} onClick={() => setOpen(material)} />
                  <button type="button" className="ll-material-title" onClick={() => setOpen(material)}>
                    <strong>{material.title}</strong>
                    <small>
                      {MATERIAL_TYPE_LABELS[material.type]}
                      {material.durationSeconds ? ` · ${formatDuration(material.durationSeconds)}` : ''}
                      {material.pageCount ? ` · ${material.pageCount} ${material.pageCount === 1 ? 'page' : 'pages'}` : ''}
                      {material.expiresAt ? ` · available until ${formatDate(material.expiresAt)}` : ''}
                      {material.youtubeVideoId && !(material.completedAt || watchFor(material)?.completedAt)
                        ? ` · watched ${watchFor(material)?.percentWatched ?? 0}%`
                        : ''}
                    </small>
                  </button>
                  {material.youtubeVideoId ? (
                    <span className="ll-complete">
                      {material.completedAt || watchFor(material)?.completedAt
                        ? 'Completed'
                        : `${watchFor(material)?.percentWatched ?? 0}% watched`}
                    </span>
                  ) : (
                    <label className="ll-complete">
                      <input type="checkbox" checked={Boolean(material.completedAt)} disabled={pending === material.id} onChange={() => toggle(material)} />
                      {material.completedAt ? 'Completed' : 'Mark complete'}
                    </label>
                  )}
                </li>
              ))}
            </ul>
          </details>
        );
      })}
      {open && (
        <StudentModal label={open.title} onClose={() => setOpen(null)} className="ll-modal">
          <button className="student-feature-close" type="button" aria-label="Close" onClick={() => setOpen(null)}>
            ×
          </button>
          <span className="ll-kicker">{MATERIAL_TYPE_LABELS[open.type]}</span>
          <h2>{open.title}</h2>
          {open.youtubeVideoId ? (
            <YoutubeLessonPlayer
              key={open.id}
              materialId={open.id}
              videoId={open.youtubeVideoId}
              title={open.title}
              initialWatch={watchFor(open)}
              onProgress={(watch, completed) => rememberWatch(open.id, watch, completed)}
            />
          ) : (
            <MaterialPreview
              key={open.id}
              material={open}
              onOpen={
                open.url
                  ? () => {
                      openResource(open.url!, { fileName: open.fileName }).catch((err) =>
                        setError(err instanceof Error ? err.message : 'This file could not be opened.'),
                      );
                    }
                  : undefined
              }
            />
          )}
          {open.description && <p>{open.description}</p>}
          {open.body && <div className="ll-lesson-body">{open.body}</div>}
          <div className="ll-modal-actions">
            {open.url && !open.youtubeVideoId && previewKind({ name: open.fileName, type: open.mimeType }) !== 'pdf' && (
              <ResourceButton url={open.url} fileName={open.fileName} className="ll-btn primary">
                Open {open.fileName ? open.fileName : 'resource'} ↗
              </ResourceButton>
            )}
            {open.url && isStoredFile(open.url) && open.allowDownload && (
              <ResourceButton url={open.url} fileName={open.fileName} download className="ll-btn">
                Download
              </ResourceButton>
            )}
            {!open.youtubeVideoId && (
              <button
                type="button"
                className="ll-btn"
                disabled={pending === open.id}
                onClick={async () => {
                  await toggle(open);
                  setOpen(null);
                }}
              >
                {open.completedAt ? 'Mark as not complete' : 'Mark as complete ✓'}
              </button>
            )}
          </div>
          {open.createdBy && <small className="ll-muted">Shared by {fullName(open.createdBy)}</small>}
        </StudentModal>
      )}
    </div>
  );
}

function ClassesTab({ data, onChange }: { data: CourseWorkspace; onChange: () => Promise<void> }) {
  const action = useAction();
  const now = useNow();
  const [recording, setRecording] = useState<WorkspaceMaterial | null>(null);
  const live = data.liveClasses.filter((row) => row.phase === 'LIVE');
  const upcoming = data.liveClasses.filter((row) => row.phase === 'UPCOMING');
  const past = data.liveClasses.filter((row) => row.phase === 'PAST').reverse();
  const cancelled = data.liveClasses.filter((row) => row.phase === 'CANCELLED');
  const materials = [...data.units.flatMap((unit) => unit.materials), ...data.generalMaterials];

  function recordingMaterial(url: string) {
    const videoId = parseYouTubeVideoId(url);
    return materials.find((item) => (videoId && item.youtubeVideoId === videoId) || item.url === url) ?? null;
  }

  async function join(classId: string) {
    // Open the tab synchronously so pop-up blockers allow it, then point it at the meeting.
    const tab = window.open('', '_blank');
    const ok = await action.run(async () => {
      const result = await joinLiveClass(classId);
      if (result.meetingUrl && tab) {
        tab.opener = null;
        tab.location.href = result.meetingUrl;
      } else {
        tab?.close();
      }
      await onChange();
    }, 'Attendance recorded. Enjoy the class!');
    if (!ok) tab?.close();
  }

  const opensSoon = (startsAt: string) => now > 0 && new Date(startsAt).getTime() - now <= 15 * 60 * 1000;

  if (!data.liveClasses.length) {
    return <EmptyState title="No live classes scheduled">Your lecturer has not scheduled live classes for this course yet.</EmptyState>;
  }

  return (
    <div className="ll-classes">
      <Banner notice={action.notice} error={action.error} />
      {[...live, ...upcoming].length > 0 && (
        <section>
          <h3>Coming up</h3>
          <div className="ll-class-list">
            {[...live, ...upcoming].map((row) => (
              <article key={row.id} className={`ll-class ${row.phase === 'LIVE' ? 'live' : ''}`}>
                <div className="ll-class-date">
                  <strong>{new Date(row.startsAt).getDate()}</strong>
                  <span>{new Date(row.startsAt).toLocaleString('en-GB', { month: 'short' })}</span>
                </div>
                <div className="ll-class-main">
                  <StatusPill status={row.phase} label={phaseLabel(row.phase)} />
                  <h4>{row.title}</h4>
                  <p>
                    {formatDateTime(row.startsAt)} · {row.durationMinutes} min · {row.platform} · {fullName(row.host)}
                  </p>
                  {row.instructions && <p className="ll-muted">{row.instructions}</p>}
                </div>
                <div className="ll-class-cta">
                  {row.myAttendance ? (
                    <StatusPill status={row.myAttendance.status} label={`Joined · ${row.myAttendance.status.toLowerCase()}`} />
                  ) : null}
                  {row.hasMeetingLink && (row.phase === 'LIVE' || opensSoon(row.startsAt)) ? (
                    <button type="button" className="ll-btn primary" disabled={action.busy} onClick={() => join(row.id)}>
                      {row.myAttendance ? 'Rejoin class' : 'Join class'} ↗
                    </button>
                  ) : (
                    <small className="ll-muted">{row.hasMeetingLink ? `Opens 15 min before · ${relativeTime(row.startsAt)}` : 'Joining link to be shared'}</small>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
      {past.length > 0 && (
        <section>
          <h3>Past classes &amp; recordings</h3>
          <div className="ll-class-list">
            {past.map((row) => (
              <article key={row.id} className="ll-class past">
                <div className="ll-class-date">
                  <strong>{new Date(row.startsAt).getDate()}</strong>
                  <span>{new Date(row.startsAt).toLocaleString('en-GB', { month: 'short' })}</span>
                </div>
                <div className="ll-class-main">
                  <h4>{row.title}</h4>
                  <p>
                    {formatDateTime(row.startsAt)} · {fullName(row.host)}
                  </p>
                </div>
                <div className="ll-class-cta">
                  <StatusPill status={row.myAttendance?.status ?? 'NONE'} label={row.myAttendance ? row.myAttendance.status.toLowerCase() : 'not recorded'} />
                  {row.recordingUrl && parseYouTubeVideoId(row.recordingUrl) ? (
                    <button
                      type="button"
                      className="ll-btn"
                      onClick={() => {
                        const material = recordingMaterial(row.recordingUrl!);
                        if (material) setRecording(material);
                        else setRecording({
                          id: '',
                          unitId: null,
                          title: `Recording · ${row.title}`,
                          description: null,
                          body: null,
                          type: 'RECORDED_CLASS',
                          order: 1,
                          url: row.recordingUrl,
                          fileName: null,
                          mimeType: null,
                          fileSize: null,
                          allowDownload: false,
                          youtubeVideoId: parseYouTubeVideoId(row.recordingUrl),
                          publishedAt: null,
                          expiresAt: null,
                          completedAt: null,
                          watch: null,
                        });
                      }}
                    >
                      Watch recording
                    </button>
                  ) : row.recordingUrl ? (
                    <a className="ll-btn" href={row.recordingUrl} target="_blank" rel="noreferrer">
                      Watch recording ↗
                    </a>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
      {recording?.youtubeVideoId && recording.id && (
        <StudentModal label={recording.title} onClose={() => setRecording(null)} className="ll-modal">
          <button className="student-feature-close" type="button" aria-label="Close" onClick={() => setRecording(null)}>
            ×
          </button>
          <span className="ll-kicker">Recorded class</span>
          <h2>{recording.title}</h2>
          <YoutubeLessonPlayer
            materialId={recording.id}
            videoId={recording.youtubeVideoId}
            title={recording.title}
            initialWatch={recording.watch}
            onProgress={(watch, completed) => {
              setRecording((current) =>
                current?.id === recording.id ? { ...current, watch, completedAt: watch.completedAt ?? current.completedAt } : current,
              );
              if (completed) void onChange();
            }}
          />
        </StudentModal>
      )}
      {cancelled.length > 0 && (
        <section>
          <h3>Cancelled</h3>
          <ul className="ll-plain-list">
            {cancelled.map((row) => (
              <li key={row.id}>
                <strong>{row.title}</strong> · {formatDateTime(row.startsAt)}
                {row.cancelReason ? ` — ${row.cancelReason}` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function AssignmentsTab({ data, onChange }: { data: CourseWorkspace; onChange: () => Promise<void> }) {
  const [active, setActive] = useState<WorkspaceAssignment | null>(null);
  if (!data.assignments.length) {
    return <EmptyState title="No assignments yet">Published assignments for this course will appear here.</EmptyState>;
  }
  return (
    <div className="ll-assignment-list">
      {data.assignments.map((row) => (
        <AssignmentCard key={row.id} row={row} courseLabel={data.course.code} onOpen={() => setActive(row)} />
      ))}
      {active && (
        <AssignmentDialog
          assignment={active}
          courseLabel={`${data.course.code} · ${data.course.title}`}
          onClose={() => setActive(null)}
          onSubmitted={async () => {
            await onChange();
          }}
        />
      )}
    </div>
  );
}

function AboutTab({ data }: { data: CourseWorkspace }) {
  return (
    <div className="ll-about">
      <section>
        <h3>About this course</h3>
        <p>{data.course.description || 'Your lecturer will share the course overview in the materials.'}</p>
        <dl className="ll-dl">
          <div>
            <dt>Programme</dt>
            <dd>{data.course.program?.name ?? '—'}</dd>
          </div>
          <div>
            <dt>Credits</dt>
            <dd>{data.course.credits}</dd>
          </div>
          <div>
            <dt>Academic period</dt>
            <dd>{data.enrollment?.academicPeriod?.name ?? data.course.academicPeriod?.name ?? '—'}</dd>
          </div>
          <div>
            <dt>Enrolled</dt>
            <dd>{formatDate(data.enrollment?.enrolledAt)}</dd>
          </div>
        </dl>
      </section>
      <section>
        <h3>Your lecturers</h3>
        <ul className="ll-people">
          {data.course.lecturers.map((row) => (
            <li key={row.lecturer.email ?? row.lecturer.surname}>
              <span className="ll-avatar">{`${row.lecturer.firstName[0] ?? ''}${row.lecturer.surname[0] ?? ''}`}</span>
              <div>
                <strong>{fullName(row.lecturer)}</strong>
                <small>
                  {row.isPrimary ? 'Lead lecturer' : 'Lecturer'}
                  {row.lecturer.email ? ` · ${row.lecturer.email}` : ''}
                </small>
              </div>
            </li>
          ))}
          {!data.course.lecturers.length && <li className="ll-muted">A lecturer will be assigned soon.</li>}
        </ul>
      </section>
    </div>
  );
}

// ------------------------------------------------------
// Assignments (shared by Learning Space and Assessments)
// ------------------------------------------------------

function submissionState(row: WorkspaceAssignment) {
  const sub = row.mySubmission;
  if (sub && sub.status !== 'DRAFT') {
    if (sub.status === 'PUBLISHED') return { key: 'graded', label: 'Graded', tone: 'PUBLISHED' };
    if (sub.mark !== null && sub.status !== 'CHANGES_REQUESTED') return { key: 'graded', label: 'Marked', tone: 'MARKED' };
    if (sub.status === 'CHANGES_REQUESTED') return { key: 'submitted', label: 'Changes requested', tone: 'CHANGES_REQUESTED' };
    return { key: 'submitted', label: SUBMISSION_STATUS_LABELS[sub.status] === 'Awaiting marking' ? 'Submitted' : 'Being marked', tone: 'SUBMITTED' };
  }
  if (!row.isOpen) return { key: 'missed', label: 'Closed', tone: 'CLOSED' };
  if (row.isOverdue) return { key: 'todo', label: 'Overdue · late allowed', tone: 'LATE' };
  return { key: 'todo', label: sub ? 'Draft saved' : 'To do', tone: 'DRAFT' };
}

type MySubmission = NonNullable<WorkspaceAssignment['mySubmission']>;

/** The lecturer's mark, if the student may see it (the API hides it until marked, and again if marking is sent back). */
function visibleResult(sub: WorkspaceAssignment['mySubmission']) {
  if (!sub || sub.mark === null || sub.status === 'CHANGES_REQUESTED') return null;
  return { mark: sub.mark, feedback: sub.feedback?.trim() || null, final: sub.status === 'PUBLISHED' || !!sub.resultFinal, sub };
}

function scoreTone(percent: number) {
  if (percent >= 70) return 'high';
  if (percent >= 50) return 'mid';
  return 'low';
}

function percentOf(mark: number, total: number) {
  return total > 0 ? Math.round((mark / total) * 100) : 0;
}

function ResultTag({ final }: { final: boolean }) {
  return (
    <span className={`ll-score-tag ${final ? 'final' : 'provisional'}`} title={final ? 'Results have been published.' : 'Your lecturer has marked this. It may still change during moderation.'}>
      {final ? 'Final' : 'Provisional'}
    </span>
  );
}

function markedBy(sub: MySubmission) {
  const who = sub.gradedBy ? fullName(sub.gradedBy) : 'Your lecturer';
  return sub.gradedAt ? `${who} · ${formatDateTime(sub.gradedAt)}` : who;
}

function AssignmentCard({ row, courseLabel, onOpen }: { row: WorkspaceAssignment; courseLabel: string; onOpen: () => void }) {
  const state = submissionState(row);
  const result = visibleResult(row.mySubmission);
  const percent = result ? percentOf(result.mark, row.totalMarks) : 0;
  return (
    <article className="student-assessment-card">
      <div className="student-assessment-card-top">
        <span className="student-assessment-type">{courseLabel}</span>
        <StatusPill status={state.tone} label={state.label} />
      </div>
      <h3>{row.title}</h3>
      <p>
        Due {formatDateTime(row.deadline)} · {row.totalMarks} marks
      </p>
      {result && (
        <div className={`ll-card-score ${scoreTone(percent)}`}>
          <div className="ll-card-score-row">
            <strong>
              {result.mark}
              <small> / {row.totalMarks}</small>
            </strong>
            <span className="ll-card-score-pct">{percent}%</span>
            <ResultTag final={result.final} />
          </div>
          <div className="ll-score-bar" aria-hidden>
            <span style={{ width: `${Math.min(percent, 100)}%` }} />
          </div>
          {result.feedback ? (
            <blockquote className="ll-card-comment">
              <p>“{result.feedback}”</p>
              <cite>— {row.mySubmission?.gradedBy ? fullName(row.mySubmission.gradedBy) : 'Your lecturer'}</cite>
            </blockquote>
          ) : (
            <p className="ll-card-comment-empty">No comments from your lecturer.</p>
          )}
        </div>
      )}
      <button className="student-assessment-action" onClick={onOpen}>
        {state.key === 'todo' ? 'Open & submit' : result ? 'View score & comments' : 'View details'} →
      </button>
    </article>
  );
}

function ResultPanel({ sub, totalMarks }: { sub: MySubmission; totalMarks: number }) {
  const result = visibleResult(sub);
  if (!result) return null;
  const percent = percentOf(result.mark, totalMarks);
  return (
    <section className={`ll-result-panel ${scoreTone(percent)}`} aria-label="Your result">
      <div className="ll-result-score">
        <div className="ll-result-ring" style={{ ['--pct' as string]: `${Math.min(percent, 100)}` }}>
          <span>{percent}%</span>
        </div>
        <div>
          <span className="ll-result-label">Your score</span>
          <strong>
            {result.mark} <small>/ {totalMarks} marks</small>
          </strong>
          <div className="ll-result-meta">
            <ResultTag final={result.final} />
            <span>Marked by {markedBy(sub)}</span>
          </div>
        </div>
      </div>
      <div className="ll-result-comments">
        <h3>Lecturer’s comments</h3>
        {result.feedback ? <p>{result.feedback}</p> : <p className="ll-muted">Your lecturer didn’t leave written comments.</p>}
      </div>
      {!result.final && (
        <p className="ll-result-note">This score is provisional until results are published. It can still change during moderation.</p>
      )}
    </section>
  );
}

const EDITABLE = ['DRAFT', 'SUBMITTED', 'AWAITING_MARKING', 'CHANGES_REQUESTED'];

function AssignmentDialog({
  assignment,
  courseLabel,
  onClose,
  onSubmitted,
}: {
  assignment: WorkspaceAssignment;
  courseLabel: string;
  onClose: () => void;
  onSubmitted: () => Promise<void>;
}) {
  const action = useAction();
  const [file, setFile] = useState<File | null>(null);
  const [ack, setAck] = useState(false);
  const sub = assignment.mySubmission;
  const canSubmit = assignment.isOpen && (!sub || EDITABLE.includes(sub.status));
  const needsFile = assignment.submissionFormat === 'FILE';
  const allowsText = assignment.submissionFormat !== 'FILE';
  const allowsFile = assignment.submissionFormat !== 'TEXT';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const draft = submitter?.value === 'draft';
    const answerText = String(new FormData(event.currentTarget).get('answerText') || '').trim();
    if (!draft && needsFile && !file && !sub?.attachmentUrl) {
      action.setError('Attach your assignment file before submitting.');
      return;
    }
    if (!draft && !answerText && !file && !sub?.attachmentUrl) {
      action.setError('Write a response or attach a file before submitting.');
      return;
    }
    const ok = await action.run(
      () => submitAssignment(assignment.id, { answerText: answerText || undefined, file, draft }),
      draft ? 'Draft saved.' : 'Submitted! Your lecturer will review your work.',
    );
    if (ok) {
      setFile(null);
      await onSubmitted();
      if (!draft) window.setTimeout(onClose, 900);
    }
  }

  return (
    <StudentModal label={assignment.title} onClose={onClose} className="student-assessment-dialog">
      <div className="student-assessment-dialog-header">
        <strong>{assignment.title}</strong>
        <button className="student-feature-close" aria-label="Close" onClick={onClose}>
          ×
        </button>
      </div>
      <div className="student-assessment-dialog-content">
        <span className="student-assessment-detail-badge">Assignment</span>
        <h2>{assignment.title}</h2>
        <p className="student-assessment-detail-course">{courseLabel}</p>
        {sub && <ResultPanel sub={sub} totalMarks={assignment.totalMarks} />}
        <section className="student-assessment-instructions">
          <h3>Instructions</h3>
          <div className="ll-lesson-body">{assignment.instructions}</div>
          <dl>
            <div>
              <dt>Deadline</dt>
              <dd>
                {formatDateTime(assignment.deadline)} ({relativeTime(assignment.deadline)})
              </dd>
            </div>
            <div>
              <dt>Total marks</dt>
              <dd>{assignment.totalMarks}</dd>
            </div>
            <div>
              <dt>Submission</dt>
              <dd>{needsFile ? 'File upload' : assignment.submissionFormat === 'TEXT' ? 'Written response' : 'Written response and/or file'}</dd>
            </div>
          </dl>
          {assignment.attachmentUrl && (
            <ResourceButton url={assignment.attachmentUrl} fileName={assignment.attachmentName} className="ll-btn">
              Open assignment brief ↗
            </ResourceButton>
          )}
        </section>

        {sub && sub.status !== 'DRAFT' && (
          <div className="student-assessment-feedback" role="status">
            <h3>Your submission · {SUBMISSION_STATUS_LABELS[sub.status]}</h3>
            <p>
              Submitted {formatDateTime(sub.submittedAt)}
              {sub.isLate ? ' (late)' : ''}
            </p>
            {sub.answerText && <div className="ll-lesson-body">{sub.answerText}</div>}
            {sub.attachmentUrl && (
              <ResourceButton url={sub.attachmentUrl} fileName={sub.attachmentName} className="ll-btn">
                {sub.attachmentName ?? 'Submitted file'} ↗
              </ResourceButton>
            )}
            {!visibleResult(sub) && (
              <p className="ll-muted">
                {sub.status === 'CHANGES_REQUESTED'
                  ? 'Your marking is being reviewed again. Your score and comments will show here once it is re-marked.'
                  : 'Your score and your lecturer’s comments will show here once your work is marked.'}
              </p>
            )}
          </div>
        )}

        <Banner notice={action.notice} error={action.error} />

        {canSubmit ? (
          <form className="student-assessment-submit-form" onSubmit={submit}>
            <h3>{sub && sub.status !== 'DRAFT' ? 'Update your submission' : 'Your work'}</h3>
            {allowsText && (
              <label>
                Written response
                <textarea name="answerText" rows={8} defaultValue={sub?.answerText ?? ''} placeholder="Write your answer here…" />
              </label>
            )}
            {allowsFile && (
              <FileDrop
                label={needsFile ? 'Upload your assignment' : 'Attach a file (optional)'}
                hint="PDF, Word, PowerPoint or images"
                accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.jpg,.png"
                file={file}
                onFile={setFile}
                currentName={sub?.attachmentName}
              />
            )}
            <label className="student-feature-check">
              <input type="checkbox" required checked={ack} onChange={(event) => setAck(event.target.checked)} /> I confirm that this is my own work.
            </label>
            <div className="flow-actions">
              {allowsText && !file && (!sub || sub.status === 'DRAFT') && (
                <button type="submit" value="draft" className="flow-outline" disabled={action.busy} formNoValidate>
                  Save draft
                </button>
              )}
              <button className="student-assessment-action" value="submit" disabled={!ack || action.busy}>
                {action.busy ? 'Submitting…' : sub && sub.status !== 'DRAFT' ? 'Resubmit' : 'Submit assignment'}
              </button>
            </div>
            {assignment.isOverdue && <small className="ll-warn-text">The deadline has passed; this will be recorded as a late submission.</small>}
          </form>
        ) : !sub || sub.status === 'DRAFT' ? (
          <p className="ll-muted">This assignment is closed for submissions.</p>
        ) : null}
      </div>
    </StudentModal>
  );
}

// ------------------------------------------------------
// Assessments page (assignments across all courses)
// ------------------------------------------------------

type AssessmentFilter = 'todo' | 'submitted' | 'graded' | 'all';

export function LiveStudentAssessments() {
  const loader = useLoader(async () => {
    const courses = uniqueCourses((await listMyCourses()).filter((row) => row.enrollmentStatus === 'ACTIVE'));
    const spaces = await Promise.all(courses.map((row) => getCourseWorkspace(row.course.id)));
    return spaces.flatMap((space) =>
      space.assignments.map((assignment) => ({ assignment, course: `${space.course.code} · ${space.course.title}`, code: space.course.code })),
    );
  });
  const [filter, setFilter] = useState<AssessmentFilter>('todo');
  const [tab, setTab] = useState<'Assignments' | 'Exams' | 'Quizzes'>('Assignments');
  const [active, setActive] = useState<{ assignment: WorkspaceAssignment; course: string } | null>(null);

  const rows = (loader.data ?? []).slice().sort((a, b) => a.assignment.deadline.localeCompare(b.assignment.deadline));
  const keyed = rows.map((row) => ({ ...row, state: submissionState(row.assignment) }));
  const visible = keyed.filter((row) => filter === 'all' || row.state.key === filter);
  const count = (key: string) => keyed.filter((row) => row.state.key === key).length;

  return (
    <div className="workflow-page student-feature-page student-assessments">
      <h1 className="student-assessments-page-title">Assessments</h1>
      <section className="student-assessments-intro">
        <span>YOUR ACADEMIC WORK</span>
        <h2>Prepare. Complete. Achieve.</h2>
        <p>Assignments from all your enrolled courses, with deadlines, submissions and published feedback.</p>
      </section>
      <section className="student-assessments-stats" aria-label="Assessment summary">
        <div>
          <span>To do</span>
          <strong>{count('todo')}</strong>
        </div>
        <div>
          <span>Submitted</span>
          <strong>{count('submitted')}</strong>
        </div>
        <div>
          <span>Graded</span>
          <strong>{count('graded')}</strong>
        </div>
      </section>
      <div className="student-assessments-toolbar">
        <div className="student-assessments-tabs" role="group" aria-label="Assessment type">
          {(['Assignments', 'Exams', 'Quizzes'] as const).map((name) => (
            <button key={name} className={tab === name ? 'active' : ''} aria-pressed={tab === name} onClick={() => setTab(name)}>
              {name}
            </button>
          ))}
        </div>
        {tab === 'Assignments' && (
          <div className="student-assessments-tabs" role="group" aria-label="Assignment status">
            {(
              [
                ['todo', 'To do'],
                ['submitted', 'Submitted'],
                ['graded', 'Graded'],
                ['all', 'All'],
              ] as [AssessmentFilter, string][]
            ).map(([value, label]) => (
              <button key={value} className={filter === value ? 'active' : ''} aria-pressed={filter === value} onClick={() => setFilter(value)}>
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
      <Banner error={loader.error} />
      {tab !== 'Assignments' ? (
        <section className="student-assessments-empty">
          <div aria-hidden="true">{tab === 'Quizzes' ? '?' : '▤'}</div>
          <h2>No {tab.toLowerCase()} published yet</h2>
          <p>Online {tab.toLowerCase()} will appear here when your lecturers publish them.</p>
        </section>
      ) : loader.loading && !loader.data ? (
        <LoadingState label="Loading assignments…" />
      ) : visible.length ? (
        <div className="student-assessments-list">
          {visible.map((row) => (
            <AssignmentCard key={row.assignment.id} row={row.assignment} courseLabel={row.code} onOpen={() => setActive(row)} />
          ))}
        </div>
      ) : (
        <section className="student-assessments-empty">
          <div aria-hidden="true">✓</div>
          <h2>{filter === 'todo' ? 'You are all caught up' : 'Nothing here yet'}</h2>
          <p>{filter === 'todo' ? 'There are no open assignments waiting for you.' : 'Choose another filter to see more assignments.'}</p>
        </section>
      )}
      {active && (
        <AssignmentDialog
          assignment={keyed.find((row) => row.assignment.id === active.assignment.id)?.assignment ?? active.assignment}
          courseLabel={active.course}
          onClose={() => setActive(null)}
          onSubmitted={loader.reload}
        />
      )}
    </div>
  );
}
