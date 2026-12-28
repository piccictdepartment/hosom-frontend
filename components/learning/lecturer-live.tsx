'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LiveLecturerAssessments } from '@/components/assessments/staff-assessments';
import { SchemeCoverage } from '@/components/grading/scheme-coverage';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { portalHref } from '@/lib/demo-data';
import {
  LecturerDialog,
  LecturerHero,
  LecturerNote,
  LecturerStats,
  LecturerTable,
} from '@/components/lecturer/lecturer-pages';
import {
  MATERIAL_TYPE_LABELS,
  SUBMISSION_STATUS_LABELS,
  cancelLiveClass,
  createCourseAssignment,
  createCourseMaterial,
  createCourseUnit,
  createLiveClass,
  deleteAssignment,
  deleteLiveClass,
  deleteMaterial,
  formatDate,
  formatDateTime,
  fromLocalInput,
  fullName,
  getAttendanceSheet,
  gradeSubmission,
  initials,
  isStoredFile,
  listAssignments,
  listCourseMaterials,
  courseInPeriod,
  coursePeriodLabel,
  coursePeriods,
  listCourseOfferings,
  listCourseUnits,
  listLiveClasses,
  listMyStudents,
  listMySubmissionsInbox,
  relativeTime,
  saveAttendanceSheet,
  setAssignmentStatus,
  setMaterialStatus,
  setSubmissionStatus,
  toLocalInput,
  updateAssignment,
  updateLiveClass,
  updateMaterial,
  uploadAssignmentAttachment,
  uploadMaterialFile,
  uploadMaterialThumbnail,
  fetchProtectedFile,
  type Assignment,
  type AttendanceSheet,
  type AttendanceStatus,
  type CourseOffering,
  type LiveClass,
  type LivePhase,
  type Material,
  type MaterialType,
  type RosterStudent,
  type Submission,
  type SubmissionFormat,
  type SubmissionStatus,
} from '@/lib/learning-api';
import {
  Banner,
  EmptyState,
  LoadingState,
  ResourceButton,
  StatusPill,
  phaseLabel,
  useAction,
  useLoader,
  useStoredValue,
} from './shared';
import { FileDrop } from '@/components/uploads/file-drop';
import { MaterialPreview, MaterialThumb } from './material-thumb';
import { YoutubePreview } from './youtube-player';
import { parseYouTubeVideoId, youtubeThumbnailUrl } from '@/lib/youtube';
import { createThumbnail, previewKind } from '@/lib/thumbnails';

// ------------------------------------------------------
// Shared lecturer state
// ------------------------------------------------------

const COURSE_KEY = 'hosom:lecturer-course';
const MEDIA_COURSE_KEY = 'hosom:media-course';

function rememberCourse(courseId: string, key = COURSE_KEY) {
  if (typeof window !== 'undefined') window.sessionStorage.setItem(key, courseId);
}

/** Assigned courses for lecturers, or every course for media, with a remembered current course. */
function useMyCourses(options: { allCourses?: boolean; storageKey?: string } = {}) {
  const allCourses = Boolean(options.allCourses);
  const storageKey = options.storageKey ?? COURSE_KEY;
  const loader = useLoader(
    () => listCourseOfferings(allCourses ? {} : { mine: true }),
    [allCourses],
  );
  const stored = useStoredValue(storageKey);
  const [picked, setPicked] = useState('');
  const courses = useMemo(() => loader.data ?? [], [loader.data]);

  // Explicit choice → remembered course from another page → first assigned course.
  const courseId =
    courses.find((course) => course.id === picked)?.id ??
    courses.find((course) => course.id === stored)?.id ??
    courses[0]?.id ??
    '';

  const setCourseId = (value: string) => {
    setPicked(value);
    if (value) rememberCourse(value, storageKey);
  };

  return {
    ...loader,
    courses,
    courseId,
    setCourseId,
    hasStoredCourse: Boolean(stored),
    course: courses.find((course) => course.id === courseId),
  };
}

function CourseSelect({
  courses,
  value,
  onChange,
  allowAll = false,
  label = 'Course',
}: {
  courses: CourseOffering[];
  value: string;
  onChange: (value: string) => void;
  allowAll?: boolean;
  label?: string;
}) {
  return (
    <label className="ll-field">
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {allowAll && <option value="">All my courses</option>}
        {courses.map((course) => (
          <option key={course.id} value={course.id}>
            {course.code} · {course.title}
          </option>
        ))}
      </select>
    </label>
  );
}

function NoCourses() {
  return (
    <EmptyState title="No courses assigned yet">
      The Head of Programs assigns course offerings to lecturers. Once a course is assigned to you it appears here
      with its enrolled students, materials, classes and assessments.
    </EmptyState>
  );
}

// ------------------------------------------------------
// My Courses
// ------------------------------------------------------

