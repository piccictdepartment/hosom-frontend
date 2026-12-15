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
  saveCourseScheme,
  saveSchoolScheme,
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
  const settings = useLoader(getGradingSettings);
  const data = settings.data;
  return data ? <SettingsBody key={data.school.updatedAt ?? 'default'} data={data} reload={() => void settings.reload()} /> : (
    <div className="lp-page">
      <h1>Grading</h1>
      {settings.error ? <Banner error={settings.error} /> : <LoadingState label="Loading grading settings…" />}
    </div>
  );
}

type Tab = 'weights' | 'grades' | 'courses';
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

function SettingsBody({ data, reload }: { data: Settings; reload: () => void }) {
  const school = data.school;
  const action = useAction();
  const { confirm, dialog } = useConfirm();
  const [tab, setTab] = useState<Tab>('weights');
  const [draft, setDraft] = useState<WeightDraft>(() => draftOf(school));
  const [passMark, setPassMark] = useState(String(school.passMark));
  const [bands, setBands] = useState<BandDraft[]>(() => school.bands.map((band) => ({ grade: band.grade, min: String(band.min), label: band.label })));
  const [notes, setNotes] = useState(school.notes ?? '');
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
    JSON.stringify(weightsOf(draft)) !== JSON.stringify({ assignmentsWeight: school.assignmentsWeight, quizzesWeight: school.quizzesWeight, examsWeight: school.examsWeight }) ||
    numberOf(passMark) !== school.passMark ||
    notes !== (school.notes ?? '') ||
    JSON.stringify(bands.map((band) => [band.grade, numberOf(band.min), band.label])) !== JSON.stringify(school.bands.map((band) => [band.grade, band.min, band.label]));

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
    setDraft(draftOf(school));
    setPassMark(String(school.passMark));
    setNotes(school.notes ?? '');
    setBands(school.bands.map((band) => ({ grade: band.grade, min: String(band.min), label: band.label })));
    setShowErrors(false);
  }
  async function saveSchool() {
    if (problems.length) {
      setShowErrors(true);
      return;
    }
    const ok = await action.run(
      () =>
        saveSchoolScheme({
          ...weightsOf(draft),
          passMark: numberOf(passMark),
          notes: notes.trim() || null,
          bands: bands.map((band): GradeBand => ({ grade: band.grade.trim(), min: numberOf(band.min), label: band.label.trim() || band.grade.trim() })),
        }),
      'Grading settings saved. Lecturers have been told about the change.',
    );
    if (ok) reload();
  }

  const tabs: [Tab, string, string][] = [
    ['weights', 'Mark weighting', `${splitLabel(school)}`],
    ['grades', 'Grades & pass mark', `${school.bands.length} grades · pass ${school.passMark}%`],
    ['courses', 'Course splits', custom.length ? `${custom.length} customised` : 'All on default'],
  ];

  return (
    <div className="lp-page gr-page">
      <header className="gr-top">
        <div>
          <span className="gr-eyebrow">Academic setup · Assessment policy</span>
          <h1>Grading</h1>
          <p>Decide how assignments, quizzes and exams make up every student&apos;s final mark, which grade each mark earns, and which courses are assessed differently.</p>
        </div>
        <div className={`gr-saved${school.updatedAt ? '' : ' fresh'}`}>
          <i aria-hidden />
          {school.updatedAt ? (
            <span>
              Saved policy
              <small>Last changed {formatDateTime(school.updatedAt)}</small>
            </span>
          ) : (
            <span>
              Starting values
              <small>Not saved yet. Review and save to make it official.</small>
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
          <WeightBar weights={school} />
        </div>
        <div className="gr-tile">
          <span>Pass mark</span>
          <strong>{school.passMark}%</strong>
          <small>or above passes</small>
        </div>
        <div className="gr-tile">
          <span>Grade scale</span>
          <strong>{school.bands.map((band) => band.grade).join(' ')}</strong>
          <small>{school.bands.length} grades</small>
        </div>
        <div className="gr-tile">
          <span>Courses</span>
          <strong>{data.courses.length}</strong>
          <small>{custom.length ? `${custom.length} with own split` : 'all on the default'}</small>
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
                <p>Used by every course that has no split of its own.</p>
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

      {tab === 'courses' && (
        <section className="gr-card gr-flush">
          <header className="gr-card-head">
            <div>
              <h2>Course splits</h2>
              <p>
                {custom.length
                  ? `${custom.length} course${custom.length === 1 ? ' has its' : 's have their'} own split. All others use the school default (${splitLabel(school)}).`
                  : `Every course uses the school default (${splitLabel(school)}). Customise a course that is assessed differently, e.g. a practical course with no exam.`}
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
            <LecturerTable headings={['Course', 'Programme', 'Split (Assignments / Quizzes / Exams)', 'Pass mark', 'Action']}>
              {shown.map((row) => {
                const weights = row.override ?? school;
                return (
                  <tr key={row.course.id} className={row.override ? 'gr-custom' : ''}>
                    <td>
                      <strong>{row.course.code}</strong>
                      <small>{row.course.title}</small>
                    </td>
                    <td>{row.course.program?.code ?? <span className="lp-muted">Shared</span>}</td>
                    <td>
                      <div className="gr-split-cell">
                        <WeightBar weights={weights} compact />
                        <small>
                          {row.override ? <span className="gr-tag own">Own split</span> : <span className="gr-tag">School default</span>}
                          {row.override?.updatedBy ? ` set by ${row.override.updatedBy}` : ''}
                        </small>
                      </div>
                    </td>
                    <td>{weights.passMark}%</td>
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
                                body: <p>{row.course.code} will go back to the school default ({splitLabel(school)}, pass mark {school.passMark}%).</p>,
                                confirmLabel: 'Reset to default',
                                onConfirm: async () => {
                                  if (await action.run(() => resetCourseScheme(row.course.id), `${row.course.code} now uses the school default.`)) reload();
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

      {(dirty || (showErrors && problems.length > 0)) && (
        <div className="gr-savebar" role="region" aria-label="Unsaved changes">
          <div>
            <strong>Unsaved changes to the school default</strong>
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
          <button type="button" className="lp-primary" disabled={action.busy || !dirty} onClick={() => void saveSchool()}>
            {action.busy ? 'Saving…' : 'Save school default'}
          </button>
        </div>
      )}

      {editing && (
        <CourseSplitDialog
          row={editing}
          school={school}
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

function CourseSplitDialog({
  row,
  school,
  onClose,
  onSaved,
}: {
  row: Settings['courses'][number];
  school: Settings['school'];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const start = row.override ?? school;
  const [draft, setDraft] = useState<WeightDraft>(() => draftOf(start));
  const [passMark, setPassMark] = useState(String(start.passMark));
  const [notes, setNotes] = useState(row.override?.notes ?? '');
  const [showErrors, setShowErrors] = useState(false);
  const action = useAction();
  const problems = weightProblems(draft, passMark);
  const weights = weightsOf(draft);

  const presets: [string, Weights][] = [
    ['School default', school],
    ['No quizzes', { assignmentsWeight: 40, quizzesWeight: 0, examsWeight: 60 }],
    ['Coursework only', { assignmentsWeight: 70, quizzesWeight: 30, examsWeight: 0 }],
    ['Exam heavy', { assignmentsWeight: 20, quizzesWeight: 10, examsWeight: 70 }],
  ];

  async function save() {
    if (problems.length) {
      setShowErrors(true);
      return;
    }
    if (await action.run(() => saveCourseScheme(row.course.id, { ...weights, passMark: numberOf(passMark), notes: notes.trim() || null }))) {
      onSaved(`${row.course.code} now counts assignments ${weights.assignmentsWeight}%, quizzes ${weights.quizzesWeight}% and exams ${weights.examsWeight}%. Its students and lecturers were notified.`);
    }
  }

  return (
    <LecturerDialog label={`Grading split for ${row.course.code}`} onClose={onClose}>
      <div className="gr-dialog">
        <h2>
          {row.course.code} · {row.course.title}
        </h2>
        <p className="lp-muted">Only this course changes. School default: {splitLabel(school)}.</p>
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
