'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { LecturerDialog, LecturerHero, LecturerNote, LecturerTable } from '@/components/lecturer/lecturer-pages';
import { Banner, EmptyState, LoadingState, useAction, useLoader } from '@/components/learning/shared';
import { useConfirm } from '@/components/system-admin/admin-shared';
import { listAcademicYears, type YearClass } from '@/lib/academic-years-api';
import {
  createTimetableSlot,
  deleteTimetableSlot,
  getAcademicYearDetail,
  getYearTimetable,
  MODE_LABELS,
  publishTimetable,
  toMinutes,
  updateTimetableSlot,
  WEEKDAYS,
  type SlotInput,
  type SlotKind,
  type SlotMode,
  type TimetableSlot,
} from '@/lib/timetable-api';
import { courseTone, examDateLabel, placeLabel, WeekGrid } from './week-grid';
import './timetable.css';

const NO_INTAKE = 'none';

type Draft = {
  slot: TimetableSlot | null;
  kind: SlotKind;
  classId: string;
  dayOfWeek: number;
  examDate: string;
  startTime: string;
  endTime: string;
  mode: SlotMode;
  venue: string;
  meetingUrl: string;
  lecturerId: string;
  notes: string;
};

const plusHours = (time: string, hours: number) => {
  const total = Math.min(23 * 60 + 59, toMinutes(time) + hours * 60);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};
const hoursOf = (slot: TimetableSlot) => (toMinutes(slot.endTime) - toMinutes(slot.startTime)) / 60;
const fmtHours = (value: number) => `${Number.isInteger(value) ? value : value.toFixed(1)} h`;

export function TimetableBuilder() {
  const years = useLoader(listAcademicYears, []);
  const openYears = useMemo(() => (years.data ?? []).filter((year) => !year.closedAt), [years.data]);
  const [pickedYear, setYearId] = useState('');
  const yearId = pickedYear || (openYears.find((year) => year.isActive) ?? openYears[0])?.id || '';

  if (years.loading && !years.data) return <LoadingState label="Loading academic years…" />;
  if (years.error) return <Banner error={years.error} />;

  return (
    <div className="lp-page tt-page">
      <LecturerHero
        eyebrow="ACADEMICS · TIMETABLE"
        title="Build the timetable"
        copy="Place each intake's courses into the week and set exam dates. Sessions stay as drafts until you publish them; students and lecturers are notified when they go live or change."
        action={
          openYears.length > 0 ? (
            <label className="tt-year-pick">
              Academic year
              <select value={yearId} onChange={(event) => setYearId(event.target.value)}>
                {openYears.map((year) => (
                  <option key={year.id} value={year.id}>
                    {year.name}
                    {year.isActive ? ' · running' : year.startedAt ? ' · paused' : ' · planning'}
                  </option>
                ))}
              </select>
            </label>
          ) : undefined
        }
      />
      {openYears.length === 0 ? (
        <EmptyState title="No open academic year">
          The Head of Programs sets up academic years, their programmes, intakes and semester courses. Once a year exists, its courses can be timetabled here.
        </EmptyState>
      ) : (
        <YearBuilder key={yearId} yearId={yearId} />
      )}
    </div>
  );
}

