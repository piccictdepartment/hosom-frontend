'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { LecturerDialog, LecturerHero, LecturerNote, LecturerStats, LecturerTable } from '@/components/lecturer/lecturer-pages';
import { Banner, EmptyState, LoadingState, StatusPill, useAction, useLoader, useNow } from '@/components/learning/shared';
import { useConfirm } from '@/components/system-admin/admin-shared';
import { useAuth } from '@/components/providers/auth-provider';
import { fullName } from '@/lib/learning-api';
import { describeError } from '@/lib/system-admin-api';
import {
  STATE_LABELS,
  addYearClasses,
  addYearProgrammes,
  addYearTerm,
  closeAcademicYear,
  copyYearProgrammes,
  createAcademicYear,
  deleteAcademicYear,
  formatYearDate,
  listAcademicYears,
  listYearCatalogue,
  listYearCourses,
  pauseAcademicYear,
  plural,
  removeYearClass,
  removeYearProgramme,
  removeYearTerm,
  startAcademicYear,
  stateTone,
  suggestNextYear,
  syncAcademicYear,
  updateAcademicYear,
  updateYearClass,
  updateYearProgramme,
  updateYearTerm,
  yearProgress,
  type AcademicYear,
  type CatalogueCourse,
  type CatalogueProgramme,
  type EnrolmentResult,
  type ProgrammeAssignmentInput,
  type YearClass,
  type YearProgramme,
  type YearProgrammeStatus,
  type YearState,
  type YearTerm,
} from '@/lib/academic-years-api';
import './academic-years.css';

type Filter = 'all' | 'PLANNING' | 'RUNNING' | 'CLOSED';
type Dialog =
  | { kind: 'year'; year: AcademicYear | null }
  | { kind: 'programmes' }
  | { kind: 'programme'; row: YearProgramme }
  | { kind: 'classes'; row: YearProgramme }
  | { kind: 'class'; row: YearProgramme; item: YearClass }
  | { kind: 'term'; term: YearTerm | null };

const FILTERS: [Filter, string][] = [
  ['all', 'All'],
  ['PLANNING', 'Planning'],
  ['RUNNING', 'Running'],
  ['CLOSED', 'Closed'],
];
const YEARS_OF_STUDY = [1, 2, 3, 4];

function matches(state: YearState, filter: Filter) {
  if (filter === 'all') return true;
  if (filter === 'RUNNING') return state === 'ACTIVE' || state === 'PAUSED';
  return state === filter;
}

function YearPill({ state }: { state: YearState }) {
  return <StatusPill status={stateTone(state)} label={STATE_LABELS[state]} />;
}

function lecturerNames(course: { lecturers: { isPrimary: boolean; lecturer: { firstName: string; surname: string } }[] }) {
  if (!course.lecturers.length) return null;
  return [...course.lecturers]
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))
    .map((row) => fullName(row.lecturer))
    .join(', ');
}

function enrolmentNotice(name: string, result: EnrolmentResult, verb: string) {
  const skipped = result.skippedCourses.length ? ` Inactive courses were skipped: ${result.skippedCourses.join(', ')}.` : '';
  return `${name} ${verb}. ${plural(result.enrolmentsCreated, 'new enrolment')} for ${plural(result.students, 'student')}.${skipped}`;
}

/** Checklist of programmes with an optional intake capacity for each one picked. */
function ProgrammePicker({
  programmes,
  value,
  onChange,
}: {
  programmes: CatalogueProgramme[];
  value: Record<string, string>;
  onChange: (value: Record<string, string>) => void;
}) {
  if (!programmes.length) return <p className="lp-muted">Every active programme is already assigned.</p>;
  return (
    <div className="ay-picker">
      {programmes.map((programme) => {
        const picked = programme.id in value;
        return (
          <div className={`ay-pick${picked ? ' picked' : ''}`} key={programme.id}>
            <label className="ay-pick-main">
              <input
                type="checkbox"
                checked={picked}
                disabled={!programme.isActive}
                onChange={(event) => {
                  const next = { ...value };
                  if (event.target.checked) next[programme.id] = '';
                  else delete next[programme.id];
                  onChange(next);
                }}
              />
              <span>
                <strong>
                  {programme.code} · {programme.name}
                </strong>
                <small>
                  {programme.awardType}
                  {programme.duration ? ` · ${programme.duration}` : ''}
                  {!programme.isActive ? ' · inactive in the catalogue' : ''}
                </small>
              </span>
            </label>
            {picked && (
              <label className="ay-inline-field">
                Intake capacity
                <input
                  type="number"
                  min={1}
                  max={100000}
                  placeholder="Optional"
                  value={value[programme.id]}
                  onChange={(event) => onChange({ ...value, [programme.id]: event.target.value })}
                />
              </label>
            )}
          </div>
        );
      })}
    </div>
  );
}

function toAssignments(value: Record<string, string>): ProgrammeAssignmentInput[] {
  return Object.entries(value).map(([programId, capacity]) => ({ programId, intakeCapacity: capacity ? Number(capacity) : null }));
}

