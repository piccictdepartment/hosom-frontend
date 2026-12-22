'use client';

import { useMemo, useState } from 'react';
import { LecturerDialog, LecturerHero, LecturerNote, LecturerTable } from '@/components/lecturer/lecturer-pages';
import { useConfirm } from '@/components/system-admin/admin-shared';
import { Banner, EmptyState, LoadingState, useAction, useLoader } from '@/components/learning/shared';
import { formatDateTime } from '@/lib/learning-api';
import {
  COMPONENT_LABELS,
  GRADE_COMPONENTS,
  getGradingSettings,
  resetCourseScheme,
  resetTermScheme,
  saveCourseScheme,
  saveSchoolScheme,
  saveTermScheme,
  saveYearScheme,
  weightOf,
  type GradeBand,
  type GradeComponent,
  type GradingSettings as Settings,
  type Weights,
} from '@/lib/grading-api';
import './grading.css';

type WeightDraft = Record<GradeComponent, string>;

const draftOf = (weights: Weights): WeightDraft => ({
  ASSIGNMENTS: String(weights.assignmentsWeight),
  QUIZZES: String(weights.quizzesWeight),
  EXAMS: String(weights.examsWeight),
});
const numberOf = (value: string) => (value.trim() === '' ? NaN : Number(value));
const weightsOf = (draft: WeightDraft): Weights => ({
  assignmentsWeight: numberOf(draft.ASSIGNMENTS),
  quizzesWeight: numberOf(draft.QUIZZES),
  examsWeight: numberOf(draft.EXAMS),
});
const sumOf = (draft: WeightDraft) => GRADE_COMPONENTS.reduce((sum, component) => sum + (numberOf(draft[component]) || 0), 0);
const splitLabel = (weights: Weights) => GRADE_COMPONENTS.map((component) => `${weightOf(weights, component)}`).join(' / ');

/** A horizontal bar showing how the 100% is shared out. */
export function WeightBar({ weights, compact = false }: { weights: Weights; compact?: boolean }) {
  return (
    <div className={`gr-bar${compact ? ' compact' : ''}`} aria-label={`Assignments ${weights.assignmentsWeight}%, quizzes ${weights.quizzesWeight}%, exams ${weights.examsWeight}%`}>
      {GRADE_COMPONENTS.map((component) => {
        const value = weightOf(weights, component);
        if (!value) return null;
        return (
          <span key={component} className={`gr-seg ${component.toLowerCase()}`} style={{ flexGrow: value }}>
            {compact ? `${value}%` : `${COMPONENT_LABELS[component]} ${value}%`}
          </span>
        );
      })}
    </div>
  );
}

/** Three weight inputs that must add up to 100, with a live total. */
function WeightInputs({ draft, onChange }: { draft: WeightDraft; onChange: (draft: WeightDraft) => void }) {
  const total = sumOf(draft);
  return (
    <div className="gr-weights">
      {GRADE_COMPONENTS.map((component) => (
        <label key={component} className={`gr-weight ${component.toLowerCase()}`}>
          <span>All {COMPONENT_LABELS[component].toLowerCase()}</span>
          <div>
            <input
              type="number"
              min={0}
              max={100}
              step={1}
              inputMode="numeric"
              value={draft[component]}
              onChange={(event) => onChange({ ...draft, [component]: event.target.value })}
            />
            <b>%</b>
          </div>
        </label>
      ))}
      <div className={`gr-total${total === 100 ? ' ok' : ' bad'}`} aria-live="polite">
        <span>Total</span>
        <strong>{Math.round(total * 10) / 10}%</strong>
        <small>{total === 100 ? 'Adds up to 100% ✓' : total < 100 ? `${Math.round((100 - total) * 10) / 10}% still to share out` : `${Math.round((total - 100) * 10) / 10}% too much`}</small>
      </div>
    </div>
  );
}

function weightProblems(draft: WeightDraft, passMark: string) {
  const problems: string[] = [];
  for (const component of GRADE_COMPONENTS) {
    const value = numberOf(draft[component]);
    if (!Number.isFinite(value) || value < 0 || value > 100) problems.push(`${COMPONENT_LABELS[component]} must be between 0 and 100.`);
  }
  if (Math.abs(sumOf(draft) - 100) > 0.001) problems.push('The three parts must add up to exactly 100%.');
  const pass = numberOf(passMark);
  if (!Number.isFinite(pass) || pass < 0 || pass > 100) problems.push('The pass mark must be between 0 and 100.');
  return problems;
}

