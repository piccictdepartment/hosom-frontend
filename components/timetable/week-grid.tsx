'use client';

import { toMinutes, WEEKDAYS, MODE_LABELS, type TimetableSlot } from '@/lib/timetable-api';

const HOUR = 56; // px per hour
const TONES = 8;

/** A stable colour per course, so a course looks the same everywhere. */
export function courseTone(code: string) {
  let hash = 0;
  for (const char of code) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `tt-tone-${hash % TONES}`;
}

function lanes(slots: TimetableSlot[]) {
  // Side-by-side columns for sessions that overlap on the same day.
  const sorted = [...slots].sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
  const placed: { slot: TimetableSlot; lane: number; of: number }[] = [];
  let group: { slot: TimetableSlot; lane: number }[] = [];
  let groupEnd = -1;
  const flush = () => {
    const of = Math.max(1, ...group.map((item) => item.lane + 1));
    group.forEach((item) => placed.push({ ...item, of }));
    group = [];
  };
  for (const slot of sorted) {
    const start = toMinutes(slot.startTime);
    if (start >= groupEnd) {
      flush();
      groupEnd = -1;
    }
    const used = new Set(group.filter((item) => toMinutes(item.slot.endTime) > start).map((item) => item.lane));
    let lane = 0;
    while (used.has(lane)) lane += 1;
    group.push({ slot, lane });
    groupEnd = Math.max(groupEnd, toMinutes(slot.endTime));
  }
  flush();
  return placed;
}

export function WeekGrid({
  slots,
  onSlot,
  onEmpty,
  today,
  showIntake = false,
}: {
  slots: TimetableSlot[];
  onSlot?: (slot: TimetableSlot) => void;
  onEmpty?: (day: number, time: string) => void;
  /** 1 = Monday … 7 = Sunday; highlighted. */
  today?: number | null;
  showIntake?: boolean;
}) {
  const days = [1, 2, 3, 4, 5, 6, ...(slots.some((slot) => slot.dayOfWeek === 7) ? [7] : [])];
  const first = Math.min(7, ...slots.map((slot) => Math.floor(toMinutes(slot.startTime) / 60)));
  const last = Math.max(18, ...slots.map((slot) => Math.ceil(toMinutes(slot.endTime) / 60)));
  const hours = Array.from({ length: last - first }, (_, index) => first + index);
  const height = hours.length * HOUR;

  return (
    <div className="tt-grid-scroll">
      <div className="tt-grid" style={{ gridTemplateColumns: `56px repeat(${days.length}, minmax(120px, 1fr))` }}>
        <div className="tt-grid-corner" />
        {days.map((day) => (
          <div key={day} className={`tt-grid-day${today === day ? ' today' : ''}`}>
            {WEEKDAYS[day - 1]}
            {today === day && <small>Today</small>}
          </div>
        ))}
        <div className="tt-grid-times" style={{ height }}>
          {hours.map((hour) => (
            <span key={hour} style={{ top: (hour - first) * HOUR }}>
              {String(hour).padStart(2, '0')}:00
            </span>
          ))}
        </div>
        {days.map((day) => (
          <div key={day} className={`tt-grid-col${today === day ? ' today' : ''}`} style={{ height }}>
            {hours.map((hour) =>
              onEmpty ? (
                <button
                  key={hour}
                  type="button"
                  className="tt-grid-cell"
                  style={{ top: (hour - first) * HOUR, height: HOUR }}
                  aria-label={`Add a class on ${WEEKDAYS[day - 1]} at ${String(hour).padStart(2, '0')}:00`}
                  onClick={() => onEmpty(day, `${String(hour).padStart(2, '0')}:00`)}
                />
              ) : (
                <span key={hour} className="tt-grid-line" style={{ top: (hour - first) * HOUR }} />
              ),
            )}
            {lanes(slots.filter((slot) => slot.dayOfWeek === day)).map(({ slot, lane, of }) => {
              const top = ((toMinutes(slot.startTime) - first * 60) / 60) * HOUR;
              const blockHeight = Math.max(26, ((toMinutes(slot.endTime) - toMinutes(slot.startTime)) / 60) * HOUR - 3);
              const Tag = onSlot ? 'button' : 'div';
              return (
                <Tag
                  key={slot.id}
                  {...(onSlot ? { type: 'button' as const, onClick: () => onSlot(slot) } : {})}
                  className={`tt-block ${courseTone(slot.course.code)}${slot.status === 'DRAFT' ? ' draft' : ''}`}
                  style={{ top, height: blockHeight, left: `calc(${(lane / of) * 100}% + 3px)`, width: `calc(${100 / of}% - 6px)` }}
                  title={`${slot.course.code} ${slot.course.title} · ${slot.startTime}–${slot.endTime}`}
                >
                  <strong>
                    {slot.course.code}
                    {slot.status === 'DRAFT' && <em>Draft</em>}
                  </strong>
                  <span>
                    {slot.startTime}–{slot.endTime}
                  </span>
                  {blockHeight > 60 && <span className="tt-block-title">{slot.course.title}</span>}
                  {blockHeight > 44 && (
                    <span>{slot.mode === 'ONLINE' ? 'Online' : `${slot.venue}${slot.mode === 'HYBRID' ? ' + online' : ''}`}</span>
                  )}
                  {blockHeight > 80 && slot.lecturer && <span>{slot.lecturer.name}</span>}
                  {showIntake && blockHeight > 96 && slot.intake && <span>{slot.intake.name}</span>}
                </Tag>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

export function placeLabel(slot: TimetableSlot) {
  if (slot.mode === 'ONLINE') return 'Online';
  return `${slot.venue ?? 'Venue to be confirmed'}${slot.mode === 'HYBRID' ? ' · also online' : ''}`;
}

export function modeLabel(slot: TimetableSlot) {
  return MODE_LABELS[slot.mode];
}

export function examDateLabel(value: string | null, style: 'long' | 'short' = 'long') {
  if (!value) return 'Date to be confirmed';
  return new Date(`${value}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: style === 'long' ? 'long' : 'short',
    day: 'numeric',
    month: style === 'long' ? 'long' : 'short',
    year: style === 'long' ? 'numeric' : undefined,
    timeZone: 'UTC',
  });
}