function YearBuilder({ yearId }: { yearId: string }) {
  const year = useLoader(() => getAcademicYearDetail(yearId), [yearId]);
  const timetable = useLoader(() => getYearTimetable(yearId), [yearId]);
  const action = useAction();
  const { confirm, dialog: confirmDialog } = useConfirm();

  const [programmeId, setProgrammeId] = useState('');
  const [intakeKey, setIntakeKey] = useState('');
  const [termId, setTermId] = useState('');
  const [view, setView] = useState<SlotKind>('CLASS');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const programmes = useMemo(() => (year.data?.programs ?? []).filter((row) => row.status === 'OFFERED'), [year.data]);
  const programme = programmes.find((row) => row.id === programmeId) ?? programmes[0];
  const hasLegacy = Boolean(programme?.classes.some((item) => !item.yearIntakeId));
  const intakeOptions = [
    ...(programme?.intakes ?? []).map((intake) => ({ key: intake.id, label: intake.name })),
    ...(hasLegacy ? [{ key: NO_INTAKE, label: 'All students (courses without an intake)' }] : []),
  ];
  const intake = intakeOptions.find((option) => option.key === intakeKey) ?? intakeOptions[0];
  const terms = year.data?.terms ?? [];
  const term = terms.find((row) => row.id === termId) ?? terms[0];

  const classes: YearClass[] = useMemo(
    () =>
      (programme?.classes ?? [])
        .filter((item) => (intake?.key === NO_INTAKE ? !item.yearIntakeId : item.yearIntakeId === intake?.key) && item.termId === term?.id)
        .sort((a, b) => a.course.code.localeCompare(b.course.code)),
    [programme, intake, term],
  );
  const classIds = new Set(classes.map((item) => item.id));
  const allSlots = useMemo(() => timetable.data?.slots ?? [], [timetable.data]);
  const scoped = allSlots.filter((slot) => classIds.has(slot.classId));
  const weekly = scoped.filter((slot) => slot.kind === 'CLASS');
  const exams = scoped
    .filter((slot) => slot.kind === 'EXAM')
    .sort((a, b) => (a.examDate ?? '').localeCompare(b.examDate ?? '') || a.startTime.localeCompare(b.startTime));
  const drafts = scoped.filter((slot) => slot.status === 'DRAFT').length;
  const yearDrafts = allSlots.filter((slot) => slot.status === 'DRAFT').length;
  const venues = useMemo(
    () => [...new Set(allSlots.map((slot) => slot.venue).filter((venue): venue is string => Boolean(venue)))].sort(),
    [allSlots],
  );
  const lecturers = timetable.data?.lecturers ?? [];
  const lecturerName = (id: string) => lecturers.find((row) => row.id === id)?.name;

  if ((year.loading && !year.data) || (timetable.loading && !timetable.data)) return <LoadingState label="Loading the timetable…" />;
  if (year.error || timetable.error) return <Banner error={year.error || timetable.error} />;
  if (!year.data) return null;

  if (!programmes.length || !terms.length) {
    return (
      <EmptyState title={`${year.data.name} has nothing to timetable yet`}>
        {terms.length ? 'No programmes are offered in this year.' : 'This year has no semesters.'} The Head of Programs adds programmes, intakes and semester courses under Academic Years.
      </EmptyState>
    );
  }

  const reload = () => Promise.all([timetable.reload()]);

  function openNew(kind: SlotKind, preset: Partial<Draft> = {}) {
    const first = preset.classId ? classes.find((item) => item.id === preset.classId) : classes[0];
    if (!first) return;
    const start = preset.startTime ?? (kind === 'EXAM' ? '09:00' : '08:00');
    setFormError('');
    setDraft({
      slot: null,
      kind,
      classId: first.id,
      dayOfWeek: preset.dayOfWeek ?? 1,
      examDate: preset.examDate ?? (term?.endDate ? term.endDate.slice(0, 10) : ''),
      startTime: start,
      endTime: plusHours(start, kind === 'EXAM' ? 3 : 2),
      mode: 'IN_PERSON',
      venue: '',
      meetingUrl: '',
      lecturerId: timetable.data?.courseLecturers[first.course.id]?.[0] ?? '',
      notes: '',
    });
  }

  function openEdit(slot: TimetableSlot) {
    setFormError('');
    setDraft({
      slot,
      kind: slot.kind,
      classId: slot.classId,
      dayOfWeek: slot.dayOfWeek ?? 1,
      examDate: slot.examDate ?? '',
      startTime: slot.startTime,
      endTime: slot.endTime,
      mode: slot.mode,
      venue: slot.venue ?? '',
      meetingUrl: slot.meetingUrl ?? '',
      lecturerId: slot.lecturer?.id ?? '',
      notes: slot.notes ?? '',
    });
  }

  async function save(event: FormEvent, addAnother = false) {
    event.preventDefault();
    if (!draft) return;
    const input: SlotInput = {
      classId: draft.classId,
      kind: draft.kind,
      dayOfWeek: draft.kind === 'CLASS' ? draft.dayOfWeek : null,
      examDate: draft.kind === 'EXAM' ? draft.examDate : null,
      startTime: draft.startTime,
      endTime: draft.endTime,
      mode: draft.mode,
      venue: draft.mode === 'ONLINE' ? null : draft.venue.trim() || null,
      meetingUrl: draft.mode === 'IN_PERSON' ? null : draft.meetingUrl.trim() || null,
      lecturerId: draft.lecturerId || null,
      notes: draft.notes.trim() || null,
    };
    setSaving(true);
    setFormError('');
    try {
      if (draft.slot) await updateTimetableSlot(draft.slot.id, input);
      else await createTimetableSlot(yearId, input);
      await reload();
      const course = classes.find((item) => item.id === draft.classId)?.course.code ?? 'Session';
      action.setNotice(
        draft.slot
          ? `${course} updated${draft.slot.status === 'PUBLISHED' ? '. Students and the lecturer were told about the change.' : '.'}`
          : `${course} added as a draft.`,
      );
      if (addAnother && !draft.slot) {
        const nextStart = draft.endTime;
        setDraft({ ...draft, startTime: nextStart, endTime: plusHours(nextStart, draft.kind === 'EXAM' ? 3 : 2), notes: '' });
      } else {
        setDraft(null);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save this session.');
    } finally {
      setSaving(false);
    }
  }

  function remove(slot: TimetableSlot) {
    confirm({
      title: `Remove ${slot.course.code} ${slot.kind === 'EXAM' ? 'exam' : 'session'}?`,
      body:
        slot.status === 'PUBLISHED'
          ? `This session is published. Students and the lecturer will be told it has been removed.`
          : 'This draft session will be deleted.',
      confirmLabel: 'Remove',
      danger: true,
      onConfirm: async () => {
        const ok = await action.run(async () => {
          await deleteTimetableSlot(slot.id);
          await reload();
        }, `${slot.course.code} removed from the timetable.`);
        if (ok) setDraft(null);
      },
    });
  }

  function publishScope(all: boolean) {
    const count = all ? yearDrafts : drafts;
    const label = all ? `all of ${year.data!.name}` : `${programme!.program.code} · ${intake?.label} · ${term?.semester}`;
    confirm({
      title: `Publish ${count} draft session${count === 1 ? '' : 's'}?`,
      body: `Publishing ${label} makes these sessions visible to the students and lecturers concerned, and notifies them.`,
      confirmLabel: 'Publish',
      onConfirm: async () => {
        await action.run(async () => {
          const result = await publishTimetable(
            yearId,
            all ? {} : { yearProgramId: programme!.id, yearIntakeId: intake?.key === NO_INTAKE ? null : intake?.key, termId: term?.id },
          );
          await reload();
          action.setNotice(`Published ${result.published} session${result.published === 1 ? '' : 's'}. Students and lecturers have been notified.`);
        });
      },
    });
  }

  const draftClass = draft ? classes.find((item) => item.id === draft.classId) : undefined;
  const courseLecturerIds = draftClass ? (timetable.data?.courseLecturers[draftClass.course.id] ?? []) : [];
  const weeklyHours = weekly.reduce((sum, slot) => sum + hoursOf(slot), 0);
  const unscheduled = classes.filter((item) => !weekly.some((slot) => slot.classId === item.id));
  const noExam = classes.filter((item) => !exams.some((slot) => slot.classId === item.id));

  return (
    <>
      <section className="tt-scope" aria-label="Choose what to timetable">
        <label>
          Programme
          <select
            value={programme?.id}
            onChange={(event) => {
              setProgrammeId(event.target.value);
              setIntakeKey('');
            }}
          >
            {programmes.map((row) => (
              <option key={row.id} value={row.id}>
                {row.program.code} · {row.program.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Intake
          <select value={intake?.key ?? ''} onChange={(event) => setIntakeKey(event.target.value)} disabled={!intakeOptions.length}>
            {intakeOptions.length === 0 && <option value="">No intakes yet</option>}
            {intakeOptions.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <div className="tt-scope-terms" role="tablist" aria-label="Semester">
          {terms.map((row) => (
            <button key={row.id} type="button" role="tab" aria-selected={row.id === term?.id} className={row.id === term?.id ? 'active' : ''} onClick={() => setTermId(row.id)}>
              {row.semester}
            </button>
          ))}
        </div>
      </section>

      <Banner notice={action.notice} error={action.error} onClear={() => { action.setNotice(''); action.setError(''); }} />

      <section className="tt-summary">
        <div>
          <span>Courses this semester</span>
          <strong>{classes.length}</strong>
        </div>
        <div>
          <span>Weekly class time</span>
          <strong>{fmtHours(weeklyHours)}</strong>
        </div>
        <div className={unscheduled.length ? 'warn' : ''}>
          <span>Courses with no class</span>
          <strong>{unscheduled.length}</strong>
        </div>
        <div className={noExam.length && view === 'EXAM' ? 'warn' : ''}>
          <span>Exams scheduled</span>
          <strong>
            {exams.length}/{classes.length}
          </strong>
        </div>
      </section>

      {(drafts > 0 || yearDrafts > 0) && (
        <div className="tt-publish">
          <div>
            <strong>
              {drafts > 0
                ? `${drafts} draft session${drafts === 1 ? '' : 's'} here not yet visible to students`
                : `${yearDrafts} draft session${yearDrafts === 1 ? '' : 's'} elsewhere in ${year.data.name}`}
            </strong>
            <span>Students and lecturers only see published sessions. Publishing notifies them.</span>
          </div>
          <div className="tt-publish-actions">
            {drafts > 0 && (
              <button type="button" className="lp-primary" disabled={action.busy} onClick={() => publishScope(false)}>
                Publish this intake
              </button>
            )}
            {yearDrafts > drafts && (
              <button type="button" className="lp-outline" disabled={action.busy} onClick={() => publishScope(true)}>
                Publish all {yearDrafts} in {year.data.name}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="tt-views" role="tablist" aria-label="Timetable type">
        <button type="button" role="tab" aria-selected={view === 'CLASS'} className={view === 'CLASS' ? 'active' : ''} onClick={() => setView('CLASS')}>
          Weekly classes <span>{weekly.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={view === 'EXAM'} className={view === 'EXAM' ? 'active' : ''} onClick={() => setView('EXAM')}>
          Exams <span>{exams.length}</span>
        </button>
      </div>

      {classes.length === 0 ? (
        <EmptyState title="No courses in this semester">
          {intake ? `${intake.label} has no courses in ${term?.semester}.` : 'This programme has no intakes yet.'} The Head of Programs places courses under Academic Years; they will then appear here to timetable.
        </EmptyState>
      ) : view === 'CLASS' ? (
        <div className="tt-builder">
          <section className="lp-panel tt-grid-panel">
            <div className="lp-panel-heading">
              <h2>
                {programme!.program.code} · {intake?.label} · {term?.semester}
              </h2>
              <button type="button" className="lp-primary" onClick={() => openNew('CLASS')}>
                + Add class
              </button>
            </div>
            <p className="lp-muted tt-hint">Click an empty slot to add a class there, or a class to change it.</p>
            <WeekGrid slots={weekly} onSlot={openEdit} onEmpty={(day, time) => openNew('CLASS', { dayOfWeek: day, startTime: time })} />
          </section>
          <aside className="lp-panel tt-courses">
            <h3>Courses</h3>
            <ul>
              {classes.map((item) => {
                const sessions = weekly.filter((slot) => slot.classId === item.id);
                const hours = sessions.reduce((sum, slot) => sum + hoursOf(slot), 0);
                const teacher = item.course.lecturers[0]?.lecturer;
                return (
                  <li key={item.id} className={sessions.length ? '' : 'empty'}>
                    <span className={`tt-dot ${courseTone(item.course.code)}`} aria-hidden="true" />
                    <div>
                      <strong>{item.course.code}</strong>
                      <small>{item.course.title}</small>
                      <small>
                        {sessions.length ? `${sessions.length} session${sessions.length === 1 ? '' : 's'} · ${fmtHours(hours)} a week` : 'Not timetabled yet'}
                        {teacher ? ` · ${teacher.firstName} ${teacher.surname}` : ''}
                      </small>
                    </div>
                    <button type="button" className="lp-outline tt-mini" onClick={() => openNew('CLASS', { classId: item.id })} aria-label={`Add a ${item.course.code} class`}>
                      + Add
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>
        </div>
      ) : (
        <section className="lp-panel">
          <div className="lp-panel-heading">
            <h2>
              Exams · {programme!.program.code} · {intake?.label} · {term?.semester}
            </h2>
            <button type="button" className="lp-primary" onClick={() => openNew('EXAM', { classId: noExam[0]?.id })}>
              + Add exam
            </button>
          </div>
          {noExam.length > 0 && (
            <p className="tt-missing">
              No exam yet for:{' '}
              {noExam.map((item, index) => (
                <span key={item.id}>
                  {index > 0 && ', '}
                  <button type="button" className="tt-link" onClick={() => openNew('EXAM', { classId: item.id })}>
                    {item.course.code}
                  </button>
                </span>
              ))}
            </p>
          )}
          {exams.length === 0 ? (
            <EmptyState title="No exams scheduled">Add each course&apos;s examination date, time and venue.</EmptyState>
          ) : (
            <LecturerTable headings={['Date', 'Time', 'Course', 'Venue', 'Invigilator', 'Status', '']}>
              {exams.map((slot) => (
                <tr key={slot.id}>
                  <td>
                    <strong>{examDateLabel(slot.examDate, 'short')}</strong>
                  </td>
                  <td>
                    {slot.startTime}–{slot.endTime}
                    <small>{fmtHours(hoursOf(slot))}</small>
                  </td>
                  <td>
                    <span className={`tt-dot ${courseTone(slot.course.code)}`} aria-hidden="true" /> <strong>{slot.course.code}</strong>
                    <small>{slot.course.title}</small>
                  </td>
                  <td>{placeLabel(slot)}</td>
                  <td>{slot.lecturer?.name ?? '—'}</td>
                  <td>
                    <span className={`tt-status ${slot.status.toLowerCase()}`}>{slot.status === 'DRAFT' ? 'Draft' : 'Published'}</span>
                  </td>
                  <td className="tt-row-actions">
                    <button type="button" className="lp-outline tt-mini" onClick={() => openEdit(slot)}>
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </LecturerTable>
          )}
        </section>
      )}

      <LecturerNote title="How the timetable works">
        Each intake gets its own weekly classes per semester; exams are set on a date within the semester. The system stops clashes: an intake can&apos;t have two classes at once, and a lecturer or room can&apos;t be double-booked. Students see only their own intake&apos;s published timetable.
      </LecturerNote>

      {draft && (
        <LecturerDialog
          label={draft.slot ? `Edit ${draft.kind === 'EXAM' ? 'exam' : 'class'}` : draft.kind === 'EXAM' ? 'Add exam' : 'Add class'}
          onClose={() => !saving && setDraft(null)}
        >
          <h2>{draft.slot ? `Edit ${draftClass?.course.code ?? ''} ${draft.kind === 'EXAM' ? 'exam' : 'class'}` : draft.kind === 'EXAM' ? 'Schedule an exam' : 'Add a class session'}</h2>
          <p className="lp-muted">
            {programme!.program.code} · {intake?.label} · {term?.semester}
            {draft.slot?.status === 'PUBLISHED' ? ' · published, so changes are announced' : ''}
          </p>
          <form className="lp-form tt-form" onSubmit={(event) => void save(event)}>
            <label>
              Course
              <select
                value={draft.classId}
                onChange={(event) => {
                  const next = classes.find((item) => item.id === event.target.value);
                  setDraft({ ...draft, classId: event.target.value, lecturerId: (next && timetable.data?.courseLecturers[next.course.id]?.[0]) || draft.lecturerId });
                }}
              >
                {classes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.course.code} · {item.course.title}
                  </option>
                ))}
              </select>
            </label>
            <div className="lp-form-grid tt-form-time">
              {draft.kind === 'CLASS' ? (
                <label>
                  Day
                  <select value={draft.dayOfWeek} onChange={(event) => setDraft({ ...draft, dayOfWeek: Number(event.target.value) })}>
                    {WEEKDAYS.map((name, index) => (
                      <option key={name} value={index + 1}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label>
                  Exam date
                  <input
                    type="date"
                    required
                    value={draft.examDate}
                    min={term?.startDate?.slice(0, 10)}
                    max={term?.endDate?.slice(0, 10)}
                    onChange={(event) => setDraft({ ...draft, examDate: event.target.value })}
                  />
                </label>
              )}
              <label>
                Starts
                <input
                  type="time"
                  required
                  step={300}
                  value={draft.startTime}
                  onChange={(event) => {
                    const length = Math.max(30, toMinutes(draft.endTime) - toMinutes(draft.startTime));
                    setDraft({ ...draft, startTime: event.target.value, endTime: event.target.value ? plusHours(event.target.value, length / 60) : draft.endTime });
                  }}
                />
              </label>
              <label>
                Ends
                <input type="time" required step={300} value={draft.endTime} onChange={(event) => setDraft({ ...draft, endTime: event.target.value })} />
              </label>
            </div>
            <fieldset className="tt-modes">
              <legend>Where</legend>
              {(Object.keys(MODE_LABELS) as SlotMode[]).map((mode) => (
                <label key={mode} className={draft.mode === mode ? 'active' : ''}>
                  <input type="radio" name="mode" checked={draft.mode === mode} onChange={() => setDraft({ ...draft, mode })} />
                  {MODE_LABELS[mode]}
                </label>
              ))}
            </fieldset>
            <div className="lp-form-grid">
              {draft.mode !== 'ONLINE' && (
                <label>
                  Venue
                  <input list="tt-venues" required value={draft.venue} maxLength={120} placeholder="e.g. Lecture Room 2" onChange={(event) => setDraft({ ...draft, venue: event.target.value })} />
                  <datalist id="tt-venues">
                    {venues.map((venue) => (
                      <option key={venue} value={venue} />
                    ))}
                  </datalist>
                </label>
              )}
              {draft.mode !== 'IN_PERSON' && (
                <label>
                  Meeting link
                  <input type="url" required value={draft.meetingUrl} maxLength={500} placeholder="https://meet.google.com/…" onChange={(event) => setDraft({ ...draft, meetingUrl: event.target.value })} />
                </label>
              )}
            </div>
            <label>
              {draft.kind === 'EXAM' ? 'Invigilator' : 'Lecturer'}
              <select value={draft.lecturerId} onChange={(event) => setDraft({ ...draft, lecturerId: event.target.value })}>
                <option value="">Not assigned</option>
                {courseLecturerIds.length > 0 && (
                  <optgroup label="Teaches this course">
                    {courseLecturerIds.map((id) => (
                      <option key={id} value={id}>
                        {lecturerName(id) ?? 'Lecturer'}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label={courseLecturerIds.length ? 'Other lecturers' : 'Lecturers'}>
                  {lecturers
                    .filter((row) => !courseLecturerIds.includes(row.id))
                    .map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.name}
                      </option>
                    ))}
                </optgroup>
              </select>
            </label>
            <label>
              Notes for students
              <textarea rows={2} maxLength={500} value={draft.notes} placeholder="Optional, e.g. bring your Bible and notebook" onChange={(event) => setDraft({ ...draft, notes: event.target.value })} />
            </label>
            {formError && (
              <p className="tt-form-error" role="alert">
                {formError}
              </p>
            )}
            <div className="lp-actions">
              <button className="lp-primary" type="submit" disabled={saving}>
                {saving ? 'Saving…' : draft.slot ? 'Save changes' : draft.kind === 'EXAM' ? 'Add exam' : 'Add class'}
              </button>
              {!draft.slot && (
                <button className="lp-outline" type="button" disabled={saving} onClick={(event) => void save(event, true)}>
                  Save &amp; add another
                </button>
              )}
              {draft.slot && (
                <button className="lp-outline ll-danger-text" type="button" disabled={saving} onClick={() => remove(draft.slot!)}>
                  Remove
                </button>
              )}
              <button className="lp-outline" type="button" disabled={saving} onClick={() => setDraft(null)}>
                Cancel
              </button>
            </div>
          </form>
        </LecturerDialog>
      )}
      {confirmDialog}
    </>
  );
}