export function GradingSettings() {
  const [yearId, setYearId] = useState('');
  const settings = useLoader(() => getGradingSettings(yearId || undefined), [yearId]);
  const data = settings.data;
  return data ? (
    <SettingsBody
      key={`${data.year?.id ?? 'school'}:${data.year?.scheme.updatedAt ?? data.school.updatedAt ?? 'default'}`}
      data={data}
      yearId={yearId || data.year?.id || ''}
      onYear={setYearId}
      reload={() => void settings.reload()}
    />
  ) : (
    <div className="lp-page">
      <h1>Grading</h1>
      {settings.error ? <Banner error={settings.error} /> : <LoadingState label="Loading grading settings…" />}
    </div>
  );
}

type Tab = 'weights' | 'grades' | 'semesters' | 'courses';
type BandDraft = { grade: string; min: string; label: string };

const PART_COPY: Record<GradeComponent, { icon: string; title: string; copy: string }> = {
  ASSIGNMENTS: { icon: '✎', title: 'Assignments', copy: 'Every assignment in a course (1st, 2nd, …) is averaged, then counts for this share.' },
  QUIZZES: { icon: '?', title: 'Quizzes', copy: 'All quizzes in a course are averaged, then count for this share.' },
  EXAMS: { icon: '▣', title: 'Exams', copy: 'The end-of-course exam (usually one). Several exams are averaged.' },
};
const BAND_COLOURS = ['#16a34a', '#0d9488', '#2563eb', '#d97706', '#9333ea', '#db2777', '#64748b'];
const round1 = (value: number) => Math.round(value * 10) / 10;

/** Valid bands, highest first, each with its colour and upper limit. */
function scaleOf(bands: BandDraft[]) {
  const valid = bands
    .map((band) => ({ ...band, from: numberOf(band.min) }))
    .filter((band) => band.grade.trim() && Number.isFinite(band.from) && band.from >= 0 && band.from <= 100)
    .sort((a, b) => b.from - a.from);
  return valid.map((band, index) => ({
    ...band,
    to: index === 0 ? 100 : valid[index - 1].from,
    colour: index === valid.length - 1 && valid.length > 1 ? '#dc2626' : BAND_COLOURS[index % BAND_COLOURS.length],
  }));
}