/** Planning → Running → Closed, with how far through its dates the year is. */
function YearTimeline({ year, now }: { year: AcademicYear; now: number }) {
  const steps: { key: string; label: string; detail: string; done: boolean; current: boolean }[] = [
    {
      key: 'plan',
      label: 'Planning',
      detail: year.startedAt ? 'Set up' : year.autoStart ? `Starts itself ${formatYearDate(year.startDate)}` : 'Starts when you start it',
      done: Boolean(year.startedAt),
      current: year.state === 'PLANNING',
    },
    {
      key: 'run',
      label: year.state === 'PAUSED' ? 'Paused' : 'Running',
      detail: year.startedAt ? `Started ${formatYearDate(year.startedAt)}` : formatYearDate(year.startDate),
      done: Boolean(year.closedAt),
      current: year.state === 'ACTIVE' || year.state === 'PAUSED',
    },
    {
      key: 'close',
      label: 'Closed',
      detail: year.closedAt ? `Closed ${formatYearDate(year.closedAt)}` : `Closes itself after ${formatYearDate(year.endDate)}`,
      done: Boolean(year.closedAt),
      current: year.state === 'CLOSED',
    },
  ];
  const progress = now ? yearProgress(year, now) : 0;
  return (
    <div className="ay-timeline">
      <ol>
        {steps.map((step) => (
          <li key={step.key} className={`${step.done ? 'done' : ''}${step.current ? ' current' : ''}`}>
            <span className="ay-dot" aria-hidden="true">
              {step.done ? '✓' : ''}
            </span>
            <strong>{step.label}</strong>
            <small>{step.detail}</small>
          </li>
        ))}
      </ol>
      {year.phase === 'IN_PROGRESS' && now > 0 && (
        <div className="ay-progress" aria-label={`${progress}% of the way through ${year.name}`}>
          <span style={{ width: `${progress}%` }} />
          <small>{progress}% through the year</small>
        </div>
      )}
    </div>
  );
}

/** What the year needs before it can start, and what will happen when it does. */
function Readiness({ year }: { year: AcademicYear }) {
  const offered = year.programs.filter((row) => row.status === 'OFFERED');
  const items: { ok: boolean; text: string; warn?: boolean }[] = [
    { ok: year.terms.length > 0, text: year.terms.length ? `${plural(year.terms.length, 'term')} set` : 'Add at least one term' },
    { ok: offered.length > 0, text: offered.length ? `${plural(offered.length, 'programme')} offered` : 'Offer at least one programme' },
    { ok: year.summary.classes > 0, text: year.summary.classes ? `${plural(year.summary.classes, 'class')} scheduled` : 'Add classes to a programme' },
  ];
  if (year.readiness.programmesWithoutClasses.length && year.summary.classes > 0) {
    items.push({ ok: false, warn: true, text: `No classes yet for ${year.readiness.programmesWithoutClasses.join(', ')} (their students will not be enrolled)` });
  }
  return (
    <div className={`ay-readiness${year.readiness.ready ? ' ready' : ''}`}>
      <div>
        <strong>{year.readiness.ready ? `${year.name} is ready to start` : `Before ${year.name} can start`}</strong>
        <ul>
          {items.map((item) => (
            <li key={item.text} className={item.ok ? 'ok' : item.warn ? 'warn' : 'todo'}>
              <span aria-hidden="true">{item.ok ? '✓' : item.warn ? '!' : '○'}</span> {item.text}
            </li>
          ))}
        </ul>
      </div>
      <p>
        {year.state === 'PAUSED'
          ? 'Resuming enrols any students who joined a programme since the year was paused.'
          : year.autoStart
            ? `On ${formatYearDate(year.startDate)} the year activates by itself and enrols about ${plural(year.summary.eligibleStudents ?? 0, 'student')} in their programme's classes.`
            : 'Automatic start is off: start the year yourself when it is ready.'}
      </p>
    </div>
  );
}

