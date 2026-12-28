'use client';

import { useMemo, useState } from 'react';
import { LecturerDialog, LecturerHero, LecturerNote, LecturerStats, LecturerTable } from '@/components/lecturer/lecturer-pages';
import { Banner, EmptyState, LoadingState, useLoader, useNow } from '@/components/learning/shared';
import { getMyTimetable, toMinutes, WEEKDAYS, type TimetableSlot } from '@/lib/timetable-api';
import { courseTone, examDateLabel, modeLabel, placeLabel, WeekGrid } from './week-grid';
import './timetable.css';

type View = 'week' | 'list' | 'exams';

/** Malawi local time (Africa/Blantyre), which the timetable is written in. */
function malawiNow(ms: number) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Blantyre',
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms));
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  const weekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(get('weekday')) + 1;
  return { day: weekday, date: `${get('year')}-${get('month')}-${get('day')}`, minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

function daysUntil(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export function MyTimetable({ role }: { role: 'student' | 'lecturer' }) {
  const timetable = useLoader(getMyTimetable, []);
  const now = useNow(60_000);
  const clock = now ? malawiNow(now) : null;
  const [view, setView] = useState<View>('week');
  const [pickedTerm, setPickedTerm] = useState('');
  const [open, setOpen] = useState<TimetableSlot | null>(null);

  const terms = useMemo(() => timetable.data?.terms ?? [], [timetable.data]);
  const currentTerm = useMemo(() => {
    if (!clock) return terms[0];
    return (
      terms.find((term) => term.startDate && term.endDate && term.startDate.slice(0, 10) <= clock.date && clock.date <= term.endDate.slice(0, 10)) ??
      terms.find((term) => term.startDate && term.startDate.slice(0, 10) > clock.date) ??
      terms[terms.length - 1]
    );
  }, [terms, clock]);
  const term = terms.find((row) => row.id === pickedTerm) ?? currentTerm;

  if (timetable.loading && !timetable.data) return <LoadingState label="Loading your timetable…" />;

  const slots = (timetable.data?.slots ?? []).filter((slot) => !term || slot.term.id === term.id);
  const weekly = slots.filter((slot) => slot.kind === 'CLASS');
  const exams = slots
    .filter((slot) => slot.kind === 'EXAM')
    .sort((a, b) => (a.examDate ?? '').localeCompare(b.examDate ?? '') || a.startTime.localeCompare(b.startTime));
  const inTerm = Boolean(clock && term?.startDate && term.endDate && term.startDate.slice(0, 10) <= clock.date && clock.date <= term.endDate.slice(0, 10));

  // The next class this week (or the first one next week), in Malawi time.
  const ordered = [...weekly].sort((a, b) => (a.dayOfWeek ?? 0) - (b.dayOfWeek ?? 0) || toMinutes(a.startTime) - toMinutes(b.startTime));
  const live = clock && inTerm ? ordered.find((slot) => slot.dayOfWeek === clock.day && toMinutes(slot.startTime) <= clock.minutes && clock.minutes < toMinutes(slot.endTime)) : undefined;
  const next = clock
    ? (ordered.find((slot) => (slot.dayOfWeek ?? 0) > clock.day || (slot.dayOfWeek === clock.day && toMinutes(slot.startTime) > clock.minutes)) ?? ordered[0])
    : undefined;
  const todays = clock ? ordered.filter((slot) => slot.dayOfWeek === clock.day) : [];
  const nextExam = clock ? exams.find((slot) => slot.examDate && slot.examDate >= clock.date) : exams[0];
  const weeklyHours = weekly.reduce((sum, slot) => sum + (toMinutes(slot.endTime) - toMinutes(slot.startTime)) / 60, 0);

  const nextLabel = (slot?: TimetableSlot) => {
    if (!slot || !clock) return '—';
    if (slot === live) return `${slot.course.code} · now`;
    const today = slot.dayOfWeek === clock.day && toMinutes(slot.startTime) > clock.minutes;
    return `${slot.course.code} · ${today ? 'today' : WEEKDAYS[(slot.dayOfWeek ?? 1) - 1].slice(0, 3)} ${slot.startTime}`;
  };

  return (
    <div className="lp-page tt-page">
      <LecturerHero
        eyebrow={role === 'student' ? 'PLAN YOUR ACADEMIC WEEK' : 'YOUR TEACHING WEEK'}
        title={role === 'student' ? 'My timetable' : 'My teaching timetable'}
        copy={
          role === 'student'
            ? 'Your weekly classes and exam dates for your intake, with times, venues and online links. Times are Malawi time.'
            : 'The classes you teach and the exams you invigilate, as published by the Head of HOSOM. Times are Malawi time.'
        }
        action={
          terms.length > 1 ? (
            <label className="tt-year-pick">
              Semester
              <select value={term?.id} onChange={(event) => setPickedTerm(event.target.value)}>
                {terms.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                    {row.id === currentTerm?.id ? ' (current)' : ''}
                  </option>
                ))}
              </select>
            </label>
          ) : term ? (
            <div className="tt-hero-term">
              <strong>{term.semester}</strong>
              <span>{term.year?.name ?? term.name}</span>
            </div>
          ) : undefined
        }
      />
      <Banner error={timetable.error} />

      {!timetable.error && (timetable.data?.slots.length ?? 0) === 0 ? (
        <EmptyState title="Your timetable hasn't been published yet">
          {role === 'student'
            ? "Once the Head of HOSOM publishes your intake's timetable, your classes and exams appear here and you'll get a notification."
            : "Once the Head of HOSOM publishes a timetable with your classes, they appear here and you'll get a notification."}
        </EmptyState>
      ) : (
        <>
          {live && (
            <div className="tt-now" role="status">
              <span className="tt-now-dot" aria-hidden="true" />
              <div>
                <strong>
                  Happening now: {live.course.code} {live.course.title}
                </strong>
                <span>
                  Until {live.endTime} · {placeLabel(live)}
                </span>
              </div>
              {live.meetingUrl && (
                <a className="lp-primary" href={live.meetingUrl} target="_blank" rel="noreferrer">
                  Join online
                </a>
              )}
            </div>
          )}
          <LecturerStats
            items={[
              ['Classes a week', weekly.length],
              ['Hours a week', `${Number.isInteger(weeklyHours) ? weeklyHours : weeklyHours.toFixed(1)} h`],
              [live ? 'Now' : 'Next class', nextLabel(live ?? next)],
              [
                'Next exam',
                nextExam && clock ? `${nextExam.course.code} · ${daysUntil(clock.date, nextExam.examDate!) === 0 ? 'today' : `in ${daysUntil(clock.date, nextExam.examDate!)} days`}` : exams.length ? 'All done' : 'None set',
              ],
            ]}
          />

          {todays.length > 0 && inTerm && (
            <section className="lp-panel tt-today">
              <h3>Today</h3>
              <ul>
                {todays.map((slot) => {
                  const done = clock && toMinutes(slot.endTime) <= clock.minutes;
                  return (
                    <li key={slot.id} className={`${done ? 'done' : ''}${slot === live ? ' live' : ''}`}>
                      <span className="tt-today-time">
                        {slot.startTime}
                        <small>{slot.endTime}</small>
                      </span>
                      <span className={`tt-dot ${courseTone(slot.course.code)}`} aria-hidden="true" />
                      <button type="button" className="tt-link" onClick={() => setOpen(slot)}>
                        <strong>{slot.course.code}</strong> {slot.course.title}
                      </button>
                      <span className="tt-today-place">{placeLabel(slot)}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <div className="tt-views" role="tablist" aria-label="Timetable view">
            {(
              [
                ['week', 'Week view', weekly.length],
                ['list', 'Class list', weekly.length],
                ['exams', 'Exams', exams.length],
              ] as [View, string, number][]
            ).map(([key, label, count]) => (
              <button key={key} type="button" role="tab" aria-selected={view === key} className={view === key ? 'active' : ''} onClick={() => setView(key)}>
                {label} <span>{count}</span>
              </button>
            ))}
          </div>

          {view === 'week' &&
            (weekly.length ? (
              <section className="lp-panel tt-grid-panel">
                <WeekGrid slots={weekly} onSlot={setOpen} today={inTerm ? clock?.day : null} showIntake={role === 'lecturer'} />
              </section>
            ) : (
              <EmptyState title="No weekly classes this semester" />
            ))}

          {view === 'list' &&
            (weekly.length ? (
              <section className="lp-panel">
                <LecturerTable headings={['Day', 'Time', 'Course', 'Where', role === 'student' ? 'Lecturer' : 'Class', '']}>
                  {ordered.map((slot) => (
                    <tr key={slot.id}>
                      <td>
                        <strong>{slot.day}</strong>
                      </td>
                      <td>
                        {slot.startTime}–{slot.endTime}
                      </td>
                      <td>
                        <span className={`tt-dot ${courseTone(slot.course.code)}`} aria-hidden="true" /> <strong>{slot.course.code}</strong>
                        <small>{slot.course.title}</small>
                      </td>
                      <td>
                        {placeLabel(slot)}
                        <small>{modeLabel(slot)}</small>
                      </td>
                      <td>{role === 'student' ? (slot.lecturer?.name ?? 'To be confirmed') : `${slot.programme.code}${slot.intake ? ` · ${slot.intake.name}` : ''}`}</td>
                      <td className="tt-row-actions">
                        {slot.meetingUrl ? (
                          <a className="lp-outline tt-mini" href={slot.meetingUrl} target="_blank" rel="noreferrer">
                            Join link
                          </a>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </LecturerTable>
              </section>
            ) : (
              <EmptyState title="No weekly classes this semester" />
            ))}

          {view === 'exams' &&
            (exams.length ? (
              <section className="tt-exams">
                {exams.map((slot) => {
                  const away = clock && slot.examDate ? daysUntil(clock.date, slot.examDate) : null;
                  return (
                    <article key={slot.id} className={`tt-exam ${away !== null && away < 0 ? 'past' : ''}`}>
                      <div className={`tt-exam-date ${courseTone(slot.course.code)}`}>
                        <strong>{slot.examDate ? new Date(`${slot.examDate}T00:00:00Z`).getUTCDate() : '?'}</strong>
                        <span>{slot.examDate ? new Date(`${slot.examDate}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }) : ''}</span>
                      </div>
                      <div className="tt-exam-body">
                        <strong>
                          {slot.course.code} · {slot.course.title}
                        </strong>
                        <span>
                          {examDateLabel(slot.examDate)} · {slot.startTime}–{slot.endTime}
                        </span>
                        <span>
                          {placeLabel(slot)}
                          {slot.lecturer ? ` · Invigilator: ${slot.lecturer.name}` : ''}
                        </span>
                        {slot.notes && <em>{slot.notes}</em>}
                      </div>
                      <span className={`tt-countdown${away !== null && away >= 0 && away <= 7 ? ' soon' : ''}`}>
                        {away === null ? '' : away < 0 ? 'Done' : away === 0 ? 'Today' : away === 1 ? 'Tomorrow' : `In ${away} days`}
                      </span>
                    </article>
                  );
                })}
              </section>
            ) : (
              <EmptyState title="No exams scheduled yet">Exam dates appear here once the Head of HOSOM publishes them.</EmptyState>
            ))}

          <LecturerNote title={role === 'student' ? 'Prepare for class' : 'Before you teach'}>
            Times are Malawi time (Africa/Blantyre). If a session changes, you&apos;ll get a notification and this page updates straight away.
          </LecturerNote>
        </>
      )}

      {open && (
        <LecturerDialog label={`${open.course.code} session`} onClose={() => setOpen(null)}>
          <h2>
            {open.course.code} · {open.course.title}
          </h2>
          <dl className="tt-detail">
            <div>
              <dt>When</dt>
              <dd>{open.kind === 'EXAM' ? `${examDateLabel(open.examDate)}, ${open.startTime}–${open.endTime}` : `Every ${open.day}, ${open.startTime}–${open.endTime}`}</dd>
            </div>
            <div>
              <dt>Where</dt>
              <dd>
                {placeLabel(open)} <small>({modeLabel(open)})</small>
              </dd>
            </div>
            <div>
              <dt>{open.kind === 'EXAM' ? 'Invigilator' : 'Lecturer'}</dt>
              <dd>{open.lecturer?.name ?? 'To be confirmed'}</dd>
            </div>
            <div>
              <dt>Class</dt>
              <dd>
                {open.programme.code} {open.programme.name}
                {open.intake ? ` · ${open.intake.name}` : ''} · {open.term.semester}
              </dd>
            </div>
            {open.notes && (
              <div>
                <dt>Notes</dt>
                <dd>{open.notes}</dd>
              </div>
            )}
          </dl>
          <div className="lp-actions">
            {open.meetingUrl && (
              <a className="lp-primary" href={open.meetingUrl} target="_blank" rel="noreferrer">
                Open meeting link
              </a>
            )}
            <button type="button" className="lp-outline" onClick={() => setOpen(null)}>
              Close
            </button>
          </div>
        </LecturerDialog>
      )}
    </div>
  );
}