function SettingsBody({
  data,
  yearId,
  onYear,
  reload,
}: {
  data: Settings;
  yearId: string;
  onYear: (yearId: string) => void;
  reload: () => void;
}) {
  const school = data.school;
  const year = data.year;
  const policy = year?.scheme ?? school;
  const action = useAction();
  const { confirm, dialog } = useConfirm();
  const [tab, setTab] = useState<Tab>('weights');
  const [draft, setDraft] = useState<WeightDraft>(() => draftOf(policy));
  const [passMark, setPassMark] = useState(String(policy.passMark));
  const [bands, setBands] = useState<BandDraft[]>(() => policy.bands.map((band) => ({ grade: band.grade, min: String(band.min), label: band.label })));
  const [notes, setNotes] = useState(policy.notes ?? '');
  const [showErrors, setShowErrors] = useState(false);
  const [editing, setEditing] = useState<Settings['courses'][number] | null>(null);
  const [query, setQuery] = useState('');
  const [onlyCustom, setOnlyCustom] = useState(false);
  const [sample, setSample] = useState<Record<GradeComponent, string>>({ ASSIGNMENTS: '70', QUIZZES: '80', EXAMS: '60' });

  const bandProblems = useMemo(() => {
    const problems: string[] = [];
    if (!bands.length) problems.push('Add at least one grade.');
    const seen = new Set<string>();
    bands.forEach((band, index) => {
      const min = numberOf(band.min);
      if (!band.grade.trim()) problems.push(`Grade ${index + 1} needs a letter or name.`);
      if (!Number.isFinite(min) || min < 0 || min > 100) problems.push(`Grade ${band.grade || index + 1}: the lowest mark must be between 0 and 100.`);
      if (seen.has(band.grade.trim().toUpperCase())) problems.push(`Grade ${band.grade} appears twice.`);
      seen.add(band.grade.trim().toUpperCase());
    });
    if (bands.length && !bands.some((band) => numberOf(band.min) === 0)) problems.push('One grade must start at 0 so every mark gets a grade.');
    return problems;
  }, [bands]);
  const problems = [...weightProblems(draft, passMark), ...bandProblems];
  const dirty =
    JSON.stringify(weightsOf(draft)) !== JSON.stringify({ assignmentsWeight: policy.assignmentsWeight, quizzesWeight: policy.quizzesWeight, examsWeight: policy.examsWeight }) ||
    numberOf(passMark) !== policy.passMark ||
    notes !== (policy.notes ?? '') ||
    JSON.stringify(bands.map((band) => [band.grade, numberOf(band.min), band.label])) !== JSON.stringify(policy.bands.map((band) => [band.grade, band.min, band.label]));

  const custom = data.courses.filter((row) => row.override);
  const shown = data.courses.filter(
    (row) => (!onlyCustom || row.override) && `${row.course.code} ${row.course.title} ${row.course.program?.code ?? ''}`.toLowerCase().includes(query.toLowerCase()),
  );
  const preview = weightsOf(draft);
  const previewOk = GRADE_COMPONENTS.every((component) => Number.isFinite(weightOf(preview, component)));
  const total = sumOf(draft);
  const scale = scaleOf(bands);
  const pass = numberOf(passMark);
  const gradeFor = (mark: number) => scale.find((band) => mark >= band.from);
  const sampleMark = previewOk
    ? round1(GRADE_COMPONENTS.reduce((sum, component) => sum + (Number(sample[component]) || 0) * (weightOf(preview, component) || 0), 0) / 100)
    : NaN;
  const sampleGrade = Number.isFinite(sampleMark) ? gradeFor(sampleMark) : undefined;

  function setBand(index: number, patch: Partial<BandDraft>) {
    setBands(bands.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }
  function undo() {
    setDraft(draftOf(policy));
    setPassMark(String(policy.passMark));
    setNotes(policy.notes ?? '');
    setBands(policy.bands.map((band) => ({ grade: band.grade, min: String(band.min), label: band.label })));
    setShowErrors(false);
  }
  async function saveSchool() {
    if (problems.length) {
      setShowErrors(true);
      return;
    }
    const payload = {
      ...weightsOf(draft),
      passMark: numberOf(passMark),
      notes: notes.trim() || null,
      bands: bands.map((band): GradeBand => ({ grade: band.grade.trim(), min: numberOf(band.min), label: band.label.trim() || band.grade.trim() })),
    };
    const ok = await action.run(
      () => (year ? saveYearScheme(year.id, payload) : saveSchoolScheme(payload)),
      year ? `${year.name} grading scheme saved. Lecturers have been told about the change.` : 'Fallback grading settings saved.',
    );
    if (ok) reload();
  }

  const tabs: [Tab, string, string][] = [
    ['weights', 'Mark weighting', `${splitLabel(policy)}`],
    ['grades', 'Grades & pass mark', `${policy.bands.length} grades · pass ${policy.passMark}%`],
    ...(year ? ([['semesters', 'Semesters', year.terms.some((term) => term.schemeSaved) ? 'Some semesters differ' : 'All use the year scheme']] as [Tab, string, string][]) : []),
    ['courses', 'Course splits', custom.length ? `${custom.length} customised` : year?.terms.some((term) => term.schemeSaved) ? 'Follow year or semester' : 'All on the year scheme'],
  ];

  return (
    <div className="lp-page gr-page">
      <header className="gr-top">
        <div>
          <span className="gr-eyebrow">Academic setup · Assessment policy</span>
          <h1>Grading</h1>
          <p>
            Create the grading scheme for an academic year. Assignments, quizzes and exams share 100%. Lecturers then add the tests that fill each part, and the overall mark
            follows the scheme.
          </p>
          {data.years.length > 0 && (
            <label className="gr-year-pick">
              Academic year
              <select aria-label="Academic year" value={yearId} onChange={(event) => onYear(event.target.value)}>
                {data.years.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                    {item.isActive ? ' · current' : ''}
                    {item.schemeSaved ? '' : ' · scheme not saved'}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className={`gr-saved${year?.schemeSaved || (!year && school.saved) ? '' : ' fresh'}`}>
          <i aria-hidden />
          {year?.schemeSaved ? (
            <span>
              {year.name} scheme saved
              <small>Last changed {year.scheme.updatedAt ? formatDateTime(year.scheme.updatedAt) : 'just now'}</small>
            </span>
          ) : (
            <span>
              {year ? `${year.name} scheme not saved` : 'Starting values'}
              <small>Review the split and save it so lecturers know what to assess.</small>
            </span>
          )}
        </div>
      </header>

      <Banner
        notice={action.notice}
        error={action.error}
        onClear={() => {
          action.setNotice('');
          action.setError('');
        }}
      />

      <section className="gr-summary" aria-label="Current policy">
        <div className="gr-tile wide">
          <span>Final mark</span>
          <WeightBar weights={policy} />
        </div>
        <div className="gr-tile">
          <span>Pass mark</span>
          <strong>{policy.passMark}%</strong>
          <small>or above passes</small>
        </div>
        <div className="gr-tile">
          <span>Grade scale</span>
          <strong>{policy.bands.map((band) => band.grade).join(' ')}</strong>
          <small>{policy.bands.length} grades</small>
        </div>
        <div className="gr-tile">
          <span>Courses</span>
          <strong>{data.courses.length}</strong>
          <small>{custom.length ? `${custom.length} with own split` : year?.terms.some((term) => term.schemeSaved) ? 'follow year or semester' : 'all on the default'}</small>
        </div>
      </section>

      <nav className="gr-tabs" role="tablist" aria-label="Grading sections">
        {tabs.map(([key, label, hint], index) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>
            <b>{index + 1}</b>
            <span>
              {label}
              <small>{hint}</small>
            </span>
          </button>
        ))}
      </nav>

      {tab === 'weights' && (
        <>
          <section className="gr-card">
            <header className="gr-card-head">
              <div>
                <h2>Share 100% between the three parts</h2>
                <p>Used by every course in {year?.name ?? 'the school'} that has no split of its own. A series of assignments, quizzes or exams shares that part&apos;s weight.</p>
              </div>
              <div className={`gr-total-pill${Math.abs(total - 100) < 0.001 ? ' ok' : ' bad'}`} aria-live="polite">
                <strong>{round1(total)}%</strong>
                <span>
                  {Math.abs(total - 100) < 0.001 ? 'Adds up to 100% ✓' : total < 100 ? `${round1(100 - total)}% still to share out` : `${round1(total - 100)}% too much`}
                </span>
              </div>
            </header>
            <div className="gr-big-bar">{previewOk && total > 0 ? <WeightBar weights={preview} /> : <div className="gr-bar" />}</div>
            <div className="gr-parts">
              {GRADE_COMPONENTS.map((component) => {
                const value = numberOf(draft[component]);
                return (
                  <div key={component} className={`gr-part-card ${component.toLowerCase()}`}>
                    <div className="gr-part-title">
                      <i aria-hidden>{PART_COPY[component].icon}</i>
                      <div>
                        <h3>{PART_COPY[component].title}</h3>
                        <p>{PART_COPY[component].copy}</p>
                      </div>
                    </div>
                    <div className="gr-part-input">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        inputMode="numeric"
                        aria-label={`${PART_COPY[component].title} share`}
                        value={draft[component]}
                        onChange={(event) => setDraft({ ...draft, [component]: event.target.value })}
                      />
                      <b>%</b>
                      <small>of the final mark</small>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      aria-hidden
                      tabIndex={-1}
                      value={Number.isFinite(value) ? value : 0}
                      onChange={(event) => setDraft({ ...draft, [component]: event.target.value })}
                    />
                  </div>
                );
              })}
            </div>
          </section>

          <section className="gr-card gr-try">
            <header className="gr-card-head">
              <div>
                <h2>Try it out</h2>
                <p>Type a student&apos;s average in each part to see the final mark and grade this split gives.</p>
              </div>
            </header>
            <div className="gr-try-row">
              {GRADE_COMPONENTS.map((component, index) => (
                <div key={component} className="gr-try-part">
                  <label className={component.toLowerCase()}>
                    <span>{PART_COPY[component].title} average</span>
                    <div>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={sample[component]}
                        onChange={(event) => setSample({ ...sample, [component]: event.target.value })}
                      />
                      <b>%</b>
                    </div>
                    <small>× {previewOk ? weightOf(preview, component) : '—'}%</small>
                  </label>
                  <em aria-hidden>{index < GRADE_COMPONENTS.length - 1 ? '+' : '='}</em>
                </div>
              ))}
              <div className={`gr-try-result${Number.isFinite(sampleMark) && Number.isFinite(pass) && sampleMark >= pass ? ' pass' : ' fail'}`}>
                <span>Final mark</span>
                <strong>{Number.isFinite(sampleMark) ? `${sampleMark}%` : '—'}</strong>
                <small>
                  {sampleGrade ? `Grade ${sampleGrade.grade} · ${sampleGrade.label || ''}` : 'No grade'}
                  {Number.isFinite(sampleMark) && Number.isFinite(pass) ? (sampleMark >= pass ? ' · Pass' : ' · Fail') : ''}
                </small>
              </div>
            </div>
          </section>
        </>
      )}

      {tab === 'grades' && (
        <>
          <section className="gr-card">
            <header className="gr-card-head">
              <div>
                <h2>Grade scale</h2>
                <p>Which grade each final mark earns. The marker shows the pass mark.</p>
              </div>
            </header>
            <div className="gr-scale">
              <div className="gr-scale-bar">
                {[...scale].reverse().map((band) => (
                  <span key={band.grade + band.from} style={{ flexGrow: Math.max(band.to - band.from, 0.5), background: band.colour }} title={`${band.grade}: ${band.from}–${band.to}`}>
                    <b>{band.grade}</b>
                    <small>{band.from}+</small>
                  </span>
                ))}
                {Number.isFinite(pass) && pass >= 0 && pass <= 100 && (
                  <i className="gr-scale-pass" style={{ left: `${pass}%` }}>
                    <em>Pass {pass}%</em>
                  </i>
                )}
              </div>
              <div className="gr-scale-axis" aria-hidden>
                <span>0</span>
                <span>25</span>
                <span>50</span>
                <span>75</span>
                <span>100</span>
              </div>
            </div>
          </section>

          <div className="gr-two">
            <section className="gr-card">
              <header className="gr-card-head">
                <div>
                  <h2>Grade bands</h2>
                  <p>Each grade starts at its lowest mark and runs up to the next grade.</p>
                </div>
                <button type="button" className="lp-outline gr-small" onClick={() => setBands([...bands, { grade: '', min: '', label: '' }])}>
                  + Add grade
                </button>
              </header>
              <div className="gr-band-list">
                <div className="gr-band-row head" aria-hidden>
                  <span>Grade</span>
                  <span>Marks</span>
                  <span>Meaning</span>
                  <span />
                </div>
                {bands.map((band, index) => {
                  const placed = scale.find((row) => row.grade === band.grade && row.from === numberOf(band.min));
                  return (
                    <div key={index} className="gr-band-row">
                      <div className="gr-band-grade" style={{ borderColor: placed?.colour ?? '#cbd5e1' }}>
                        <input value={band.grade} maxLength={4} aria-label="Grade" placeholder="A" onChange={(event) => setBand(index, { grade: event.target.value })} />
                      </div>
                      <div className="gr-band-range">
                        <input type="number" min={0} max={100} value={band.min} aria-label={`Lowest mark for ${band.grade}`} onChange={(event) => setBand(index, { min: event.target.value })} />
                        <span>to {placed ? (placed.to === 100 ? 100 : round1(placed.to - 0.1)) : '—'}</span>
                      </div>
                      <input value={band.label} maxLength={40} aria-label={`Meaning of ${band.grade}`} placeholder="e.g. Distinction" onChange={(event) => setBand(index, { label: event.target.value })} />
                      <button type="button" className="gr-x" aria-label={`Remove grade ${band.grade}`} disabled={bands.length <= 1} onClick={() => setBands(bands.filter((_, i) => i !== index))}>
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                          <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                        </svg>
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            <div className="gr-stack">
              <section className="gr-card">
                <header className="gr-card-head">
                  <div>
                    <h2>Pass mark</h2>
                    <p>A final mark at or above this passes the course.</p>
                  </div>
                </header>
                <div className="gr-pass-big">
                  <input type="number" min={0} max={100} aria-label="Pass mark" value={passMark} onChange={(event) => setPassMark(event.target.value)} />
                  <b>%</b>
                  {Number.isFinite(pass) && gradeFor(pass) && <small>Lowest passing grade: {gradeFor(pass)!.grade}</small>}
                </div>
              </section>
              <section className="gr-card">
                <header className="gr-card-head">
                  <div>
                    <h2>Policy notes</h2>
                    <p>Optional. Shown to staff with the policy.</p>
                  </div>
                </header>
                <textarea className="gr-notes" rows={4} maxLength={2000} placeholder="e.g. Approved by Senate, March 2026." value={notes} onChange={(event) => setNotes(event.target.value)} />
              </section>
            </div>
          </div>
        </>
      )}

      {tab === 'semesters' && year && (
        <section className="gr-card">
          <header className="gr-card-head">
            <div>
              <h2>Semester schemes</h2>
              <p>Most semesters use the {year.name} scheme. Give a semester its own split only when it is assessed differently.</p>
            </div>
          </header>
          <div className="gr-terms">
            {year.terms.map((term) => (
              <TermSchemeCard
                key={term.id}
                yearId={year.id}
                term={term}
                yearScheme={policy}
                onSaved={(message) => {
                  action.setNotice(message);
                  reload();
                }}
              />
            ))}
          </div>
        </section>
      )}

      {tab === 'courses' && (
        <section className="gr-card gr-flush">
          <header className="gr-card-head">
            <div>
              <h2>Course splits</h2>
              <p>
                {custom.length
                  ? `${custom.length} course${custom.length === 1 ? ' has its' : 's have their'} own split. All others follow the ${year?.name ?? 'year'} scheme, or their semester if that semester has its own split.`
                  : year?.terms.some((term) => term.schemeSaved)
                    ? `Courses follow the ${year.name} scheme (${splitLabel(policy)}) unless their semester has its own split. Customise a course that is assessed differently, e.g. a practical course with no exam.`
                    : `Every course uses the ${year?.name ?? 'year'} scheme (${splitLabel(policy)}). Customise a course that is assessed differently, e.g. a practical course with no exam.`}
              </p>
            </div>
            <div className="gr-tools">
              <input type="search" placeholder="Search courses" aria-label="Search courses" value={query} onChange={(event) => setQuery(event.target.value)} />
              <label className="gr-check">
                <input type="checkbox" checked={onlyCustom} onChange={(event) => setOnlyCustom(event.target.checked)} /> Customised only
              </label>
            </div>
          </header>
          {shown.length ? (
            <LecturerTable headings={['Course', 'Semester', 'Split (Assignments / Quizzes / Exams)', 'Still to set', 'Action']}>
              {shown.map((row) => {
                const weights = row.applied ?? row.override ?? policy;
                const missing = row.coverage?.missing ?? [];
                const source = row.override ? 'COURSE' : row.applied?.source ?? 'YEAR';
                return (
                  <tr key={row.course.id} className={row.override ? 'gr-custom' : ''}>
                    <td>
                      <strong>{row.course.code}</strong>
                      <small>{row.course.title}</small>
                    </td>
                    <td>{row.term?.semester ?? <span className="lp-muted">Not placed</span>}</td>
                    <td>
                      <div className="gr-split-cell">
                        <WeightBar weights={weights} compact />
                        <small>
                          {source === 'COURSE' ? (
                            <span className="gr-tag own">Own split</span>
                          ) : source === 'TERM' ? (
                            <span className="gr-tag own">{row.term?.semester ?? 'Semester'} scheme</span>
                          ) : (
                            <span className="gr-tag">{year?.name ?? 'Year'} scheme</span>
                          )}
                          {row.override?.updatedBy ? ` set by ${row.override.updatedBy}` : ''}
                        </small>
                      </div>
                    </td>
                    <td>
                      {missing.length ? (
                        <span className="gr-missing">{missing.map((component) => COMPONENT_LABELS[component]).join(', ')}</span>
                      ) : (
                        <span className="lp-muted">Ready</span>
                      )}
                    </td>
                    <td>
                      <div className="gr-actions">
                        <button type="button" className="lp-outline" onClick={() => setEditing(row)}>
                          {row.override ? 'Edit' : 'Customise'}
                        </button>
                        {row.override && (
                          <button
                            type="button"
                            className="lp-link"
                            onClick={() =>
                              confirm({
                                title: `Reset ${row.course.code}?`,
                                body: (
                                  <p>
                                    {(() => {
                                      const termScheme = year?.terms.find((term) => term.id === row.term?.id);
                                      const fallback = termScheme?.scheme ?? policy;
                                      const label = termScheme?.schemeSaved ? `${row.term?.semester ?? 'semester'} scheme` : `${year?.name ?? 'year'} scheme`;
                                      return `${row.course.code} will go back to the ${label} (${splitLabel(fallback)}, pass mark ${fallback.passMark}%).`;
                                    })()}
                                  </p>
                                ),
                                confirmLabel: 'Reset to default',
                                onConfirm: async () => {
                                  if (await action.run(() => resetCourseScheme(row.course.id, year?.id), `${row.course.code} now follows the semester or year scheme.`)) reload();
                                },
                              })
                            }
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </LecturerTable>
          ) : (
            <EmptyState title="No courses match">Try another search.</EmptyState>
          )}
        </section>
      )}

      <LecturerNote title="How a final mark is worked out">
        Each part is the average of the percentages a student scored in it, so a 20-mark quiz and a 50-mark quiz count the same. A missed assignment counts as 0 once its
        deadline passes. Until every part is assessed, students and lecturers see a running mark based on the parts done so far.
      </LecturerNote>

      {(dirty || (year && !year.schemeSaved) || (!year && !school.saved) || (showErrors && problems.length > 0)) && (
        <div className="gr-savebar" role="region" aria-label="Unsaved changes">
          <div>
            <strong>{year ? `Unsaved changes to the ${year.name} scheme` : 'Unsaved changes to the fallback scheme'}</strong>
            {showErrors && problems.length > 0 ? (
              <ul>
                {problems.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            ) : (
              <small>Saving tells lecturers about the change. Courses with their own split are not affected.</small>
            )}
          </div>
          <button type="button" className="lp-outline" disabled={!dirty} onClick={undo}>
            Undo
          </button>
          <button type="button" className="lp-primary" disabled={action.busy || (!dirty && Boolean(year?.schemeSaved))} onClick={() => void saveSchool()}>
            {action.busy ? 'Saving…' : year ? `Save ${year.name} scheme` : 'Save fallback scheme'}
          </button>
        </div>
      )}

      {editing && (
        <CourseSplitDialog
          row={editing}
          school={policy}
          yearId={year?.id}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            setEditing(null);
            action.setNotice(message);
            reload();
          }}
        />
      )}
      {dialog}
    </div>
  );
}

function TermSchemeCard({
  yearId,
  term,
  yearScheme,
  onSaved,
}: {
  yearId: string;
  term: NonNullable<Settings['year']>['terms'][number];
  yearScheme: Weights & { passMark: number };
  onSaved: (message: string) => void;
}) {
  const start = term.scheme ?? yearScheme;
  const [draft, setDraft] = useState<WeightDraft>(() => draftOf(start));
  const [passMark, setPassMark] = useState(String(start.passMark));
  const [open, setOpen] = useState(false);
  const action = useAction();
  const problems = weightProblems(draft, passMark);
  const weights = weightsOf(draft);

  return (
    <article className={`gr-term${term.schemeSaved ? ' own' : ''}`}>
      <header>
        <div>
          <strong>{term.semester}</strong>
          <small>{term.name}</small>
        </div>
        <WeightBar weights={term.scheme ?? yearScheme} compact />
      </header>
      <p>{term.schemeSaved ? 'This semester has its own split.' : 'Uses the year scheme.'}</p>
      <div className="gr-actions">
        <button type="button" className="lp-outline" onClick={() => setOpen(!open)}>
          {open ? 'Close' : term.schemeSaved ? 'Edit semester split' : 'Give this semester its own split'}
        </button>
        {term.schemeSaved && (
          <button
            type="button"
            className="lp-link"
            onClick={() =>
              void action.run(() => resetTermScheme(yearId, term.id), `${term.semester} now uses the year scheme.`).then((ok) => {
                if (ok) onSaved(`${term.semester} now uses the year scheme.`);
              })
            }
          >
            Use year scheme
          </button>
        )}
      </div>
      {open && (
        <div className="gr-dialog">
          <WeightInputs draft={draft} onChange={setDraft} />
          <label className="gr-pass">
            <span>Pass mark</span>
            <input type="number" min={0} max={100} value={passMark} onChange={(event) => setPassMark(event.target.value)} />
            <b>%</b>
          </label>
          {problems.length > 0 && (
            <ul className="gr-problems">
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          )}
          <Banner error={action.error} />
          <button
            type="button"
            className="lp-primary"
            disabled={action.busy || problems.length > 0}
            onClick={() =>
              void action
                .run(() => saveTermScheme(yearId, term.id, { ...weights, passMark: numberOf(passMark), notes: null }), `${term.semester} split saved.`)
                .then((ok) => {
                  if (ok) {
                    setOpen(false);
                    onSaved(`${term.semester} now counts assignments ${weights.assignmentsWeight}%, quizzes ${weights.quizzesWeight}% and exams ${weights.examsWeight}%.`);
                  }
                })
            }
          >
            Save semester split
          </button>
        </div>
      )}
    </article>
  );
}

function CourseSplitDialog({
  row,
  school,
  yearId,
  onClose,
  onSaved,
}: {
  row: Settings['courses'][number];
  school: Weights & { passMark: number };
  yearId?: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const start = row.override ?? row.applied ?? school;
  const [draft, setDraft] = useState<WeightDraft>(() => draftOf(start));
  const [passMark, setPassMark] = useState(String(start.passMark));
  const [notes, setNotes] = useState(row.override?.notes ?? '');
  const [showErrors, setShowErrors] = useState(false);
  const action = useAction();
  const problems = weightProblems(draft, passMark);
  const weights = weightsOf(draft);

  const presets: [string, Weights][] = [
    [row.applied?.source === 'TERM' ? 'Semester scheme' : 'Year scheme', row.applied ?? school],
    ['No quizzes', { assignmentsWeight: 40, quizzesWeight: 0, examsWeight: 60 }],
    ['Coursework only', { assignmentsWeight: 70, quizzesWeight: 30, examsWeight: 0 }],
    ['Exam heavy', { assignmentsWeight: 20, quizzesWeight: 10, examsWeight: 70 }],
  ];

  async function save() {
    if (problems.length) {
      setShowErrors(true);
      return;
    }
    if (await action.run(() => saveCourseScheme(row.course.id, { ...weights, passMark: numberOf(passMark), notes: notes.trim() || null }, yearId))) {
      onSaved(`${row.course.code} now counts assignments ${weights.assignmentsWeight}%, quizzes ${weights.quizzesWeight}% and exams ${weights.examsWeight}%. Its students and lecturers were notified.`);
    }
  }

  return (
    <LecturerDialog label={`Grading split for ${row.course.code}`} onClose={onClose}>
      <div className="gr-dialog">
        <h2>
          {row.course.code} · {row.course.title}
        </h2>
        <p className="lp-muted">
          Only this course changes. {row.applied?.source === 'TERM' ? `${row.term?.semester ?? 'Semester'} scheme` : 'Year scheme'}: {splitLabel(row.applied ?? school)}.
        </p>
        <div className="gr-presets">
          {presets.map(([label, preset]) => (
            <button key={label} type="button" className="lp-outline" onClick={() => setDraft(draftOf(preset))}>
              {label} <small>{splitLabel(preset)}</small>
            </button>
          ))}
        </div>
        <WeightInputs draft={draft} onChange={setDraft} />
        {GRADE_COMPONENTS.every((component) => Number.isFinite(weightOf(weights, component))) && <WeightBar weights={weights} />}
        <label className="gr-pass">
          <span>Pass mark</span>
          <input type="number" min={0} max={100} value={passMark} onChange={(event) => setPassMark(event.target.value)} />
          <b>%</b>
        </label>
        <textarea className="gr-notes" rows={2} maxLength={2000} placeholder="Why this course is different (optional)" value={notes} onChange={(event) => setNotes(event.target.value)} />
        {showErrors && problems.length > 0 && (
          <ul className="gr-problems">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        )}
        <Banner error={action.error} />
        <div className="lp-actions">
          <button type="button" className="lp-primary" disabled={action.busy} onClick={() => void save()}>
            {action.busy ? 'Saving…' : 'Save split'}
          </button>
          <button type="button" className="lp-outline" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </LecturerDialog>
  );
}