export function AcademicYearsWorkspace() {
  const { user } = useAuth();
  const canManage = user?.role === 'HEAD_OF_PROGRAMS' || user?.role === 'SYSTEM_ADMIN';
  const years = useLoader(listAcademicYears);
  const programmeCatalogue = useLoader(listYearCatalogue);
  const courseCatalogue = useLoader(listYearCourses);
  const action = useAction();
  const { confirm, dialog: confirmDialog } = useConfirm();
  const now = useNow(60_000);

  const [filter, setFilter] = useState<Filter>('all');
  const [picked, setPicked] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [programmePicks, setProgrammePicks] = useState<Record<string, string>>({});
  const [coursePicks, setCoursePicks] = useState<Record<string, string>>({});
  const [copyFrom, setCopyFrom] = useState('');

  const all = useMemo(() => years.data ?? [], [years.data]);
  const visible = all.filter((year) => matches(year.state, filter));
  const selected = all.find((year) => year.id === picked) ?? visible[0] ?? null;
  const programmes = programmeCatalogue.data ?? [];
  const courses = courseCatalogue.data ?? [];
  const running = all.find((year) => year.state === 'ACTIVE') ?? null;
  const editable = canManage && selected !== null && selected.state !== 'CLOSED';

  /** Replace one year in the list with the server's latest copy. */
  function store(year: AcademicYear) {
    years.setData(all.some((row) => row.id === year.id) ? all.map((row) => (row.id === year.id ? year : row)) : [year, ...all]);
  }

  function clearMessages() {
    action.setNotice('');
    action.setError('');
  }

  function open(next: Dialog) {
    clearMessages();
    setProgrammePicks({});
    setCoursePicks({});
    setDialog(next);
  }

  /** Runs a dialog save: keeps the dialog open with the error if it fails. */
  async function save(work: () => Promise<string>) {
    try {
      const notice = await work();
      action.setError('');
      action.setNotice(notice);
      setDialog(null);
    } catch (error) {
      action.setError(describeError(error));
    }
  }

  async function saveYear(event: FormEvent<HTMLFormElement>, editing: AcademicYear | null) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '').trim();
    const input = {
      name: text('name'),
      startDate: text('startDate'),
      endDate: text('endDate'),
      description: text('description') || null,
      autoStart: form.get('autoStart') === 'on',
    };
    await save(async () => {
      if (editing) {
        store(await updateAcademicYear(editing.id, editing.startedAt ? { endDate: input.endDate, description: input.description, autoStart: input.autoStart } : input));
        return `${editing.name} updated.`;
      }
      const created = await createAcademicYear({ ...input, terms: Number(form.get('terms') ?? 2), programs: toAssignments(programmePicks) });
      store(created);
      setPicked(created.id);
      void programmeCatalogue.reload();
      return `${created.name} created with ${plural(created.summary.terms, 'term')} and ${plural(created.summary.programmes, 'programme')}. Next, add the classes for each programme.`;
    });
  }

  async function saveTerm(event: FormEvent<HTMLFormElement>, term: YearTerm | null) {
    event.preventDefault();
    if (!selected) return;
    const form = new FormData(event.currentTarget);
    const input = {
      label: String(form.get('label') ?? '').trim(),
      startDate: String(form.get('startDate') ?? ''),
      endDate: String(form.get('endDate') ?? ''),
    };
    await save(async () => {
      store(term ? await updateYearTerm(selected.id, term.id, input) : await addYearTerm(selected.id, input));
      return term ? `${input.label} updated.` : `${input.label} added to ${selected.name}.`;
    });
  }

  async function saveProgramme(event: FormEvent<HTMLFormElement>, row: YearProgramme) {
    event.preventDefault();
    if (!selected) return;
    const form = new FormData(event.currentTarget);
    const capacity = String(form.get('intakeCapacity') ?? '').trim();
    await save(async () => {
      store(
        await updateYearProgramme(selected.id, row.id, {
          status: String(form.get('status')) as YearProgrammeStatus,
          intakeCapacity: capacity ? Number(capacity) : null,
          notes: String(form.get('notes') ?? '').trim() || null,
        }),
      );
      return `${row.program.code} updated for ${selected.name}.`;
    });
  }

  async function saveClasses(event: FormEvent<HTMLFormElement>, row: YearProgramme) {
    event.preventDefault();
    if (!selected) return;
    const form = new FormData(event.currentTarget);
    const picks = Object.entries(coursePicks).map(([courseId, value]) => ({ courseId, yearOfStudy: value ? Number(value) : null }));
    await save(async () => {
      const result = await addYearClasses(selected.id, {
        yearProgramId: row.id,
        termId: String(form.get('termId')),
        courses: picks,
        notes: String(form.get('notes') ?? '').trim() || null,
      });
      store(result.year);
      const enrolled = result.enrolment ? ` ${plural(result.enrolment.enrolmentsCreated, 'student enrolment')} added straight away.` : '';
      return `${plural(picks.length, 'class')} added to ${row.program.code}.${enrolled}`;
    });
  }

  async function saveClass(event: FormEvent<HTMLFormElement>, item: YearClass) {
    event.preventDefault();
    if (!selected) return;
    const form = new FormData(event.currentTarget);
    const year = String(form.get('yearOfStudy') ?? '');
    await save(async () => {
      store(
        await updateYearClass(selected.id, item.id, {
          termId: String(form.get('termId')),
          yearOfStudy: year ? Number(year) : null,
          notes: String(form.get('notes') ?? '').trim() || null,
        }),
      );
      return `${item.course.code} updated.`;
    });
  }

  function startYear(year: AcademicYear) {
    const resuming = year.state === 'PAUSED';
    confirm({
      title: `${resuming ? 'Resume' : 'Start'} ${year.name}?`,
      body: (
        <p>
          {year.name} becomes the active academic year and its current term becomes the school&apos;s current period. Students in the{' '}
          {plural(year.summary.offered, 'offered programme')} (about {plural(year.summary.eligibleStudents ?? 0, 'student')}) are enrolled in
          their programme&apos;s {plural(year.summary.classes, 'class')} now.
        </p>
      ),
      confirmLabel: resuming ? 'Resume year' : 'Start year now',
      onConfirm: async () => {
        await action.run(async () => {
          const result = await startAcademicYear(year.id);
          store(result.year);
          action.setNotice(enrolmentNotice(year.name, result.enrolment, resuming ? 'resumed' : 'started'));
        });
      },
    });
  }

  const suggestion = suggestNextYear(all);
  const unassigned = selected ? programmes.filter((programme) => !selected.programs.some((row) => row.programId === programme.id)) : [];

  return (
    <div className="lp-page sa-page">
      <h1>Academic Years</h1>
      <LecturerHero
        eyebrow="ACADEMIC YEARS · TERMS · CLASSES"
        title="Plan the year, place the classes, and let it start on time."
        copy="Create an academic year with its terms, choose the programmes offered, and add each programme's classes. On the start date the year activates and students are enrolled in their classes; when it ends, it closes and their courses are completed."
        action={
          canManage && (
            <button className="lp-primary" onClick={() => open({ kind: 'year', year: null })}>
              + New academic year
            </button>
          )
        }
      />
      <LecturerStats
        items={[
          ['Academic years', all.length],
          ['Active year', running?.name ?? '—'],
          ['Classes this year', running?.summary.classes ?? '—'],
          ['Students enrolled this year', running?.summary.enrolledStudents ?? '—'],
        ]}
      />
      {!canManage && (
        <LecturerNote title="View only">
          The Head of Programs creates and runs academic years. You can follow every year, its programmes and classes here.
        </LecturerNote>
      )}
      <Banner notice={action.notice} error={!dialog ? action.error || years.error || programmeCatalogue.error : years.error} onClear={clearMessages} />

      {years.loading && !years.data ? (
        <LoadingState label="Loading academic years…" />
      ) : !all.length ? (
        <EmptyState
          title="No academic years yet"
          action={
            canManage && (
              <button className="lp-primary" onClick={() => open({ kind: 'year', year: null })}>
                Create {suggestion.name}
              </button>
            )
          }
        >
          {canManage ? 'Create the first academic year, then add its programmes and classes.' : 'The Head of Programs has not created an academic year yet.'}
        </EmptyState>
      ) : (
        <div className="ay-layout">
          <section className="lp-panel ay-list">
            <div className="ll-tabs" role="tablist" aria-label="Filter academic years">
              {FILTERS.map(([value, label]) => (
                <button key={value} type="button" role="tab" aria-selected={filter === value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>
                  {label}
                </button>
              ))}
            </div>
            {visible.length ? (
              <ul>
                {visible.map((year) => (
                  <li key={year.id}>
                    <button type="button" className={`ay-year${selected?.id === year.id ? ' selected' : ''}`} onClick={() => setPicked(year.id)} aria-pressed={selected?.id === year.id}>
                      <span className="ay-year-head">
                        <strong>{year.name}</strong>
                        <YearPill state={year.state} />
                      </span>
                      <small>
                        {formatYearDate(year.startDate)} – {formatYearDate(year.endDate)}
                      </small>
                      <small>
                        {plural(year.summary.offered, 'programme')} · {plural(year.summary.classes, 'class')}
                        {year.summary.enrolledStudents ? ` · ${plural(year.summary.enrolledStudents, 'student')}` : ''}
                      </small>
                      {year.nextEvent?.type === 'AUTO_START' && <small className="ay-next">Starts automatically {formatYearDate(year.nextEvent.date)}</small>}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="lp-muted">No {FILTERS.find(([value]) => value === filter)?.[1].toLowerCase()} academic years.</p>
            )}
          </section>

          {selected && (
            <section className="lp-panel">
              <div className="lp-panel-heading">
                <div>
                  <h2>
                    {selected.name} <YearPill state={selected.state} />
                  </h2>
                  <p>
                    {formatYearDate(selected.startDate)} – {formatYearDate(selected.endDate)}
                    {selected.createdBy ? ` · created by ${fullName(selected.createdBy)}` : ''}
                  </p>
                </div>
                {canManage && selected.state !== 'CLOSED' && (
                  <div className="ll-row-actions">
                    <button type="button" className="lp-outline" onClick={() => open({ kind: 'year', year: selected })}>
                      Edit
                    </button>
                    {selected.state === 'ACTIVE' && (
                      <>
                        <button
                          type="button"
                          className="lp-outline"
                          disabled={action.busy}
                          onClick={() =>
                            void action.run(async () => {
                              const result = await syncAcademicYear(selected.id);
                              store(result.year);
                              action.setNotice(enrolmentNotice(selected.name, result.enrolment, 'enrolments updated'));
                            })
                          }
                        >
                          Update enrolments
                        </button>
                        <button
                          type="button"
                          className="lp-outline"
                          onClick={() =>
                            confirm({
                              title: `Deactivate ${selected.name}?`,
                              body: <p>The year is paused: enrolments stay as they are, but no new students are enrolled until you resume it.</p>,
                              confirmLabel: 'Deactivate',
                              onConfirm: async () => {
                                await action.run(async () => store(await pauseAcademicYear(selected.id)), `${selected.name} deactivated.`);
                              },
                            })
                          }
                        >
                          Deactivate
                        </button>
                      </>
                    )}
                    {selected.state !== 'ACTIVE' && (
                      <button type="button" className="lp-primary" disabled={action.busy || !selected.readiness.ready} title={selected.readiness.blockers.join('; ')} onClick={() => startYear(selected)}>
                        {selected.state === 'PAUSED' ? 'Resume' : 'Start now'}
                      </button>
                    )}
                    {selected.startedAt ? (
                      <button
                        type="button"
                        className="lp-link ll-danger-link"
                        onClick={() =>
                          confirm({
                            title: `Close ${selected.name}?`,
                            body: (
                              <p>
                                Every active enrolment in {selected.name} is marked completed, the year becomes read-only and students see it under
                                their previous years. This cannot be undone. Years also close by themselves after {formatYearDate(selected.endDate)}.
                              </p>
                            ),
                            confirmLabel: 'Close academic year',
                            danger: true,
                            onConfirm: async () => {
                              await action.run(async () => {
                                const result = await closeAcademicYear(selected.id);
                                store(result.year);
                                action.setNotice(`${selected.name} closed. ${plural(result.enrolmentsCompleted, 'enrolment')} marked completed.`);
                              });
                            },
                          })
                        }
                      >
                        Close year
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="lp-link ll-danger-link"
                        onClick={() =>
                          confirm({
                            title: `Delete ${selected.name}?`,
                            body: (
                              <p>
                                The academic year, its {plural(selected.summary.terms, 'term')}, {plural(selected.summary.programmes, 'programme assignment')} and{' '}
                                {plural(selected.summary.classes, 'class')} are permanently deleted. Programmes and courses stay in their catalogues. This
                                cannot be undone.
                              </p>
                            ),
                            confirmLabel: 'Delete academic year',
                            danger: true,
                            onConfirm: async () => {
                              const ok = await action.run(() => deleteAcademicYear(selected.id), `${selected.name} deleted.`);
                              if (ok) {
                                years.setData(all.filter((row) => row.id !== selected.id));
                                setPicked(null);
                                void programmeCatalogue.reload();
                              }
                            },
                          })
                        }
                      >
                        Delete
                      </button>
                    )}
                  </div>
                )}
              </div>

              {selected.description && <p className="ay-description">{selected.description}</p>}
              <YearTimeline year={selected} now={now} />
              {(selected.state === 'PLANNING' || selected.state === 'PAUSED') && <Readiness year={selected} />}
              {selected.state === 'CLOSED' && (
                <p className="ay-closed-note">This year is closed. Its programmes, classes and enrolments are kept as a record and can no longer be changed.</p>
              )}

              <div className="ay-facts">
                <div>
                  <span>Terms</span>
                  <strong>{selected.summary.terms}</strong>
                </div>
                <div>
                  <span>Programmes offered</span>
                  <strong>{selected.summary.offered}</strong>
                </div>
                <div>
                  <span>Classes</span>
                  <strong>{selected.summary.classes}</strong>
                </div>
                <div>
                  <span>{selected.startedAt ? 'Students enrolled' : 'Students to enrol'}</span>
                  <strong>{selected.startedAt ? selected.summary.enrolledStudents : (selected.summary.eligibleStudents ?? '—')}</strong>
                </div>
              </div>

              <div className="ay-section-head">
                <h3>Terms</h3>
                {editable && (
                  <button type="button" className="lp-outline" onClick={() => open({ kind: 'term', term: null })}>
                    + Add term
                  </button>
                )}
              </div>
              {selected.terms.length ? (
                <div className="ay-terms">
                  {selected.terms.map((term) => {
                    const classCount = selected.programs.reduce((sum, row) => sum + row.classes.filter((item) => item.termId === term.id).length, 0);
                    return (
                      <div key={term.id} className={`ay-term${term.isCurrent ? ' current' : ''}`}>
                        <span className="ay-term-head">
                          <strong>{term.semester}</strong>
                          {term.isCurrent && <StatusPill status="LIVE" label="Current" />}
                        </span>
                        <small>
                          {formatYearDate(term.startDate)} – {formatYearDate(term.endDate)}
                        </small>
                        <small>{plural(classCount, 'class')}</small>
                        {editable && (
                          <span className="ll-row-actions">
                            <button type="button" className="lp-link" onClick={() => open({ kind: 'term', term })}>
                              Edit
                            </button>
                            {!classCount && (
                              <button
                                type="button"
                                className="lp-link ll-danger-link"
                                onClick={() =>
                                  confirm({
                                    title: `Remove ${term.semester}?`,
                                    body: <p>{term.name} is removed from {selected.name}.</p>,
                                    confirmLabel: 'Remove term',
                                    danger: true,
                                    onConfirm: async () => {
                                      await action.run(async () => store(await removeYearTerm(selected.id, term.id)), `${term.semester} removed.`);
                                    },
                                  })
                                }
                              >
                                Remove
                              </button>
                            )}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="lp-muted">No terms yet. Add a term before placing classes.</p>
              )}

              <div className="ay-section-head">
                <h3>Programmes and classes</h3>
                {editable && (
                  <div className="ll-row-actions">
                    {all.length > 1 && (
                      <>
                        <select aria-label="Copy programmes and classes from another year" value={copyFrom} onChange={(event) => setCopyFrom(event.target.value)}>
                          <option value="">Copy from another year…</option>
                          {all
                            .filter((year) => year.id !== selected.id)
                            .map((year) => (
                              <option key={year.id} value={year.id}>
                                {year.name} ({plural(year.summary.programmes, 'programme')}, {plural(year.summary.classes, 'class')})
                              </option>
                            ))}
                        </select>
                        <button
                          type="button"
                          className="lp-outline"
                          disabled={!copyFrom || action.busy}
                          onClick={async () => {
                            await action.run(async () => {
                              const result = await copyYearProgrammes(selected.id, copyFrom);
                              store(result.year);
                              action.setNotice(
                                result.copied || result.classesCopied
                                  ? `Copied ${plural(result.copied, 'programme')} and ${plural(result.classesCopied, 'class')} into ${selected.name}.`
                                  : `Nothing to copy: ${selected.name} already has those programmes and classes.`,
                              );
                            });
                            setCopyFrom('');
                          }}
                        >
                          Copy
                        </button>
                      </>
                    )}
                    <button type="button" className="lp-primary" disabled={!unassigned.some((programme) => programme.isActive)} onClick={() => open({ kind: 'programmes' })}>
                      + Add programmes
                    </button>
                  </div>
                )}
              </div>

              {selected.programs.length ? (
                selected.programs.map((row) => (
                  <article key={row.id} className={`ay-programme${row.status === 'SUSPENDED' ? ' suspended' : ''}`}>
                    <header>
                      <div>
                        <strong>
                          {row.program.code} · {row.program.name}
                        </strong>
                        <small>
                          {row.program.awardType}
                          {row.intakeCapacity ? ` · intake capacity ${row.intakeCapacity}` : ''}
                          {selected.startedAt
                            ? ` · ${plural(row.enrolledStudents, 'student')} enrolled`
                            : row.eligibleStudents !== null
                              ? ` · ${plural(row.eligibleStudents, 'student')} to enrol`
                              : ''}
                          {row.notes ? ` · ${row.notes}` : ''}
                        </small>
                      </div>
                      <div className="ll-row-actions">
                        <StatusPill status={row.status === 'OFFERED' ? 'ACTIVE' : 'SUSPENDED'} label={row.status === 'OFFERED' ? 'Offered' : 'Suspended'} />
                        {editable && (
                          <>
                            <button type="button" className="lp-outline" disabled={!selected.terms.length} onClick={() => open({ kind: 'classes', row })}>
                              + Add classes
                            </button>
                            <button type="button" className="lp-link" onClick={() => open({ kind: 'programme', row })}>
                              Edit
                            </button>
                            <button
                              type="button"
                              className="lp-link ll-danger-link"
                              onClick={() =>
                                confirm({
                                  title: `Remove ${row.program.code} from ${selected.name}?`,
                                  body: (
                                    <p>
                                      {row.program.name} and its {plural(row.classes.length, 'class')} are taken out of {selected.name}.
                                      {selected.startedAt ? ' Students still enrolled in those classes are marked as dropped.' : ''} The programme stays in the
                                      catalogue and in other years.
                                    </p>
                                  ),
                                  confirmLabel: 'Remove programme',
                                  danger: true,
                                  onConfirm: async () => {
                                    await action.run(async () => {
                                      const result = await removeYearProgramme(selected.id, row.id);
                                      store(result.year);
                                      action.setNotice(`${row.program.code} removed from ${selected.name}.${result.dropped ? ` ${plural(result.dropped, 'enrolment')} dropped.` : ''}`);
                                    });
                                    void programmeCatalogue.reload();
                                  },
                                })
                              }
                            >
                              Remove
                            </button>
                          </>
                        )}
                      </div>
                    </header>
                    {row.classes.length ? (
                      <LecturerTable headings={['Course', 'Term', 'Year of study', 'Lecturer', selected.startedAt ? 'Enrolled' : 'Credits', ...(editable ? ['Actions'] : [])]}>
                        {row.classes.map((item) => (
                          <tr key={item.id}>
                            <td>
                              <strong>{item.course.code}</strong>
                              <small>{item.course.title}</small>
                              {item.course.status !== 'ACTIVE' && <small className="ay-warn-text">Course is {item.course.status.toLowerCase()}: students will not be enrolled</small>}
                            </td>
                            <td>{item.term.semester}</td>
                            <td>{item.yearOfStudy ? `Year ${item.yearOfStudy}` : 'All years'}</td>
                            <td>{lecturerNames(item.course) ?? <span className="ay-warn-text">No lecturer yet</span>}</td>
                            <td>{selected.startedAt ? item.enrolled : item.course.credits}</td>
                            {editable && (
                              <td>
                                <div className="ll-row-actions">
                                  <button type="button" className="lp-link" onClick={() => open({ kind: 'class', row, item })}>
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    className="lp-link ll-danger-link"
                                    onClick={() =>
                                      confirm({
                                        title: `Remove ${item.course.code}?`,
                                        body: (
                                          <p>
                                            {item.course.title} is no longer taught to {row.program.code} in {selected.name}.
                                            {item.enrolled ? ` The ${plural(item.enrolled, 'student')} enrolled are marked as dropped.` : ''}
                                          </p>
                                        ),
                                        confirmLabel: 'Remove class',
                                        danger: true,
                                        onConfirm: async () => {
                                          await action.run(async () => {
                                            const result = await removeYearClass(selected.id, item.id);
                                            store(result.year);
                                            action.setNotice(`${item.course.code} removed.${result.dropped ? ` ${plural(result.dropped, 'enrolment')} dropped.` : ''}`);
                                          });
                                        },
                                      })
                                    }
                                  >
                                    Remove
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        ))}
                      </LecturerTable>
                    ) : (
                      <p className="ay-empty-classes">No classes yet. {editable ? 'Add the courses this programme takes in each term.' : ''}</p>
                    )}
                  </article>
                ))
              ) : (
                <EmptyState title="No programmes assigned yet">Add the programmes the school offers in {selected.name}, then add their classes.</EmptyState>
              )}
            </section>
          )}
        </div>
      )}

      <LecturerNote title="How academic years work">
        Each year has its own terms, programmes and classes, so planning 2027/2028 never changes 2026/2027. On the start date the year activates by
        itself, the current term becomes the school&apos;s current period, and every active student of an offered programme is enrolled in that
        programme&apos;s classes (a class set to a year of study only takes students in that year). Students who join later are picked up
        automatically. After the end date the year closes, its enrolments are completed, and students see it under their previous years.
      </LecturerNote>

      {dialog?.kind === 'year' && (
        <YearDialog
          year={dialog.year}
          suggestion={suggestion}
          error={action.error}
          programmes={programmes}
          programmesLoading={programmeCatalogue.loading && !programmeCatalogue.data}
          picks={programmePicks}
          onPicks={setProgrammePicks}
          onSubmit={(event) => void saveYear(event, dialog.year)}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.kind === 'programmes' && selected && (
        <LecturerDialog label={`Add programmes to ${selected.name}`} onClose={() => setDialog(null)} wide>
          <h2>Add programmes to {selected.name}</h2>
          <Banner error={action.error} />
          <ProgrammePicker programmes={unassigned} value={programmePicks} onChange={setProgrammePicks} />
          <div className="lp-actions">
            <button
              className="lp-primary"
              type="button"
              disabled={!Object.keys(programmePicks).length}
              onClick={() =>
                void save(async () => {
                  store(await addYearProgrammes(selected.id, toAssignments(programmePicks)));
                  void programmeCatalogue.reload();
                  return `Added ${plural(Object.keys(programmePicks).length, 'programme')} to ${selected.name}.`;
                })
              }
            >
              Add {plural(Object.keys(programmePicks).length, 'programme')}
            </button>
            <button className="lp-outline" type="button" onClick={() => setDialog(null)}>
              Cancel
            </button>
          </div>
        </LecturerDialog>
      )}

      {dialog?.kind === 'programme' && selected && (
        <LecturerDialog label={`Edit ${dialog.row.program.code}`} onClose={() => setDialog(null)}>
          <h2>
            {dialog.row.program.code} in {selected.name}
          </h2>
          <p className="lp-muted">{dialog.row.program.name}</p>
          <Banner error={action.error} />
          <form className="lp-form" onSubmit={(event) => void saveProgramme(event, dialog.row)}>
            <div className="lp-form-grid">
              <label>
                Status
                <select name="status" defaultValue={dialog.row.status}>
                  <option value="OFFERED">Offered</option>
                  <option value="SUSPENDED">Suspended (students are not enrolled)</option>
                </select>
              </label>
              <label>
                Intake capacity
                <input name="intakeCapacity" type="number" min={1} max={100000} defaultValue={dialog.row.intakeCapacity ?? ''} placeholder="No limit set" />
              </label>
            </div>
            <label>
              Notes
              <textarea name="notes" rows={3} maxLength={1000} defaultValue={dialog.row.notes ?? ''} placeholder="Mode of delivery, campus, conditions…" />
            </label>
            <div className="lp-actions">
              <button className="lp-primary" type="submit">
                Save
              </button>
              <button className="lp-outline" type="button" onClick={() => setDialog(null)}>
                Cancel
              </button>
            </div>
          </form>
        </LecturerDialog>
      )}

      {dialog?.kind === 'classes' && selected && (
        <ClassesDialog
          year={selected}
          row={dialog.row}
          courses={courses}
          coursesLoading={courseCatalogue.loading && !courseCatalogue.data}
          picks={coursePicks}
          onPicks={setCoursePicks}
          error={action.error}
          onSubmit={(event) => void saveClasses(event, dialog.row)}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.kind === 'class' && selected && (
        <LecturerDialog label={`Edit ${dialog.item.course.code}`} onClose={() => setDialog(null)}>
          <h2>
            {dialog.item.course.code} for {dialog.row.program.code}
          </h2>
          <p className="lp-muted">{dialog.item.course.title}</p>
          <Banner error={action.error} />
          <form className="lp-form" onSubmit={(event) => void saveClass(event, dialog.item)}>
            <div className="lp-form-grid">
              <label>
                Term
                <select name="termId" defaultValue={dialog.item.termId} disabled={dialog.item.enrolled > 0}>
                  {selected.terms.map((term) => (
                    <option key={term.id} value={term.id}>
                      {term.semester}
                    </option>
                  ))}
                </select>
                {dialog.item.enrolled > 0 && <input type="hidden" name="termId" value={dialog.item.termId} />}
              </label>
              <label>
                Year of study
                <select name="yearOfStudy" defaultValue={dialog.item.yearOfStudy ?? ''}>
                  <option value="">All years</option>
                  {YEARS_OF_STUDY.map((value) => (
                    <option key={value} value={value}>
                      Year {value}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {dialog.item.enrolled > 0 && <p className="lp-muted">Students are already enrolled, so this class stays in {dialog.item.term.semester}.</p>}
            <label>
              Notes
              <textarea name="notes" rows={2} maxLength={1000} defaultValue={dialog.item.notes ?? ''} placeholder="Optional" />
            </label>
            <div className="lp-actions">
              <button className="lp-primary" type="submit">
                Save
              </button>
              <button className="lp-outline" type="button" onClick={() => setDialog(null)}>
                Cancel
              </button>
            </div>
          </form>
        </LecturerDialog>
      )}

      {dialog?.kind === 'term' && selected && (
        <LecturerDialog label={dialog.term ? `Edit ${dialog.term.semester}` : 'Add a term'} onClose={() => setDialog(null)}>
          <h2>{dialog.term ? `Edit ${dialog.term.semester}` : `Add a term to ${selected.name}`}</h2>
          <Banner error={action.error} />
          <form className="lp-form" onSubmit={(event) => void saveTerm(event, dialog.term)}>
            <label>
              Name
              <input name="label" required maxLength={40} defaultValue={dialog.term?.semester ?? `Term ${selected.terms.length + 1}`} placeholder="Semester 1" />
            </label>
            <div className="lp-form-grid">
              <label>
                Start date
                <input name="startDate" type="date" required min={selected.startDate.slice(0, 10)} max={selected.endDate.slice(0, 10)} defaultValue={dialog.term?.startDate?.slice(0, 10) ?? ''} />
              </label>
              <label>
                End date
                <input name="endDate" type="date" required min={selected.startDate.slice(0, 10)} max={selected.endDate.slice(0, 10)} defaultValue={dialog.term?.endDate?.slice(0, 10) ?? ''} />
              </label>
            </div>
            <p className="lp-muted">
              Terms sit within {formatYearDate(selected.startDate)} – {formatYearDate(selected.endDate)} and cannot overlap.
            </p>
            <div className="lp-actions">
              <button className="lp-primary" type="submit">
                {dialog.term ? 'Save term' : 'Add term'}
              </button>
              <button className="lp-outline" type="button" onClick={() => setDialog(null)}>
                Cancel
              </button>
            </div>
          </form>
        </LecturerDialog>
      )}
      {confirmDialog}
    </div>
  );
}

function YearDialog({
  year,
  suggestion,
  error,
  programmes,
  programmesLoading,
  picks,
  onPicks,
  onSubmit,
  onClose,
}: {
  year: AcademicYear | null;
  suggestion: { name: string; startDate: string; endDate: string };
  error: string;
  programmes: CatalogueProgramme[];
  programmesLoading: boolean;
  picks: Record<string, string>;
  onPicks: (value: Record<string, string>) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}) {
  const started = Boolean(year?.startedAt);
  return (
    <LecturerDialog label={year ? `Edit ${year.name}` : 'New academic year'} onClose={onClose} wide={!year}>
      <h2>{year ? `Edit ${year.name}` : 'New academic year'}</h2>
      <Banner error={error} />
      <form className="lp-form" onSubmit={onSubmit}>
        <div className="lp-form-grid">
          <label>
            Academic year
            <input name="name" required pattern="\d{4}/\d{4}" title="For example 2026/2027" defaultValue={year?.name ?? suggestion.name} placeholder="2026/2027" disabled={started} />
          </label>
          {!year ? (
            <label>
              Terms
              <select name="terms" defaultValue="2">
                <option value="1">One (full year)</option>
                <option value="2">Two semesters</option>
                <option value="3">Three terms</option>
                <option value="4">Four terms</option>
              </select>
            </label>
          ) : (
            <span />
          )}
          <label>
            Start date
            <input name="startDate" type="date" required defaultValue={year?.startDate.slice(0, 10) ?? suggestion.startDate} disabled={started} />
          </label>
          <label>
            End date
            <input name="endDate" type="date" required defaultValue={year?.endDate.slice(0, 10) ?? suggestion.endDate} />
          </label>
        </div>
        {!year && <p className="lp-muted">The terms split the year evenly; you can adjust their dates afterwards.</p>}
        {started && <p className="lp-muted">The name and start date are fixed once a year has started.</p>}
        <label>
          Description
          <textarea name="description" rows={2} maxLength={2000} defaultValue={year?.description ?? ''} placeholder="Optional notes for this year" />
        </label>
        {!year && (
          <fieldset className="ay-fieldset">
            <legend>Programmes offered in this year</legend>
            {programmesLoading ? <LoadingState /> : <ProgrammePicker programmes={programmes} value={picks} onChange={onPicks} />}
          </fieldset>
        )}
        {!year?.startedAt && (
          <label className="lp-check">
            <input type="checkbox" name="autoStart" defaultChecked={year?.autoStart ?? true} /> Start automatically on the start date (activate the year and enrol
            students in their classes)
          </label>
        )}
        {year?.startedAt && <input type="hidden" name="autoStart" value={year.autoStart ? 'on' : ''} />}
        <div className="lp-actions">
          <button className="lp-primary" type="submit">
            {year ? 'Save changes' : 'Create academic year'}
          </button>
          <button className="lp-outline" type="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </LecturerDialog>
  );
}

function ClassesDialog({
  year,
  row,
  courses,
  coursesLoading,
  picks,
  onPicks,
  error,
  onSubmit,
  onClose,
}: {
  year: AcademicYear;
  row: YearProgramme;
  courses: CatalogueCourse[];
  coursesLoading: boolean;
  picks: Record<string, string>;
  onPicks: (value: Record<string, string>) => void;
  error: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}) {
  const taken = new Set(row.classes.map((item) => item.courseId));
  const available = courses.filter((course) => course.status === 'ACTIVE' && (!course.programId || course.programId === row.programId) && !taken.has(course.id));
  const ownFirst = [...available].sort((a, b) => Number(Boolean(b.programId)) - Number(Boolean(a.programId)) || a.code.localeCompare(b.code));
  const currentTerm = year.terms.find((term) => term.isCurrent) ?? year.terms[0];
  const count = Object.keys(picks).length;

  return (
    <LecturerDialog label={`Add classes to ${row.program.code}`} onClose={onClose} wide>
      <h2>
        Add classes to {row.program.code} · {year.name}
      </h2>
      <p className="lp-muted">Choose the courses {row.program.name} students take, and the term they are taught in.</p>
      <Banner error={error} />
      <form className="lp-form" onSubmit={onSubmit}>
        <label>
          Term
          <select name="termId" defaultValue={currentTerm?.id}>
            {year.terms.map((term) => (
              <option key={term.id} value={term.id}>
                {term.semester} ({formatYearDate(term.startDate)} – {formatYearDate(term.endDate)})
              </option>
            ))}
          </select>
        </label>
        <fieldset className="ay-fieldset">
          <legend>Courses</legend>
          {coursesLoading ? (
            <LoadingState />
          ) : ownFirst.length ? (
            <div className="ay-picker">
              {ownFirst.map((course) => {
                const isPicked = course.id in picks;
                const lecturers = lecturerNames(course);
                return (
                  <div className={`ay-pick${isPicked ? ' picked' : ''}`} key={course.id}>
                    <label className="ay-pick-main">
                      <input
                        type="checkbox"
                        checked={isPicked}
                        onChange={(event) => {
                          const next = { ...picks };
                          if (event.target.checked) next[course.id] = '';
                          else delete next[course.id];
                          onPicks(next);
                        }}
                      />
                      <span>
                        <strong>
                          {course.code} · {course.title}
                        </strong>
                        <small>
                          {plural(course.credits, 'credit')} · {course.program ? course.program.code : 'shared course'} · {lecturers ?? 'no lecturer yet'}
                        </small>
                      </span>
                    </label>
                    {isPicked && (
                      <label className="ay-inline-field">
                        Year of study
                        <select value={picks[course.id]} onChange={(event) => onPicks({ ...picks, [course.id]: event.target.value })}>
                          <option value="">All years</option>
                          {YEARS_OF_STUDY.map((value) => (
                            <option key={value} value={value}>
                              Year {value}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="lp-muted">
              No more active courses for {row.program.code}. Add courses to the programme under Courses, then come back to place them here.
            </p>
          )}
        </fieldset>
        <label>
          Notes
          <input name="notes" maxLength={1000} placeholder="Optional, e.g. evening cohort" />
        </label>
        {year.state === 'ACTIVE' && row.status === 'OFFERED' && <p className="lp-muted">This year is running: the programme&apos;s students are enrolled in new classes straight away.</p>}
        <div className="lp-actions">
          <button className="lp-primary" type="submit" disabled={!count}>
            Add {plural(count, 'class')}
          </button>
          <button className="lp-outline" type="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </LecturerDialog>
  );
}