export function LiveLecturerCourses() {
  const { courses, loading, error } = useMyCourses();
  const [query, setQuery] = useState('');
  const [period, setPeriod] = useState('');

  const periods = useMemo(
    () => [...new Map(courses.flatMap((course) => coursePeriods(course)).map((item) => [item.id, item])).values()],
    [courses],
  );
  const visible = courses.filter(
    (course) =>
      courseInPeriod(course, period) &&
      `${course.code} ${course.title} ${course.program?.name ?? ''}`.toLowerCase().includes(query.toLowerCase()),
  );
  const students = courses.reduce((sum, course) => sum + course._count.enrollments, 0);

  return (
    <div className="lp-page">
      <h1>My Courses</h1>
      <LecturerHero
        eyebrow="COURSE DELIVERY"
        title="Your courses. Your teaching impact."
        copy="Course offerings assigned to you by the Head of Programs, with their students and teaching activity."
      />
      <LecturerStats
        items={[
          ['Assigned courses', courses.length],
          ['Enrolled students', students],
          ['Published resources', courses.reduce((sum, course) => sum + course._count.materials, 0)],
          ['Assignments', courses.reduce((sum, course) => sum + course._count.assignments, 0)],
        ]}
      />
      <Banner error={error} />
      <div className="lp-list-toolbar">
        <div className="ll-toolbar-fields">
          <label className="ll-field">
            Academic period
            <select value={period} onChange={(event) => setPeriod(event.target.value)}>
              <option value="">All periods</option>
              {periods.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <input
          type="search"
          aria-label="Search my courses"
          placeholder="Search code, title or programme"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {loading ? (
        <LoadingState label="Loading your courses…" />
      ) : !courses.length ? (
        <NoCourses />
      ) : (
        <div className="ll-course-grid">
          {visible.map((course) => {
            const me = course.lecturers.find((row) => row.isPrimary);
            return (
              <article className="ll-course-card" key={course.id}>
                <div className="ll-course-cover">
                  <span>{course.code}</span>
                  <strong aria-hidden="true">{course.title.split(' ').map((w) => w[0]).join('').slice(0, 2)}</strong>
                </div>
                <div className="ll-course-body">
                  <div className="ll-row-between">
                    <StatusPill status={course.status} />
                    <small>{coursePeriodLabel(course)}</small>
                  </div>
                  <h3>{course.title}</h3>
                  <p>{course.program?.name ?? 'General course'} · {course.credits} credits</p>
                  <dl className="ll-mini-stats">
                    <div>
                      <dt>Students</dt>
                      <dd>{course._count.enrollments}</dd>
                    </div>
                    <div>
                      <dt>Materials</dt>
                      <dd>{course._count.materials}</dd>
                    </div>
                    <div>
                      <dt>Assignments</dt>
                      <dd>{course._count.assignments}</dd>
                    </div>
                  </dl>
                  <small className="ll-muted">Lead lecturer: {me ? fullName(me.lecturer) : '—'}</small>
                  <Link className="lp-primary" href={courseHref(course.id)} onClick={() => rememberCourse(course.id)}>
                    Open course →
                  </Link>
                </div>
              </article>
            );
          })}
          {!visible.length && <EmptyState title="No matching courses">Adjust the period or search.</EmptyState>}
        </div>
      )}
      <LecturerNote title="Course assignments">
        Course offerings are assigned by the Head of Programs. Contact the academic office if a course is missing.
      </LecturerNote>
    </div>
  );
}

// ------------------------------------------------------
// Course workspace (one page per course, with tabs)
// ------------------------------------------------------

/** Lets a lecturer tool render inside a course page, locked to that course. */
type CourseScope = { scope?: string };

const COURSE_TABS = [
  { slug: 'materials', label: 'Materials', icon: '▤' },
  { slug: 'live-classes', label: 'Live Classes', icon: '◉' },
  { slug: 'assignments', label: 'Assignments', icon: '✎' },
  { slug: 'quizzes', label: 'Quizzes & Exams', icon: '✓' },
  { slug: 'submissions', label: 'Submissions', icon: '⇪' },
  { slug: 'students', label: 'Enrolled Students', icon: '☺' },
] as const;

export type CourseTab = (typeof COURSE_TABS)[number]['slug'];

export function courseHref(courseId: string, tab?: CourseTab) {
  const base = `${portalHref('lecturer', 'My Courses')}/${encodeURIComponent(courseId)}`;
  return tab && tab !== 'materials' ? `${base}?tab=${tab}` : base;
}

function TabIntro({ title, copy, children }: { title: string; copy: string; children?: React.ReactNode }) {
  return (
    <div className="ll-tab-intro">
      <div>
        <h2>{title}</h2>
        <p>{copy}</p>
      </div>
      {children && <div className="ll-tab-intro-actions">{children}</div>}
    </div>
  );
}

const AWAITING: SubmissionStatus[] = ['SUBMITTED', 'AWAITING_MARKING'];

export function LiveLecturerCourseWorkspace({ courseId, tab }: { courseId: string; tab: CourseTab }) {
  const router = useRouter();
  const my = useMyCourses();
  const classes = useLoader(() => listLiveClasses());
  const inbox = useLoader(() => listMySubmissionsInbox());
  const course = my.courses.find((item) => item.id === courseId);

  // Other lecturer pages open on the course the lecturer last worked in.
  useEffect(() => rememberCourse(courseId), [courseId]);

  const courseClasses = (classes.data ?? []).filter((row) => row.courseId === courseId);
  const live = courseClasses.find((row) => row.phase === 'LIVE');
  const next = courseClasses
    .filter((row) => row.phase === 'UPCOMING')
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
  const toMark = (inbox.data ?? []).filter((row) => row.assignment?.course?.id === courseId && AWAITING.includes(row.status)).length;

  if (my.loading) return <LoadingState label="Opening course…" />;
  if (!course) {
    return (
      <div className="lp-page">
        <Link className="ll-back" href={portalHref('lecturer', 'My Courses')}>
          ← My courses
        </Link>
        <Banner error={my.error} />
        <EmptyState title="Course not found">
          This course isn&apos;t assigned to you, or it no longer exists. Pick one of your courses from My Courses.
        </EmptyState>
      </div>
    );
  }

  const counts: Record<CourseTab, number | null> = {
    materials: course._count.materials,
    'live-classes': classes.data ? courseClasses.filter((row) => row.phase === 'LIVE' || row.phase === 'UPCOMING').length : null,
    assignments: course._count.assignments,
    quizzes: null,
    submissions: inbox.data ? toMark : null,
    students: course._count.enrollments,
  };
  const lead = course.lecturers.find((row) => row.isPrimary) ?? course.lecturers[0];
  const monogram = course.title.split(' ').map((word) => word[0]).join('').slice(0, 2);

  return (
    <div className="lp-page ll-course-page">
      <nav className="ll-crumbs" aria-label="Breadcrumb">
        <Link href={portalHref('lecturer', 'My Courses')}>My Courses</Link>
        <span aria-hidden="true">/</span>
        <strong>{course.code}</strong>
        {my.courses.length > 1 && (
          <select
            aria-label="Switch course"
            value={course.id}
            onChange={(event) => router.push(courseHref(event.target.value, tab))}
          >
            {my.courses.map((item) => (
              <option key={item.id} value={item.id}>
                {item.code} · {item.title}
              </option>
            ))}
          </select>
        )}
      </nav>

      <header className="ll-course-hero">
        <div className="ll-course-hero-main">
          <div className="ll-course-badges">
            <span className="ll-course-code">{course.code}</span>
            <StatusPill status={course.status} />
            <span className="ll-course-chip">{coursePeriodLabel(course, 'No academic period')}</span>
          </div>
          <h1>{course.title}</h1>
          <p>
            {course.program?.name ?? 'General course'} · {course.credits} credit{course.credits === 1 ? '' : 's'}
          </p>
          {course.description && <p className="ll-course-desc">{course.description}</p>}
          <div className="ll-course-team">
            <div className="ll-avatars" aria-hidden="true">
              {course.lecturers.slice(0, 4).map((row) => (
                <span key={row.id} title={fullName(row.lecturer)}>
                  {initials(row.lecturer)}
                </span>
              ))}
            </div>
            <small>
              {lead ? `Led by ${fullName(lead.lecturer)}` : 'No lead lecturer'}
              {course.lecturers.length > 1 ? ` · ${course.lecturers.length - 1} co-lecturer${course.lecturers.length > 2 ? 's' : ''}` : ''}
            </small>
          </div>
        </div>
        <aside className={`ll-course-pulse${live ? ' is-live' : ''}`}>
          {live ? (
            <>
              <span className="ll-pulse-label">
                <i aria-hidden="true" /> Live now
              </span>
              <strong>{live.title}</strong>
              <small>{live.platform}</small>
              <Link className="ll-pulse-link" href={courseHref(course.id, 'live-classes')}>
                Go to class →
              </Link>
            </>
          ) : next ? (
            <>
              <span className="ll-pulse-label">Next class</span>
              <strong>{next.title}</strong>
              <small>
                {formatDateTime(next.startsAt)} · {relativeTime(next.startsAt)}
              </small>
              <Link className="ll-pulse-link" href={courseHref(course.id, 'live-classes')}>
                View schedule →
              </Link>
            </>
          ) : (
            <>
              <span className="ll-pulse-label">Next class</span>
              <strong>Nothing scheduled</strong>
              <small>Plan the next session so students can prepare.</small>
              <Link className="ll-pulse-link" href={courseHref(course.id, 'live-classes')}>
                Schedule one →
              </Link>
            </>
          )}
          <span className="ll-course-monogram" aria-hidden="true">
            {monogram}
          </span>
        </aside>
      </header>

      <dl className="ll-course-metrics">
        {[
          ['Students', course._count.enrollments, 'students'],
          ['Resources', course._count.materials, 'materials'],
          ['Assignments', course._count.assignments, 'assignments'],
          ['Awaiting marking', inbox.data ? toMark : '…', 'submissions'],
        ].map(([label, value, target]) => (
          <Link key={label} href={courseHref(course.id, target as CourseTab)} className={tab === target ? 'active' : ''}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </Link>
        ))}
      </dl>

      <div className="ll-course-tabs" role="tablist" aria-label={`${course.code} workspace`}>
        {COURSE_TABS.map((item) => (
          <Link
            key={item.slug}
            href={courseHref(course.id, item.slug)}
            role="tab"
            aria-selected={tab === item.slug}
            className={tab === item.slug ? 'active' : ''}
            scroll={false}
            replace
          >
            <span aria-hidden="true">{item.icon}</span>
            {item.label}
            {counts[item.slug] !== null && counts[item.slug]! > 0 && <em>{counts[item.slug]}</em>}
          </Link>
        ))}
      </div>

      <section className="ll-course-panel" role="tabpanel" aria-label={COURSE_TABS.find((item) => item.slug === tab)?.label}>
        {tab === 'materials' && <LiveLecturerMaterials key={course.id} scope={course.id} />}
        {tab === 'live-classes' && <LiveLecturerLiveClasses key={course.id} scope={course.id} />}
        {tab === 'assignments' && (
          <>
            <SchemeCoverage courseId={course.id} />
            <LiveLecturerAssignments key={course.id} scope={course.id} />
          </>
        )}
        {tab === 'quizzes' && (
          <>
            <SchemeCoverage courseId={course.id} />
            <LiveLecturerAssessments key={course.id} scope={course.id} />
          </>
        )}
        {tab === 'submissions' && <LiveLecturerMarking key={course.id} section="Submissions" scope={course.id} />}
        {tab === 'students' && <LiveLecturerStudents key={course.id} scope={course.id} />}
      </section>
    </div>
  );
}

// ------------------------------------------------------
// Materials (course studio)
// ------------------------------------------------------

const MATERIAL_TYPES = Object.entries(MATERIAL_TYPE_LABELS) as [MaterialType, string][];
const isVideo = (type: MaterialType) => type === 'VIDEO_LECTURE' || type === 'RECORDED_CLASS';
const isAudio = (type: MaterialType) => type === 'AUDIO_RESOURCE';

/** Makes the student-facing preview (video frame / first PDF page) and stores it. False if none could be made. */
async function attachPreview(materialId: string, file: Blob, name: string | null) {
  const thumbnail = await createThumbnail(file, name);
  if (!thumbnail) return false;
  await uploadMaterialThumbnail(materialId, thumbnail.image, { ...thumbnail, name });
  return true;
}

/** Stored videos and PDFs that were uploaded before previews existed (or whose preview failed). */
const needsPreview = (row: Material) =>
  !row.thumbnailKey && isStoredFile(row.url) && Boolean(previewKind({ name: row.fileName, type: row.mimeType }));

export function LiveLecturerMaterials({
  scope,
  audience = 'lecturer',
  heading = 'Materials',
}: CourseScope & { audience?: 'lecturer' | 'media'; heading?: string } = {}) {
  const media = audience === 'media';
  const my = useMyCourses(media ? { allCourses: true, storageKey: MEDIA_COURSE_KEY } : undefined);
  const courseId = scope ?? my.courseId;
  const materials = useLoader(() => (courseId ? listCourseMaterials(courseId) : Promise.resolve([])), [courseId]);
  const units = useLoader(() => (courseId ? listCourseUnits(courseId) : Promise.resolve([])), [courseId]);
  const action = useAction();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState<Partial<Material> | null>(null);
  const [upload, setUpload] = useState<File | null>(null);
  const [urlDraft, setUrlDraft] = useState('');
  const [typeDraft, setTypeDraft] = useState<MaterialType>('LECTURE_NOTES');
  const [addingUnit, setAddingUnit] = useState(false);
  const [preview, setPreview] = useState<Material | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Material | null>(null);
  const [previewing, setPreviewing] = useState('');

  const rows = (materials.data ?? []).slice().sort((a, b) => a.order - b.order);
  const unitList = (units.data ?? []).slice().sort((a, b) => a.order - b.order);
  const visible = rows.filter(
    (row) =>
      (!status || row.status === status) &&
      `${row.title} ${MATERIAL_TYPE_LABELS[row.type]} ${row.description ?? ''}`.toLowerCase().includes(query.toLowerCase()),
  );
  const unitTitle = (unitId: string | null) => unitList.find((unit) => unit.id === unitId)?.title ?? 'General course resource';

  async function saveMaterial(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!courseId || !editing) return;
    const form = new FormData(event.currentTarget);
    const url = String(form.get('url') || '').trim();
    const youtubeId = parseYouTubeVideoId(url);
    if (url && !url.startsWith('https://')) {
      action.setError('Resource links must start with https://');
      return;
    }
    if (url && typeDraft === 'VIDEO_LECTURE' && !youtubeId) {
      action.setError('Video lectures are hosted on YouTube. Paste a YouTube lesson link.');
      return;
    }
    if (upload?.type.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(upload?.name ?? '')) {
      action.setError('Lecture videos stay on YouTube. Upload documents, slides or audio, and paste a YouTube link for video lessons.');
      return;
    }
    if (upload && upload.size > 100 * 1024 * 1024) {
      action.setError('Choose a file smaller than 100 MB.');
      return;
    }
    const input = {
      title: String(form.get('title') || '').trim(),
      type: youtubeId ? (typeDraft === 'RECORDED_CLASS' ? 'RECORDED_CLASS' : 'VIDEO_LECTURE') : typeDraft,
      unitId: String(form.get('unitId') || '') || null,
      order: Number(form.get('order')) || rows.length + 1,
      description: String(form.get('description') || '').trim() || null,
      body: String(form.get('body') || '').trim() || null,
      // Keep a stored file's URL unless a new external link is typed.
      ...(url || !isStoredFile(editing.url) ? { url: url || null } : {}),
      allowDownload: youtubeId ? false : form.get('allowDownload') === 'on',
      approvedExternal: form.get('approvedExternal') === 'on',
    };
    let previewNote = '';
    const ok = await action.run(async () => {
      const saved = editing.id ? await updateMaterial(editing.id, input) : await createCourseMaterial(courseId, input);
      // If the upload fails, a retry updates this resource instead of creating a second one.
      if (!editing.id) setEditing((current) => (current ? { ...current, id: saved.id } : current));
      if (upload) {
        await uploadMaterialFile(saved.id, upload);
        if (previewKind(upload)) {
          // The preview is a nice-to-have: the resource is saved even if it cannot be made.
          try {
            previewNote = (await attachPreview(saved.id, upload, upload.name))
              ? ' Students will see a preview of it.'
              : ' A preview could not be made from this file in your browser.';
          } catch {
            previewNote = ' The preview could not be saved; use “Make preview” to try again.';
          }
        }
      }
    }, editing.id ? 'Resource updated.' : 'Resource draft saved. Publish it when ready for students.');
    if (ok && previewNote) action.setNotice((editing.id ? 'Resource updated.' : 'Resource draft saved. Publish it when ready for students.') + previewNote);
    if (ok) {
      setEditing(null);
      setUpload(null);
      void materials.reload();
    }
  }

  async function makePreview(row: Material) {
    if (!row.url) return;
    setPreviewing(row.id);
    const ok = await action.run(async () => {
      const objectUrl = await fetchProtectedFile(row.url!);
      try {
        const file = await (await fetch(objectUrl)).blob();
        if (!(await attachPreview(row.id, file, row.fileName))) {
          throw new Error('Your browser could not read a preview from this file (the format may not be supported).');
        }
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    }, `Preview added to “${row.title}”.`);
    setPreviewing('');
    if (ok) void materials.reload();
  }

  async function saveUnit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!courseId) return;
    const form = new FormData(event.currentTarget);
    const ok = await action.run(
      () =>
        createCourseUnit(courseId, {
          title: String(form.get('title') || '').trim(),
          description: String(form.get('description') || '').trim() || null,
          order: Number(form.get('order')) || unitList.length + 1,
        }),
      'Course unit added.',
    );
    if (ok) {
      setAddingUnit(false);
      void units.reload();
    }
  }

  async function toggleStatus(row: Material) {
    const next = row.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
    const ok = await action.run(
      () => setMaterialStatus(row.id, next),
      next === 'PUBLISHED' ? 'Published. Enrolled students can now see this resource.' : 'Returned to draft and hidden from students.',
    );
    if (ok) void materials.reload();
  }

  return (
    <div className={scope ? 'll-tab-body' : 'lp-page'}>
      {!scope && <h1>{heading}</h1>}
      {!scope && <section className="lm-hero">
        <div>
          <span>{media ? 'MEDIA / COURSE RESOURCES' : 'LECTURER / COURSE STUDIO'}</span>
          <h2>{media ? 'Add learning materials to every course.' : 'Give every lesson the right resources.'}</h2>
          <p>
            {media
              ? 'Choose a course, upload files or YouTube lessons, organise units and publish resources for enrolled students.'
              : 'Upload files, organise units and publish a clear learning path for enrolled students.'}
          </p>
        </div>
        {my.courses.length > 0 && (
          <CourseSelect
            courses={my.courses}
            value={courseId}
            onChange={my.setCourseId}
            label={media ? 'Course' : 'Assigned course'}
          />
        )}
      </section>}
      {my.loading ? (
        <LoadingState label="Loading courses…" />
      ) : my.error ? (
        <Banner error={my.error} />
      ) : !my.courses.length ? (
        media ? (
          <EmptyState title="No courses available yet">
            Courses appear here once they are set up. Then you can add and publish materials for enrolled students.
          </EmptyState>
        ) : (
          <NoCourses />
        )
      ) : (
        <>
          <LecturerStats
            items={[
              ['Course units', unitList.length],
              ['Published resources', rows.filter((row) => row.status === 'PUBLISHED').length],
              ['Drafts', rows.filter((row) => row.status === 'DRAFT').length],
            ]}
          />
          <Banner notice={action.notice} error={action.error || materials.error} onClear={() => { action.setNotice(''); action.setError(''); }} />
          <div className="lp-actions">
            <button
              type="button"
              className="lp-primary"
              onClick={() => {
                setEditing({ type: 'LECTURE_NOTES', unitId: unitList[0]?.id ?? null, order: rows.length + 1, allowDownload: true });
                setUpload(null);
                setUrlDraft('');
                setTypeDraft('LECTURE_NOTES');
              }}
            >
              + Add resource
            </button>
            <button type="button" className="lp-outline" onClick={() => setAddingUnit(true)}>
              + Add course unit
            </button>
          </div>
          <section className="lp-panel">
            <div className="lp-panel-heading">
              <h2>Course resources</h2>
              <span>{rows.length} resources</span>
            </div>
            <div className="lm-filterbar">
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label="Search teaching resources"
                placeholder="Search title or resource type"
              />
              <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Publication status">
                <option value="">All statuses</option>
                <option value="DRAFT">Draft</option>
                <option value="PUBLISHED">Published</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>
            {materials.loading ? (
              <LoadingState />
            ) : visible.length ? (
              <div className="lm-list">
                {visible.map((row) => (
                  <article className="lm-row" key={row.id}>
                    {row.youtubeVideoId || row.thumbnailKey || previewKind({ name: row.fileName, type: row.mimeType }) ? (
                      <MaterialThumb material={row} onClick={() => setPreview(row)} />
                    ) : (
                      <span className={`lm-icon ${isVideo(row.type) ? 'video' : isAudio(row.type) ? 'audio' : row.type === 'ONLINE_RESOURCE' ? 'link' : ''}`} aria-hidden="true">
                        {isVideo(row.type) ? '▷' : isAudio(row.type) ? '♫' : row.type === 'LESSON' ? '▤' : '▧'}
                      </span>
                    )}
                    <div className="lm-row-title">
                      <h3>{row.title}</h3>
                      {row.expiresAt && (
                        <small className="lm-expiry">
                          {new Date(row.expiresAt) < new Date() ? 'Expired for students' : `Visible until ${formatDate(row.expiresAt)}`}
                        </small>
                      )}
                      <small>
                        {MATERIAL_TYPE_LABELS[row.type]} · {unitTitle(row.unitId)}
                        {row.fileName ? ` · ${row.fileName}` : ''}
                      </small>
                    </div>
                    <StatusPill status={row.status} />
                    <div className="lm-row-actions">
                      <button type="button" onClick={() => setPreview(row)}>
                        Preview
                      </button>
                      {needsPreview(row) && (
                        <button type="button" disabled={action.busy} onClick={() => makePreview(row)} title="Make the thumbnail students see for this file">
                          {previewing === row.id ? 'Making preview…' : 'Make preview'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(row);
                          setUpload(null);
                          setUrlDraft(isStoredFile(row.url) ? '' : row.url ?? '');
                          setTypeDraft(row.type);
                        }}
                      >
                        Edit
                      </button>
                      <button type="button" className="lm-outline" disabled={action.busy} onClick={() => toggleStatus(row)}>
                        {row.status === 'PUBLISHED' ? 'Return to draft' : 'Publish'}
                      </button>
                      <button type="button" className="ll-danger-link" onClick={() => setConfirmDelete(row)}>
                        Delete
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState title={rows.length ? 'No matching resources' : 'No resources yet'}>
                {rows.length ? 'Adjust your filters.' : 'Add lesson notes, upload a file or link a resource to get started.'}
              </EmptyState>
            )}
          </section>
          <p className="lm-demo-note">Recorded classes stay visible to students for seven days after publication.</p>
        </>
      )}

      {addingUnit && (
        <LecturerDialog label="Add course unit" onClose={() => setAddingUnit(false)}>
          <h2>New course unit</h2>
          <form className="lp-form" onSubmit={saveUnit}>
            <div className="lp-form-grid">
              <label>
                Unit title
                <input required maxLength={160} name="title" placeholder="Unit 3 · Practical ministry" />
              </label>
              <label>
                Display order
                <input required min={1} type="number" name="order" defaultValue={unitList.length + 1} />
              </label>
            </div>
            <label>
              Learning objectives / description
              <textarea name="description" rows={3} />
            </label>
            <div className="lp-actions">
              <button type="submit" className="lp-primary" disabled={action.busy}>
                Save unit
              </button>
              <button type="button" className="lp-outline" onClick={() => setAddingUnit(false)}>
                Cancel
              </button>
            </div>
          </form>
        </LecturerDialog>
      )}

      {editing && (
        <LecturerDialog label={editing.id ? 'Edit resource' : 'Add learning resource'} onClose={() => setEditing(null)} wide>
          <h2>{editing.id ? 'Edit resource' : 'Prepare a learning resource'}</h2>
          <Banner error={action.error} />
          <form className="lp-form" key={editing.id ?? 'new'} onSubmit={saveMaterial}>
            <div className="lp-form-grid">
              <label>
                Resource title
                <input name="title" required maxLength={200} defaultValue={editing.title} />
              </label>
              <label>
                Resource type
                <select
                  name="type"
                  value={typeDraft}
                  onChange={(event) => setTypeDraft(event.target.value as MaterialType)}
                >
                  {MATERIAL_TYPES.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Course unit
                <select name="unitId" defaultValue={editing.unitId ?? ''}>
                  <option value="">General course resource</option>
                  {unitList.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Display order
                <input name="order" type="number" min={1} required defaultValue={editing.order ?? 1} />
              </label>
            </div>
            <label>
              Short description
              <textarea name="description" rows={2} defaultValue={editing.description ?? ''} />
            </label>
            <label>
              Lesson text / study instructions
              <textarea
                name="body"
                rows={6}
                defaultValue={editing.body ?? ''}
                placeholder="Explain the topic, key ideas and practical learning activities."
              />
            </label>
            {typeDraft !== 'VIDEO_LECTURE' && !parseYouTubeVideoId(urlDraft) && (
              <FileDrop
                label="Upload a file"
                hint="PDF, Word, PowerPoint, Excel or MP3 audio. Video lessons use a YouTube link."
                accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.mp3,.png,.jpg,.jpeg,.webp"
                file={upload}
                onFile={setUpload}
                currentName={editing.fileName}
                disabled={action.busy}
              />
            )}
            <label>
              {typeDraft === 'VIDEO_LECTURE' || typeDraft === 'RECORDED_CLASS'
                ? 'YouTube lesson link'
                : 'Or an HTTPS resource link'}
              <input
                name="url"
                type="url"
                value={urlDraft}
                onChange={(event) => {
                  const next = event.target.value;
                  setUrlDraft(next);
                  if (parseYouTubeVideoId(next) && typeDraft !== 'RECORDED_CLASS') setTypeDraft('VIDEO_LECTURE');
                }}
                placeholder={typeDraft === 'VIDEO_LECTURE' ? 'https://www.youtube.com/watch?v=…' : 'https://…'}
              />
              <small>
                {parseYouTubeVideoId(urlDraft)
                  ? 'Students watch this YouTube lesson in HOSOM from start to finish. The video file is not uploaded here.'
                  : 'Paste an unlisted YouTube link for a video lecture. Enable embedding on the YouTube video.'}
              </small>
            </label>
            {parseYouTubeVideoId(urlDraft) && (
              <div className="yt-draft-preview">
                {/* eslint-disable-next-line @next/next/no-img-element -- YouTube thumbnail host */}
                <img src={youtubeThumbnailUrl(parseYouTubeVideoId(urlDraft)!)} alt="" />
                <span>YouTube lesson · progress will be tracked</span>
              </div>
            )}
            {!parseYouTubeVideoId(urlDraft) && (
              <label className="lp-check">
                <input name="allowDownload" type="checkbox" defaultChecked={editing.allowDownload !== false} /> Allow students to
                download this file
              </label>
            )}
            <label className="lp-check">
              <input name="approvedExternal" type="checkbox" defaultChecked={editing.approvedExternal === true} /> I have reviewed
              and approved this external resource
            </label>
            <div className="lp-actions">
              <button type="submit" className="lp-primary" disabled={action.busy}>
                {action.busy ? 'Saving…' : editing.id ? 'Save changes' : 'Save resource draft'}
              </button>
              <button type="button" className="lp-outline" onClick={() => setEditing(null)}>
                Cancel
              </button>
            </div>
          </form>
        </LecturerDialog>
      )}

      {preview && (
        <LecturerDialog label={preview.title} onClose={() => setPreview(null)} wide>
          <span className="lp-kicker">{MATERIAL_TYPE_LABELS[preview.type]}</span>
          <h2>{preview.title}</h2>
          {preview.youtubeVideoId ? (
            <YoutubePreview videoId={preview.youtubeVideoId} title={preview.title} />
          ) : (
            <MaterialPreview key={preview.id} material={preview} />
          )}
          {preview.description && <p>{preview.description}</p>}
          {preview.body && <div className="ll-lesson-body">{preview.body}</div>}
          {preview.url && !preview.youtubeVideoId && (
            <div className="lp-actions">
              {previewKind({ name: preview.fileName, type: preview.mimeType }) !== 'pdf' && (
                <ResourceButton url={preview.url} fileName={preview.fileName} className="lp-primary">
                  Open {preview.fileName ? 'file' : 'resource'} ↗
                </ResourceButton>
              )}
              {isStoredFile(preview.url) && (
                <ResourceButton url={preview.url} fileName={preview.fileName} download>
                  Download
                </ResourceButton>
              )}
            </div>
          )}
          {!preview.url && !preview.body && <p className="lp-muted">No content has been added to this resource yet.</p>}
        </LecturerDialog>
      )}

      {confirmDelete && (
        <LecturerDialog label="Delete resource" onClose={() => setConfirmDelete(null)}>
          <h2>Delete “{confirmDelete.title}”?</h2>
          <p>Students will lose access to this resource and its completion history. This cannot be undone.</p>
          <div className="lp-actions">
            <button
              type="button"
              className="lp-primary ll-danger"
              disabled={action.busy}
              onClick={async () => {
                const ok = await action.run(() => deleteMaterial(confirmDelete.id), 'Resource deleted.');
                if (ok) {
                  setConfirmDelete(null);
                  void materials.reload();
                }
              }}
            >
              Delete resource
            </button>
            <button type="button" className="lp-outline" onClick={() => setConfirmDelete(null)}>
              Keep it
            </button>
          </div>
        </LecturerDialog>
      )}
    </div>
  );
}

// ------------------------------------------------------
// Live classes
// ------------------------------------------------------

const PHASE_TABS: LivePhase[] = ['LIVE', 'UPCOMING', 'PAST', 'DRAFT', 'CANCELLED'];
const PLATFORMS = ['Zoom', 'Google Meet', 'Microsoft Teams', 'Online classroom'];

export function LiveLecturerLiveClasses({ scope }: CourseScope = {}) {
  const my = useMyCourses();
  const classes = useLoader(() => listLiveClasses());
  const action = useAction();
  const [tabChoice, setTab] = useState<LivePhase | null>(null);
  const [courseFilter, setCourse] = useState('');
  const course = scope ?? courseFilter;
  const [query, setQuery] = useState('');
  const [editor, setEditor] = useState<LiveClass | 'new' | null>(null);
  const [cancelling, setCancelling] = useState<LiveClass | null>(null);
  const [register, setRegister] = useState<LiveClass | null>(null);
  const [details, setDetails] = useState<LiveClass | null>(null);

  // Refresh phases every minute so "Live now" stays accurate.
  useEffect(() => {
    const timer = window.setInterval(() => void classes.reload(), 60_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rows = (classes.data ?? []).filter((row) => !scope || row.courseId === scope);
  // Open on "Live now" whenever a class is in session, unless the lecturer picked a tab.
  const tab: LivePhase = tabChoice ?? (rows.some((row) => row.phase === 'LIVE') ? 'LIVE' : 'UPCOMING');

  const visible = rows.filter(
    (row) =>
      row.phase === tab &&
      (!course || row.courseId === course) &&
      `${row.title} ${row.course.code} ${row.platform}`.toLowerCase().includes(query.toLowerCase()),
  );

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const form = new FormData(event.currentTarget);
    const asDraft = submitter?.value === 'draft';
    const meetingUrl = String(form.get('meetingUrl') || '').trim();
    const recordingUrl = String(form.get('recordingUrl') || '').trim();
    const startsAt = fromLocalInput(`${form.get('date')}T${form.get('time')}`);
    const base = {
      courseId: String(form.get('courseId')),
      title: String(form.get('title') || '').trim(),
      startsAt,
      durationMinutes: Number(form.get('duration')) || 60,
      platform: String(form.get('platform')),
      meetingUrl: meetingUrl || null,
      agenda: String(form.get('agenda') || '').trim() || null,
      instructions: String(form.get('instructions') || '').trim() || null,
    };
    const ok = await action.run(async () => {
      if (editor === 'new' || !editor) {
        await createLiveClass({ ...base, status: asDraft ? 'DRAFT' : 'SCHEDULED' });
      } else {
        await updateLiveClass(editor.id, {
          ...base,
          ...(editor.phase === 'PAST' ? {} : { status: asDraft ? 'DRAFT' : 'SCHEDULED' }),
          ...(recordingUrl || editor.recordingUrl
            ? { recordingUrl: recordingUrl || null, publishRecording: form.get('publishRecording') === 'on' }
            : {}),
        });
      }
    }, asDraft ? 'Class saved as a private draft.' : 'Class published. Enrolled students can see it in their learning space.');
    if (ok) {
      setEditor(null);
      setTab(asDraft ? 'DRAFT' : new Date(startsAt) > new Date() ? 'UPCOMING' : 'LIVE');
      void classes.reload();
    }
  }

  const editing = editor !== 'new' ? editor : null;
  const startDate = editing ? toLocalInput(editing.startsAt) : '';

  return (
    <div className={scope ? 'll-tab-body' : 'lp-page'}>
      {scope ? (
        <TabIntro title="Live classes" copy="Schedule sessions, take attendance and publish recordings for this course.">
          <button className="lp-primary" onClick={() => setEditor('new')}>
            + Schedule class
          </button>
        </TabIntro>
      ) : (
        <>
          <h1>Live Classes</h1>
          <LecturerHero
            eyebrow="LECTURER / LIVE TEACHING"
            title="Bring your classroom together."
            copy="Schedule sessions, share joining links, take attendance and publish recordings for enrolled students."
            action={
              my.courses.length > 0 && (
                <button className="lp-primary" onClick={() => setEditor('new')}>
                  + Schedule class
                </button>
              )
            }
          />
        </>
      )}
      <section className="lp-stats lp-stat-buttons">
        {(['LIVE', 'UPCOMING', 'PAST', 'DRAFT'] as const).map((value) => (
          <button key={value} onClick={() => setTab(value)} className={tab === value ? 'active' : ''}>
            <span>{{ LIVE: 'Live now', UPCOMING: 'Upcoming classes', PAST: 'Past classes', DRAFT: 'Private drafts' }[value]}</span>
            <strong>{rows.filter((row) => row.phase === value).length}</strong>
          </button>
        ))}
      </section>
      <Banner notice={action.notice} error={action.error || classes.error} onClear={() => { action.setNotice(''); action.setError(''); }} />
      <section className="lp-panel">
        <div className="lp-live-toolbar">
          <div className="lp-tabs">
            {PHASE_TABS.map((value) => (
              <button className={tab === value ? 'active' : ''} key={value} onClick={() => setTab(value)}>
                {value === 'PAST' ? 'Past & recordings' : phaseLabel(value)}
              </button>
            ))}
          </div>
          <div className="lp-filters">
            {!scope && (
              <select aria-label="Filter live classes by course" value={course} onChange={(event) => setCourse(event.target.value)}>
                <option value="">All courses</option>
                {my.courses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.code} · {item.title}
                  </option>
                ))}
              </select>
            )}
            <input type="search" aria-label="Search live classes" placeholder="Search topic or platform" value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>
        </div>
        {classes.loading && !classes.data ? (
          <LoadingState label="Loading classes…" />
        ) : !my.loading && !my.courses.length ? (
          <NoCourses />
        ) : visible.length ? (
          <div className="lp-class-grid">
            {visible.map((item) => (
              <article className={`lp-class-card${item.phase === 'LIVE' ? ' ll-live-card' : ''}`} key={item.id}>
                <div>
                  <StatusPill status={item.phase} label={phaseLabel(item.phase)} />
                  <small>{item.platform}</small>
                </div>
                <small>
                  {item.course.code} · {item.course.title}
                </small>
                <h3>{item.title}</h3>
                <dl>
                  <div>
                    <dt>Date / time</dt>
                    <dd>{formatDateTime(item.startsAt)}</dd>
                  </div>
                  <div>
                    <dt>Duration</dt>
                    <dd>{item.durationMinutes} minutes</dd>
                  </div>
                  <div>
                    <dt>{item.phase === 'UPCOMING' ? 'Starts' : 'Attendance'}</dt>
                    <dd>{item.phase === 'UPCOMING' ? relativeTime(item.startsAt) : `${item._count.attendance} recorded`}</dd>
                  </div>
                </dl>
                {item.cancelReason && <p className="ll-muted">Cancelled: {item.cancelReason}</p>}
                <div className="lp-actions">
                  {(item.phase === 'LIVE' || item.phase === 'UPCOMING') && item.meetingUrl && (
                    <a className="lp-primary" href={item.meetingUrl} target="_blank" rel="noreferrer">
                      {item.phase === 'LIVE' ? 'Start / rejoin class' : 'Open meeting room'} ↗
                    </a>
                  )}
                  {(item.phase === 'LIVE' || item.phase === 'PAST') && (
                    <button className="lp-outline" onClick={() => setRegister(item)}>
                      Take attendance
                    </button>
                  )}
                  {item.phase === 'PAST' && item.recordingUrl && (
                    <a className="lp-outline" href={item.recordingUrl} target="_blank" rel="noreferrer">
                      Recording ↗
                    </a>
                  )}
                  {item.phase !== 'CANCELLED' && (
                    <button className="lp-link" onClick={() => setEditor(item)}>
                      {item.phase === 'PAST' ? 'Add recording' : 'Edit / reschedule'}
                    </button>
                  )}
                  {item.phase === 'CANCELLED' && (
                    <button className="lp-link" onClick={() => setEditor(item)}>
                      Reschedule
                    </button>
                  )}
                  <button className="lp-link" onClick={() => setDetails(item)}>
                    Details
                  </button>
                  {(item.phase === 'DRAFT' || item.phase === 'UPCOMING') && (
                    <button className="lp-link" onClick={() => setCancelling(item)}>
                      {item.phase === 'DRAFT' ? 'Discard' : 'Cancel class'}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState title={`No ${phaseLabel(tab).toLowerCase()} classes`}>Schedule a class or choose another tab.</EmptyState>
        )}
      </section>
      <p className="lp-footnote">
        Students can open the classroom 15 minutes before the start time; joining records their attendance automatically.
        You can correct any record in the attendance register.
      </p>

      {editor && (
        <LecturerDialog label={editing ? 'Edit live class' : 'Schedule live class'} onClose={() => setEditor(null)} wide>
          <span className="lp-kicker">CLASS PLANNING</span>
          <h2>{editing ? (editing.phase === 'PAST' ? 'Update class & recording' : 'Edit / reschedule class') : 'Schedule a live class'}</h2>
          <Banner error={action.error} />
          <form className="lp-form" onSubmit={save}>
            <div className="lp-form-grid">
              <label>
                Course
                <select name="courseId" defaultValue={editing?.courseId ?? scope ?? my.courseId}>
                  {my.courses.map((item) => (
                    <option value={item.id} key={item.id}>
                      {item.code} · {item.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Class topic
                <input name="title" required minLength={2} maxLength={200} defaultValue={editing?.title} placeholder="e.g. Servant leadership" />
              </label>
              <label>
                Date
                <input name="date" type="date" required defaultValue={startDate.slice(0, 10)} />
              </label>
              <label>
                Start time
                <input name="time" type="time" required defaultValue={startDate.slice(11, 16)} />
              </label>
              <label>
                Duration (minutes)
                <input name="duration" type="number" min={15} max={600} step={5} defaultValue={editing?.durationMinutes ?? 60} />
              </label>
              <label>
                Meeting platform
                <select name="platform" defaultValue={editing?.platform ?? 'Zoom'}>
                  {PLATFORMS.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Meeting link
              <input name="meetingUrl" type="url" placeholder="https://…" defaultValue={editing?.meetingUrl ?? ''} />
              <small>Students only see the link once the classroom opens.</small>
            </label>
            <label>
              Teaching agenda
              <textarea name="agenda" rows={3} defaultValue={editing?.agenda ?? ''} />
            </label>
            <label>
              Instructions for students
              <textarea name="instructions" rows={3} defaultValue={editing?.instructions ?? ''} />
            </label>
            {editing && editing.phase !== 'DRAFT' && (
              <>
                <label>
                  Recording link (optional)
                  <input name="recordingUrl" type="url" placeholder="https://www.youtube.com/watch?v=…" defaultValue={editing.recordingUrl ?? ''} />
                  <small>Use a YouTube link so students can watch the recording in HOSOM and progress can be checked.</small>
                </label>
                <label className="lp-check">
                  <input type="checkbox" name="publishRecording" defaultChecked /> Also publish the recording to the course
                  materials (visible for 7 days)
                </label>
              </>
            )}
            <div className="lp-actions">
              {editing?.phase !== 'PAST' && (
                <button className="lp-outline" type="submit" name="action" value="draft" disabled={action.busy}>
                  Save draft
                </button>
              )}
              <button className="lp-primary" type="submit" name="action" value="publish" disabled={action.busy}>
                {action.busy ? 'Saving…' : editing?.phase === 'PAST' ? 'Save changes' : 'Publish class'}
              </button>
            </div>
          </form>
        </LecturerDialog>
      )}

      {cancelling && (
        <LecturerDialog label={cancelling.phase === 'DRAFT' ? 'Discard draft' : 'Cancel class'} onClose={() => setCancelling(null)}>
          <h2>{cancelling.phase === 'DRAFT' ? 'Discard this draft?' : 'Cancel this class?'}</h2>
          <p>
            {cancelling.phase === 'DRAFT'
              ? 'The draft will be permanently removed.'
              : 'Enrolled students will see that the class was cancelled, together with your reason.'}
          </p>
          <form
            className="lp-form"
            onSubmit={async (event) => {
              event.preventDefault();
              const reason = String(new FormData(event.currentTarget).get('reason') || '');
              const ok = await action.run(
                () => (cancelling.phase === 'DRAFT' ? deleteLiveClass(cancelling.id) : cancelLiveClass(cancelling.id, reason)),
                cancelling.phase === 'DRAFT' ? 'Draft discarded.' : 'Class cancelled.',
              );
              if (ok) {
                setCancelling(null);
                void classes.reload();
              }
            }}
          >
            {cancelling.phase !== 'DRAFT' && (
              <label>
                Reason shared with students
                <input name="reason" maxLength={500} placeholder="e.g. Rescheduled to next week" />
              </label>
            )}
            <div className="lp-actions">
              <button className="lp-primary ll-danger" type="submit" disabled={action.busy}>
                {cancelling.phase === 'DRAFT' ? 'Discard draft' : 'Confirm cancellation'}
              </button>
              <button className="lp-outline" type="button" onClick={() => setCancelling(null)}>
                Keep class
              </button>
            </div>
          </form>
        </LecturerDialog>
      )}

      {details && (
        <LecturerDialog label="Class details" onClose={() => setDetails(null)} wide>
          <span className="lp-kicker">
            {details.course.code} · {formatDateTime(details.startsAt)}
          </span>
          <h2>{details.title}</h2>
          <div className="lp-preview-stage">
            <strong>{initials(details.host)}</strong>
            <h3>{fullName(details.host)}</h3>
            <p>{details.meetingUrl ? `${details.platform} meeting link ready.` : 'No meeting link yet. Add one to teach online.'}</p>
          </div>
          <div className="lp-form-grid">
            <section>
              <h3>Teaching agenda</h3>
              <p>{details.agenda || '—'}</p>
            </section>
            <section>
              <h3>Class instructions</h3>
              <p>{details.instructions || '—'}</p>
            </section>
          </div>
        </LecturerDialog>
      )}

      {register && <AttendanceRegister liveClass={register} onClose={() => { setRegister(null); void classes.reload(); }} />}
    </div>
  );
}

const ATTENDANCE: AttendanceStatus[] = ['PRESENT', 'LATE', 'ABSENT', 'EXCUSED'];

function AttendanceRegister({ liveClass, onClose }: { liveClass: LiveClass; onClose: () => void }) {
  const sheet = useLoader(() => getAttendanceSheet(liveClass.id), [liveClass.id]);
  const action = useAction();
  const [edits, setValues] = useState<Record<string, AttendanceStatus | ''>>({});
  const values: Record<string, AttendanceStatus | ''> = {
    ...Object.fromEntries((sheet.data?.roster ?? []).map((row) => [row.student.id, row.status ?? ''])),
    ...edits,
  };

  async function save(markCompleted: boolean) {
    const records = Object.entries(values)
      .filter(([, status]) => status)
      .map(([studentId, status]) => ({ studentId, status: status as AttendanceStatus }));
    if (!records.length) {
      action.setError('Record at least one student before saving.');
      return;
    }
    const ok = await action.run(async () => {
      const result: AttendanceSheet = await saveAttendanceSheet(liveClass.id, records, markCompleted);
      sheet.setData(result);
    }, markCompleted ? 'Attendance saved and class marked as completed.' : 'Attendance saved.');
    if (ok && markCompleted) window.setTimeout(onClose, 600);
  }

  const counts = ATTENDANCE.map((status) => [status, Object.values(values).filter((value) => value === status).length] as const);

  return (
    <LecturerDialog label="Attendance register" onClose={onClose} wide>
      <span className="lp-kicker">
        {liveClass.course.code} · {formatDateTime(liveClass.startsAt)}
      </span>
      <h2>{liveClass.title}</h2>
      <Banner notice={action.notice} error={action.error || sheet.error} />
      {sheet.loading && !sheet.data ? (
        <LoadingState />
      ) : !sheet.data?.roster.length ? (
        <p className="lp-muted">No students are enrolled in this course.</p>
      ) : (
        <>
          <div className="ll-chip-row">
            {counts.map(([status, count]) => (
              <span key={status} className="ll-chip">
                {status.toLowerCase()} <strong>{count}</strong>
              </span>
            ))}
            <button
              type="button"
              className="lp-link"
              onClick={() =>
                setValues(Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value || 'PRESENT'])))
              }
            >
              Mark everyone else present
            </button>
          </div>
          <LecturerTable headings={['Student', 'Student number', 'Joined online', 'Status']}>
            {sheet.data.roster.map((row) => (
              <tr key={row.student.id}>
                <td>
                  <strong>{fullName(row.student.user)}</strong>
                  <small>{row.student.program ?? ''}</small>
                </td>
                <td>{row.student.studentNumber ?? '—'}</td>
                <td>{row.joinedAt ? formatDateTime(row.joinedAt) : '—'}</td>
                <td>
                  <select
                    aria-label={`Attendance for ${fullName(row.student.user)}`}
                    value={values[row.student.id] ?? ''}
                    onChange={(event) => setValues({ ...values, [row.student.id]: event.target.value as AttendanceStatus })}
                  >
                    <option value="">Not recorded</option>
                    {ATTENDANCE.map((status) => (
                      <option key={status} value={status}>
                        {status.charAt(0) + status.slice(1).toLowerCase()}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </LecturerTable>
          <div className="lp-actions">
            <button className="lp-outline" disabled={action.busy} onClick={() => save(false)}>
              Save attendance
            </button>
            {liveClass.status !== 'COMPLETED' && (
              <button className="lp-primary" disabled={action.busy} onClick={() => save(true)}>
                Save & mark class completed
              </button>
            )}
          </div>
        </>
      )}
    </LecturerDialog>
  );
}

// ------------------------------------------------------
// Enrolled students
// ------------------------------------------------------

export function LiveLecturerStudents({ scope }: CourseScope = {}) {
  const my = useMyCourses();
  const [courseFilter, setCourse] = useState('');
  const course = scope ?? courseFilter;
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const roster = useLoader(() => listMyStudents({ courseId: course || undefined, search: search || undefined }), [course, search]);
  const [active, setActive] = useState<RosterStudent | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  const rows = roster.data ?? [];
  const atRisk = rows.filter((row) => row.attendanceRate !== null && row.attendanceRate < 75).length;

  return (
    <div className={scope ? 'll-tab-body' : 'lp-page'}>
      {scope ? (
        <TabIntro title="Enrolled students" copy="Everyone enrolled in this course, with their attendance and coursework at a glance." />
      ) : (
        <>
          <h1>Enrolled Students</h1>
          <LecturerHero eyebrow="COURSE ROSTER" title="Know every learner in your courses." copy="Students enrolled in your assigned courses, with attendance and coursework at a glance." />
        </>
      )}
      <LecturerStats
        items={[
          ['Students', rows.length],
          ['Active enrolments', rows.reduce((sum, row) => sum + row.activeCourses, 0)],
          ['Attendance below 75%', atRisk],
          ...(scope ? [] : [['Assigned courses', my.courses.length] as [string, number]]),
        ]}
      />
      <div className="lp-filters ll-filters-wide">
        <input type="search" aria-label="Search students" placeholder="Search name, student number or email" value={query} onChange={(event) => setQuery(event.target.value)} />
        {!scope && (
          <select aria-label="Filter by course" value={course} onChange={(event) => setCourse(event.target.value)}>
            <option value="">All my courses</option>
            {my.courses.map((item) => (
              <option key={item.id} value={item.id}>
                {item.code} · {item.title}
              </option>
            ))}
          </select>
        )}
      </div>
      <Banner error={roster.error} />
      <section className="lp-panel">
        {roster.loading && !roster.data ? (
          <LoadingState label="Loading roster…" />
        ) : rows.length ? (
          <LecturerTable headings={['Student number', 'Name', 'Programme', 'Courses', 'Attendance', 'Avg. mark', 'Action']}>
            {rows.map((row) => (
              <tr key={row.student.id}>
                <td>{row.student.studentNumber ?? '—'}</td>
                <td>
                  <strong>{fullName(row.student.user)}</strong>
                  <small>{row.student.user.email}</small>
                </td>
                <td>{row.student.program ?? '—'}</td>
                <td>{row.courses.map((item) => item.code).join(', ')}</td>
                <td>
                  {row.attendanceRate === null ? (
                    '—'
                  ) : (
                    <span className={row.attendanceRate < 75 ? 'll-warn-text' : ''}>{row.attendanceRate}%</span>
                  )}
                </td>
                <td>{row.averageMark === null ? '—' : `${row.averageMark}%`}</td>
                <td>
                  <button className="lp-link" onClick={() => setActive(row)}>
                    View →
                  </button>
                </td>
              </tr>
            ))}
          </LecturerTable>
        ) : (
          <EmptyState title="No students found">
            {search || course ? 'Adjust your search or course filter.' : 'Students appear here once they are enrolled in your courses.'}
          </EmptyState>
        )}
      </section>
      <LecturerNote title="Official roster">Enrolment decisions and student identity changes belong to Secretariat.</LecturerNote>
      {active && (
        <LecturerDialog label="Student details" onClose={() => setActive(null)} wide>
          <div className="ll-person-head">
            <span className="ll-avatar">{initials(active.student.user)}</span>
            <div>
              <h2>{fullName(active.student.user)}</h2>
              <p className="lp-muted">
                {active.student.studentNumber ?? 'No student number'} · {active.student.status.toLowerCase()}
              </p>
            </div>
          </div>
          <dl className="lp-detail-grid">
            {[
              ['Email', active.student.user.email ?? '—'],
              ['Phone', active.student.user.phone ?? '—'],
              ['Programme', active.student.program ?? '—'],
              ['Intake', active.student.intake ?? '—'],
              ['Mode of learning', active.student.modeOfLearning ?? '—'],
              ['Classes attended', active.classesHeld ? `${active.classesAttended} of ${active.classesHeld}` : 'No classes held yet'],
              ['Submissions', String(active.submissions)],
              ['Average mark', active.averageMark === null ? 'Not yet marked' : `${active.averageMark}%`],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <h3>Courses with you</h3>
          <LecturerTable headings={['Course', 'Academic period', 'Enrolled', 'Status']}>
            {active.courses.map((item) => (
              <tr key={item.id}>
                <td>
                  <strong>{item.code}</strong>
                  <small>{item.title}</small>
                </td>
                <td>{item.academicPeriod ?? '—'}</td>
                <td>{formatDate(item.enrolledAt)}</td>
                <td>
                  <StatusPill status={item.status} />
                </td>
              </tr>
            ))}
          </LecturerTable>
        </LecturerDialog>
      )}
    </div>
  );
}

// ------------------------------------------------------
// Assignments
// ------------------------------------------------------

const FORMAT_LABELS: Record<SubmissionFormat, string> = {
  BOTH: 'Written response or file upload',
  FILE: 'File upload (PDF / Word)',
  TEXT: 'Written online response',
};

export function LiveLecturerAssignments({ scope }: CourseScope = {}) {
  const my = useMyCourses();
  const assignments = useLoader(() => listAssignments());
  const action = useAction();
  const [filter, setFilter] = useState<'ALL' | 'PUBLISHED' | 'DRAFT' | 'CLOSED'>('ALL');
  const [courseFilter, setCourse] = useState('');
  const course = scope ?? courseFilter;
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<Assignment | null>(null);
  const [editor, setEditor] = useState<Assignment | 'new' | null>(null);
  const [attachment, setAttachment] = useState<File | null>(null);

  const rows = (assignments.data ?? []).filter((row) => !scope || row.courseId === scope);
  const visible = rows.filter(
    (row) =>
      (filter === 'ALL' || row.status === filter) &&
      (!course || row.courseId === course) &&
      `${row.title} ${row.course?.code ?? ''}`.toLowerCase().includes(query.toLowerCase()),
  );

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const publish = submitter?.value === 'publish';
    const form = new FormData(event.currentTarget);
    const input = {
      title: String(form.get('title') || '').trim(),
      instructions: String(form.get('instructions') || '').trim(),
      totalMarks: Number(form.get('totalMarks')) || 100,
      submissionFormat: String(form.get('submissionFormat')) as SubmissionFormat,
      deadline: fromLocalInput(String(form.get('deadline'))),
      allowLate: form.get('allowLate') === 'on',
      ...(publish ? { status: 'PUBLISHED' as const } : {}),
    };
    const courseId = String(form.get('courseId'));
    const ok = await action.run(async () => {
      const saved =
        editor && editor !== 'new' ? await updateAssignment(editor.id, input) : await createCourseAssignment(courseId, input);
      // If the upload fails, a retry updates this assignment instead of creating a second one.
      if (editor === 'new') setEditor(saved);
      if (attachment) await uploadAssignmentAttachment(saved.id, attachment);
    }, publish ? 'Assignment published to enrolled students.' : 'Assignment saved as a draft.');
    if (ok) {
      setEditor(null);
      setActive(null);
      setAttachment(null);
      setFilter(publish ? 'PUBLISHED' : 'DRAFT');
      void assignments.reload();
    }
  }

  async function changeStatus(row: Assignment, status: Assignment['status'], message: string) {
    const ok = await action.run(() => setAssignmentStatus(row.id, status), message);
    if (ok) {
      setActive(null);
      void assignments.reload();
    }
  }

  const editing = editor && editor !== 'new' ? editor : null;

  return (
    <div className={scope ? 'll-tab-body' : 'lp-page'}>
      {scope ? (
        <TabIntro title="Assignments" copy="Set tasks, attach briefs and publish deadlines to the students in this course.">
          <button className="lp-primary" onClick={() => { setAttachment(null); setEditor('new'); }}>
            + Create assignment
          </button>
        </TabIntro>
      ) : (
        <>
          <h1>Assignments</h1>
          <LecturerHero
            eyebrow="COURSEWORK"
            title="Set clear tasks. Support better learning."
            copy="Prepare instructions, attach briefs, set deadlines and publish to students in your courses."
            action={
              my.courses.length > 0 && (
                <button className="lp-primary" onClick={() => { setAttachment(null); setEditor('new'); }}>
                  + Create assignment
                </button>
              )
            }
          />
        </>
      )}
      <LecturerStats
        items={[
          ['Total assignments', rows.length],
          ['Published / open', rows.filter((row) => row.status === 'PUBLISHED').length],
          ['Drafts', rows.filter((row) => row.status === 'DRAFT').length],
          ['Submissions received', rows.reduce((sum, row) => sum + (row._count?.submissions ?? 0), 0)],
        ]}
      />
      {!scope &&
        (course ? (
          <SchemeCoverage courseId={course} compact />
        ) : (
          <p className="lp-muted">Pick a course to see how assignments count towards its grading scheme.</p>
        ))}
      <Banner notice={action.notice} error={action.error || assignments.error} onClear={() => { action.setNotice(''); action.setError(''); }} />
      <div className="lp-list-toolbar">
        <div className="lp-tabs">
          {(['ALL', 'PUBLISHED', 'DRAFT', 'CLOSED'] as const).map((value) => (
            <button className={filter === value ? 'active' : ''} key={value} onClick={() => setFilter(value)}>
              {{ ALL: 'All', PUBLISHED: 'Published', DRAFT: 'Drafts', CLOSED: 'Closed' }[value]}
            </button>
          ))}
        </div>
        <div className="lp-filters">
          {!scope && (
            <select aria-label="Filter by course" value={course} onChange={(event) => setCourse(event.target.value)}>
              <option value="">All courses</option>
              {my.courses.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code}
                </option>
              ))}
            </select>
          )}
          <input type="search" aria-label="Search assignments" placeholder="Search assignments" value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
      </div>
      <section className="lp-panel">
        {assignments.loading && !assignments.data ? (
          <LoadingState />
        ) : !my.loading && !my.courses.length ? (
          <NoCourses />
        ) : visible.length ? (
          <LecturerTable headings={['Assignment', 'Course', 'Deadline', 'Submissions', 'Status', 'Action']}>
            {visible.map((row) => {
              const overdue = new Date(row.deadline) < new Date();
              return (
                <tr key={row.id}>
                  <td>
                    <strong>{row.title}</strong>
                    <small>{row.totalMarks} marks · {FORMAT_LABELS[row.submissionFormat]}</small>
                  </td>
                  <td>{row.course ? `${row.course.code} · ${row.course.title}` : '—'}</td>
                  <td>
                    {formatDateTime(row.deadline)}
                    <small className={overdue ? 'll-warn-text' : ''}>{overdue ? 'Deadline passed' : relativeTime(row.deadline)}</small>
                  </td>
                  <td>{row._count?.submissions ?? 0}</td>
                  <td>
                    <StatusPill status={row.status} />
                  </td>
                  <td>
                    <button className="lp-link" onClick={() => setActive(row)}>
                      View →
                    </button>
                  </td>
                </tr>
              );
            })}
          </LecturerTable>
        ) : (
          <EmptyState title={rows.length ? 'No assignments match this view' : 'No assignments yet'}>
            {rows.length ? 'Choose another tab or course.' : 'Create your first assignment for an assigned course.'}
          </EmptyState>
        )}
      </section>
      <LecturerNote title="Good teaching practice">
        Include clear instructions, total marks and a deadline. Students see published assignments in their learning space.
      </LecturerNote>

      {active && !editor && (
        <LecturerDialog label="Assignment details" onClose={() => setActive(null)} wide>
          <StatusPill status={active.status} />
          <h2>{active.title}</h2>
          <dl className="lp-detail-grid">
            {[
              ['Course', active.course ? `${active.course.code} · ${active.course.title}` : '—'],
              ['Deadline', formatDateTime(active.deadline)],
              ['Total marks', String(active.totalMarks)],
              ['Submission format', FORMAT_LABELS[active.submissionFormat]],
              ['Late submissions', active.allowLate ? 'Allowed (flagged as late)' : 'Not allowed'],
              ['Submissions', String(active._count?.submissions ?? 0)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <h3>Instructions</h3>
          <div className="ll-lesson-body">{active.instructions}</div>
          {active.attachmentUrl && (
            <ResourceButton url={active.attachmentUrl} fileName={active.attachmentName}>
              Open brief: {active.attachmentName ?? 'attachment'} ↗
            </ResourceButton>
          )}
          <div className="lp-actions">
            {active.status !== 'ARCHIVED' && (
              <button className="lp-outline" onClick={() => { setAttachment(null); setEditor(active); }}>
                Edit
              </button>
            )}
            {active.status === 'DRAFT' && (
              <button className="lp-primary" disabled={action.busy} onClick={() => changeStatus(active, 'PUBLISHED', 'Assignment published.')}>
                Publish
              </button>
            )}
            {active.status === 'PUBLISHED' && (
              <>
                <Link
                  className="lp-primary"
                  href={scope ? courseHref(scope, 'submissions') : portalHref('lecturer', 'Submissions')}
                  onClick={() => { rememberCourse(active.courseId); if (scope) setActive(null); }}
                >
                  Review submissions →
                </Link>
                <button className="lp-outline" disabled={action.busy} onClick={() => changeStatus(active, 'CLOSED', 'Assignment closed to new submissions.')}>
                  Close submissions
                </button>
              </>
            )}
            {active.status === 'CLOSED' && (
              <button className="lp-outline" disabled={action.busy} onClick={() => changeStatus(active, 'PUBLISHED', 'Assignment re-opened.')}>
                Re-open
              </button>
            )}
            {active.status === 'DRAFT' && !(active._count?.submissions ?? 0) && (
              <button
                className="lp-link ll-danger-link"
                disabled={action.busy}
                onClick={async () => {
                  const ok = await action.run(() => deleteAssignment(active.id), 'Draft assignment deleted.');
                  if (ok) {
                    setActive(null);
                    void assignments.reload();
                  }
                }}
              >
                Delete draft
              </button>
            )}
          </div>
        </LecturerDialog>
      )}

      {editor && (
        <LecturerDialog label={editing ? 'Edit assignment' : 'Create assignment'} onClose={() => setEditor(null)} wide>
          <h2>{editing ? 'Edit assignment' : 'Create assignment'}</h2>
          <Banner error={action.error} />
          <form className="lp-form" onSubmit={save}>
            <div className="lp-form-grid">
              <label>
                Course
                <select name="courseId" defaultValue={editing?.courseId ?? scope ?? my.courseId} disabled={Boolean(editing)}>
                  {my.courses.map((item) => (
                    <option value={item.id} key={item.id}>
                      {item.code} · {item.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Title
                <input name="title" required maxLength={200} defaultValue={editing?.title} />
              </label>
            </div>
            <label>
              Assignment instructions
              <textarea name="instructions" rows={6} required defaultValue={editing?.instructions} />
            </label>
            <div className="lp-form-grid">
              <label>
                Submission deadline
                <input name="deadline" type="datetime-local" required defaultValue={toLocalInput(editing?.deadline)} />
              </label>
              <label>
                Total marks
                <input name="totalMarks" type="number" min={1} max={1000} required defaultValue={editing?.totalMarks ?? 100} />
              </label>
              <label>
                Submission format
                <select name="submissionFormat" defaultValue={editing?.submissionFormat ?? 'BOTH'}>
                  {(Object.keys(FORMAT_LABELS) as SubmissionFormat[]).map((value) => (
                    <option key={value} value={value}>
                      {FORMAT_LABELS[value]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <FileDrop
              label="Attach a brief (optional)"
              hint="PDF, Word or PowerPoint"
              accept=".pdf,.doc,.docx,.ppt,.pptx,.txt"
              file={attachment}
              onFile={setAttachment}
              currentName={editing?.attachmentName}
              disabled={action.busy}
            />
            <label className="lp-check">
              <input type="checkbox" name="allowLate" defaultChecked={editing?.allowLate} /> Accept late submissions (flagged as late)
            </label>
            <div className="lp-actions">
              <button className="lp-outline" type="submit" value="draft" disabled={action.busy}>
                {editing && editing.status !== 'DRAFT' ? 'Save changes' : 'Save draft'}
              </button>
              {(!editing || editing.status === 'DRAFT') && (
                <button className="lp-primary" type="submit" value="publish" disabled={action.busy}>
                  {action.busy ? 'Saving…' : 'Save & publish'}
                </button>
              )}
            </div>
          </form>
        </LecturerDialog>
      )}
    </div>
  );
}

// ------------------------------------------------------
// Submissions & marking
// ------------------------------------------------------

const MARKING_BUCKETS: { label: string; statuses: SubmissionStatus[] }[] = [
  { label: 'Awaiting marking', statuses: ['SUBMITTED', 'AWAITING_MARKING'] },
  { label: 'Marked', statuses: ['MARKED'] },
  { label: 'Ready for review', statuses: ['READY_FOR_REVIEW'] },
  { label: 'Submitted for review', statuses: ['SUBMITTED_FOR_REVIEW'] },
  { label: 'Changes requested', statuses: ['CHANGES_REQUESTED'] },
  { label: 'Approved', statuses: ['APPROVED'] },
  { label: 'Published', statuses: ['PUBLISHED'] },
];

const LOCKED: SubmissionStatus[] = ['SUBMITTED_FOR_REVIEW', 'APPROVED', 'PUBLISHED'];

export function LiveLecturerMarking({ section, scope }: { section: 'Submissions' | 'Marks' } & CourseScope) {
  const my = useMyCourses();
  const inbox = useLoader(() => listMySubmissionsInbox());
  const action = useAction();
  const [courseChoice, setCourse] = useState<string | null>(null);
  const [bucket, setBucket] = useState<string>(section === 'Marks' ? 'Marked' : '');
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<Submission | null>(null);
  const [confirm, setConfirm] = useState(false);
  // Arriving from a course page pre-filters to that course.
  const course = scope ?? courseChoice ?? (my.hasStoredCourse ? my.courseId : '');

  const rows = (inbox.data ?? []).filter((row) => !scope || row.assignment?.course?.id === scope);
  const inBucket = (row: Submission, label: string) => MARKING_BUCKETS.find((item) => item.label === label)?.statuses.includes(row.status);
  const visible = rows.filter(
    (row) =>
      (!course || row.assignment?.course?.id === course) &&
      (!bucket || inBucket(row, bucket)) &&
      `${fullName(row.student?.user)} ${row.student?.studentNumber ?? ''} ${row.assignment?.title ?? ''}`.toLowerCase().includes(query.toLowerCase()),
  );
  const ready = visible.filter((row) => row.status === 'READY_FOR_REVIEW');

  async function grade(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const form = new FormData(event.currentTarget);
    const status = submitter?.value === 'ready' ? 'READY_FOR_REVIEW' : 'MARKED';
    const ok = await action.run(
      () => gradeSubmission(active.id, { mark: Number(form.get('mark')), feedback: String(form.get('feedback') || '').trim() || null, status }),
      status === 'READY_FOR_REVIEW' ? 'Marked and ready for academic review.' : 'Mark saved.',
    );
    if (ok) {
      setActive(null);
      void inbox.reload();
    }
  }

  return (
    <div className={scope ? 'll-tab-body' : 'lp-page'}>
      {scope ? (
        <TabIntro title="Submissions" copy="Every submission for this course's assignments, ready to mark and send for review." />
      ) : (
        <>
          <h1>{section}</h1>
          <LecturerHero
            eyebrow="SUBMISSIONS & GRADING"
            title="Review work. Record marks. Submit for review."
            copy="Every assignment submission from your courses, in one marking inbox."
          />
        </>
      )}
      <section className="lp-mark-stats">
        {MARKING_BUCKETS.map((item) => (
          <button className={bucket === item.label ? 'active' : ''} key={item.label} onClick={() => setBucket(bucket === item.label ? '' : item.label)}>
            <span>{item.label}</span>
            <strong>{rows.filter((row) => item.statuses.includes(row.status)).length}</strong>
          </button>
        ))}
      </section>
      <Banner notice={action.notice} error={action.error || inbox.error} onClear={() => { action.setNotice(''); action.setError(''); }} />
      <section className="lp-panel">
        <div className="lp-mark-filters">
          {!scope && (
            <select aria-label="Course" value={course} onChange={(event) => setCourse(event.target.value)}>
              <option value="">All courses</option>
              {my.courses.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} · {item.title}
                </option>
              ))}
            </select>
          )}
          <select aria-label="Grading status" value={bucket} onChange={(event) => setBucket(event.target.value)}>
            <option value="">All statuses</option>
            {MARKING_BUCKETS.map((item) => (
              <option key={item.label}>{item.label}</option>
            ))}
          </select>
          <input type="search" aria-label="Search submissions" placeholder="Search student or assignment" value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
        <div className="lp-panel-heading">
          <span>{visible.length} submissions</span>
          <button className="lp-primary" disabled={!ready.length || action.busy} onClick={() => setConfirm(true)}>
            Submit ready results ({ready.length})
          </button>
        </div>
        {inbox.loading && !inbox.data ? (
          <LoadingState label="Loading submissions…" />
        ) : visible.length ? (
          <LecturerTable headings={['Student', 'Assignment', 'Submitted', 'Mark', 'Status', 'Action']}>
            {visible.map((row) => (
              <tr key={row.id}>
                <td>
                  <strong>{fullName(row.student?.user)}</strong>
                  <small>{row.student?.studentNumber ?? '—'}</small>
                </td>
                <td>
                  <strong>{row.assignment?.title}</strong>
                  <small>{row.assignment?.course?.code}</small>
                </td>
                <td>
                  {formatDateTime(row.submittedAt)}
                  <small className={row.isLate ? 'll-warn-text' : ''}>{row.isLate ? 'Late' : 'On time'}</small>
                </td>
                <td>{row.mark === null ? '—' : `${row.mark} / ${row.assignment?.totalMarks ?? 100}`}</td>
                <td>
                  <StatusPill status={row.status} label={SUBMISSION_STATUS_LABELS[row.status]} />
                </td>
                <td>
                  <button className="lp-link" onClick={() => setActive(row)}>
                    {LOCKED.includes(row.status) ? 'View →' : 'Review & mark →'}
                  </button>
                </td>
              </tr>
            ))}
          </LecturerTable>
        ) : (
          <EmptyState title="No submissions here">
            {rows.length ? 'Adjust your filters.' : 'Student submissions for your published assignments will appear here.'}
          </EmptyState>
        )}
      </section>
      <p className="lp-footnote">Marked → Ready for review → Head of Programs approval → Publication → Student results.</p>

      {active && (
        <LecturerDialog label="Review submission" onClose={() => setActive(null)} wide>
          <div className="lp-mark-title">
            <div>
              <h2>{fullName(active.student?.user)}</h2>
              <p>
                {active.student?.studentNumber ?? '—'} · {active.assignment?.course?.code}
              </p>
              <strong>{active.assignment?.title}</strong>
              <p>
                Submitted {formatDateTime(active.submittedAt)}
                {active.isLate ? ' · late' : ''}
              </p>
            </div>
            <StatusPill status={active.status} label={SUBMISSION_STATUS_LABELS[active.status]} />
          </div>
          <Banner error={action.error} />
          <div className="lp-mark-review">
            <section>
              <h3>Submitted work</h3>
              {active.answerText ? <div className="ll-lesson-body">{active.answerText}</div> : <p className="lp-muted">No written response.</p>}
              {active.attachmentUrl && (
                <div className="lp-actions">
                  <ResourceButton url={active.attachmentUrl} fileName={active.attachmentName}>
                    Open {active.attachmentName ?? 'attachment'} ↗
                  </ResourceButton>
                  <ResourceButton url={active.attachmentUrl} fileName={active.attachmentName} download className="lp-link">
                    Download
                  </ResourceButton>
                </div>
              )}
            </section>
            <section>
              <h3>Mark &amp; feedback</h3>
              {LOCKED.includes(active.status) ? (
                <>
                  <p>
                    <strong>
                      {active.mark ?? '—'} / {active.assignment?.totalMarks}
                    </strong>
                  </p>
                  <p>{active.feedback || 'No feedback recorded.'}</p>
                  <p className="lp-muted">This result is locked while it is under academic review.</p>
                </>
              ) : (
                <form className="lp-form" onSubmit={grade}>
                  <label>
                    Mark (out of {active.assignment?.totalMarks ?? 100})
                    <input type="number" name="mark" min={0} max={active.assignment?.totalMarks ?? 100} step="0.5" required defaultValue={active.mark ?? ''} />
                  </label>
                  <label>
                    Feedback
                    <textarea name="feedback" rows={6} defaultValue={active.feedback ?? ''} placeholder="Explain strengths and areas to improve." />
                  </label>
                  <div className="lp-actions">
                    <button type="submit" value="save" className="lp-outline" disabled={action.busy}>
                      Save mark
                    </button>
                    <button type="submit" value="ready" className="lp-primary" disabled={action.busy}>
                      Mark ready for review
                    </button>
                  </div>
                </form>
              )}
            </section>
          </div>
        </LecturerDialog>
      )}

      {confirm && (
        <LecturerDialog label="Submit results for academic review" onClose={() => setConfirm(false)}>
          <h2>Submit {ready.length} ready results?</h2>
          <p>They will be locked and sent to the Head of Programs for approval.</p>
          <ul>
            {ready.map((row) => (
              <li key={row.id}>
                {fullName(row.student?.user)} · {row.assignment?.course?.code} · {row.mark}/{row.assignment?.totalMarks}
              </li>
            ))}
          </ul>
          <div className="lp-actions">
            <button className="lp-outline" onClick={() => setConfirm(false)}>
              Cancel
            </button>
            <button
              className="lp-primary"
              disabled={action.busy}
              onClick={async () => {
                const ok = await action.run(
                  () => Promise.all(ready.map((row) => setSubmissionStatus(row.id, 'SUBMITTED_FOR_REVIEW'))),
                  `${ready.length} results submitted for academic review.`,
                );
                if (ok) {
                  setConfirm(false);
                  void inbox.reload();
                }
              }}
            >
              Submit for review
            </button>
          </div>
        </LecturerDialog>
      )}
    </div>
  );
}
