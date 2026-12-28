'use client';

import { useMemo, useState } from 'react';
import { LecturerDialog } from '@/components/lecturer/lecturer-pages';
import { Banner, EmptyState, LoadingState, useAction, useLoader } from '@/components/learning/shared';
import { useConfirm } from '@/components/system-admin/admin-shared';
import { fullName } from '@/lib/learning-api';
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  createBankItem,
  deleteBankItem,
  listBank,
  marksLabel,
  updateBankItem,
  type BankItem,
  type Difficulty,
  type QuestionType,
} from '@/lib/assessments-api';
import { LETTERS, QuestionEditor, bankInputOf, blankQuestion, defaultAnswerLines, newKey, questionProblems, type QuestionDraft } from './question-editor';

type Course = { id: string; code: string; title: string };

function BankFilters({
  courses,
  course,
  setCourse,
  type,
  setType,
  topic,
  setTopic,
  topics,
  query,
  setQuery,
  lockCourse,
}: {
  courses: Course[];
  course: string;
  setCourse: (value: string) => void;
  type: QuestionType | '';
  setType: (value: QuestionType | '') => void;
  topic: string;
  setTopic: (value: string) => void;
  topics: string[];
  query: string;
  setQuery: (value: string) => void;
  lockCourse?: boolean;
}) {
  return (
    <div className="lp-filters qb-filters">
      {!lockCourse && (
        <select aria-label="Course" value={course} onChange={(event) => setCourse(event.target.value)}>
          <option value="">All my courses</option>
          {courses.map((item) => (
            <option key={item.id} value={item.id}>
              {item.code} · {item.title}
            </option>
          ))}
        </select>
      )}
      <select aria-label="Question type" value={type} onChange={(event) => setType(event.target.value as QuestionType | '')}>
        <option value="">All types</option>
        <option value="MCQ">Multiple choice</option>
        <option value="STRUCTURED">Structured</option>
      </select>
      <select aria-label="Topic" value={topic} onChange={(event) => setTopic(event.target.value)}>
        <option value="">All topics</option>
        {topics.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>
      <input type="search" aria-label="Search the bank" placeholder="Search questions" value={query} onChange={(event) => setQuery(event.target.value)} />
    </div>
  );
}

function BankQuestion({ item, selected, onToggle, actions }: { item: BankItem; selected?: boolean; onToggle?: () => void; actions?: React.ReactNode }) {
  const body = (
    <>
      <div className="qb-item-top">
        <span className={`qb-type ${item.type === 'MCQ' ? 'mcq' : 'written'}`}>{item.type === 'MCQ' ? 'Multiple choice' : 'Structured'}</span>
        <span className="qb-marks">{marksLabel(item.marks)}</span>
        {item.topic && <span className="qb-tag">{item.topic}</span>}
        {item.difficulty && <span className={`qb-tag diff-${item.difficulty.toLowerCase()}`}>{DIFFICULTY_LABELS[item.difficulty]}</span>}
        <span className="qb-course">{item.course.code}</span>
      </div>
      <p className="qb-text">{item.text}</p>
      {item.type === 'MCQ' ? (
        <ul className="qb-choices">
          {(item.choices ?? []).map((choice, index) => (
            <li key={index} className={choice.isCorrect ? 'correct' : ''}>
              <b>{LETTERS[index]}</b> {choice.text}
            </li>
          ))}
        </ul>
      ) : (
        item.answerGuide && <p className="qb-guide">Guide: {item.answerGuide}</p>
      )}
      <small className="lp-muted">
        By {fullName(item.createdBy)} · used {item.timesUsed} time{item.timesUsed === 1 ? '' : 's'}
      </small>
    </>
  );
  if (onToggle) {
    return (
      <li className={`qb-item pick${selected ? ' selected' : ''}`}>
        <label>
          <input type="checkbox" checked={Boolean(selected)} onChange={onToggle} />
          <div>{body}</div>
        </label>
      </li>
    );
  }
  return (
    <li className="qb-item">
      <div>{body}</div>
      {actions && <div className="qb-item-actions">{actions}</div>}
    </li>
  );
}

/** Choose questions from the bank to add to a paper. */
export function BankPicker({ courseId, courseLabel, onPick, onClose }: { courseId: string; courseLabel: string; onPick: (items: BankItem[]) => void; onClose: () => void }) {
  const bank = useLoader(() => listBank({ courseId }), [courseId]);
  const [type, setType] = useState<QuestionType | ''>('');
  const [topic, setTopic] = useState('');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const items = (bank.data?.items ?? []).filter(
    (item) => (!type || item.type === type) && (!topic || item.topic === topic) && `${item.text} ${item.topic ?? ''}`.toLowerCase().includes(query.toLowerCase()),
  );
  const chosen = (bank.data?.items ?? []).filter((item) => picked.includes(item.id));
  const total = chosen.reduce((sum, item) => sum + item.marks, 0);

  return (
    <LecturerDialog label="Add from question bank" onClose={onClose} wide>
      <h2>Question bank · {courseLabel}</h2>
      <p className="lp-muted">Tick the questions to add. They are copied into the paper, so you can still edit them there.</p>
      <BankFilters courses={[]} course={courseId} setCourse={() => undefined} lockCourse type={type} setType={setType} topic={topic} setTopic={setTopic} topics={bank.data?.topics ?? []} query={query} setQuery={setQuery} />
      {bank.loading && !bank.data ? (
        <LoadingState label="Loading the bank…" />
      ) : bank.error ? (
        <Banner error={bank.error} />
      ) : items.length ? (
        <>
          <div className="qb-select-all">
            <button type="button" className="lp-link" onClick={() => setPicked((current) => [...new Set([...current, ...items.map((item) => item.id)])])}>
              Select all {items.length} shown
            </button>
            {picked.length > 0 && (
              <button type="button" className="lp-link" onClick={() => setPicked([])}>
                Clear
              </button>
            )}
          </div>
          <ul className="qb-list">
            {items.map((item) => (
              <BankQuestion key={item.id} item={item} selected={picked.includes(item.id)} onToggle={() => setPicked((current) => (current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id]))} />
            ))}
          </ul>
        </>
      ) : (
        <EmptyState title={bank.data?.items.length ? 'No questions match' : 'The bank is empty for this course'}>
          {bank.data?.items.length ? 'Try another filter.' : 'Save questions with the ☆ button while writing a paper, or add them under Question bank.'}
        </EmptyState>
      )}
      <div className="lp-actions qb-picker-foot">
        <button type="button" className="lp-primary" disabled={!chosen.length} onClick={() => onPick(chosen)}>
          Add {chosen.length || ''} question{chosen.length === 1 ? '' : 's'}
          {chosen.length ? ` · ${marksLabel(total)}` : ''}
        </button>
        <button type="button" className="lp-outline" onClick={onClose}>
          Cancel
        </button>
      </div>
    </LecturerDialog>
  );
}

type Editing = { id: string | null; courseId: string; topic: string; difficulty: Difficulty | ''; question: QuestionDraft };

/** The lecturer's question bank: questions written ahead of time, per course, ready to reuse in quizzes and exams. */
export function QuestionBankWorkspace({ courses, onUseInPaper }: { courses: Course[]; onUseInPaper: (courseId: string, items: BankItem[]) => void }) {
  const [course, setCourse] = useState('');
  const bank = useLoader(() => listBank(course ? { courseId: course } : {}), [course]);
  const action = useAction();
  const { confirm, dialog } = useConfirm();
  const [type, setType] = useState<QuestionType | ''>('');
  const [topic, setTopic] = useState('');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Editing | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);

  const all = useMemo(() => bank.data?.items ?? [], [bank.data]);
  const items = all.filter(
    (item) => (!type || item.type === type) && (!topic || item.topic === topic) && `${item.text} ${item.topic ?? ''} ${item.course.code}`.toLowerCase().includes(query.toLowerCase()),
  );
  const chosen = all.filter((item) => picked.includes(item.id));
  const chosenCourses = [...new Set(chosen.map((item) => item.courseId))];
  const counts = { mcq: all.filter((item) => item.type === 'MCQ').length, written: all.filter((item) => item.type === 'STRUCTURED').length };

  function startNew(questionType: QuestionType) {
    setShowErrors(false);
    setEditing({ id: null, courseId: course || courses[0]?.id || '', topic: topic, difficulty: '', question: blankQuestion(questionType) });
  }

  function startEdit(item: BankItem) {
    setShowErrors(false);
    setEditing({
      id: item.id,
      courseId: item.courseId,
      topic: item.topic ?? '',
      difficulty: item.difficulty ?? '',
      question: {
        key: newKey(),
        type: item.type,
        sectionKey: null,
        text: item.text,
        marks: String(item.marks),
        explanation: item.explanation ?? '',
        answerGuide: item.answerGuide ?? '',
        answerLines: item.type === 'STRUCTURED' ? String(item.answerLines ?? defaultAnswerLines(item.marks)) : '',
        choices: (item.choices ?? []).map((choice) => ({ key: newKey(), text: choice.text, isCorrect: choice.isCorrect })),
      },
    });
  }

  async function save(another: boolean) {
    if (!editing) return;
    const problems = questionProblems(editing.question, 'The question');
    if (!editing.courseId) problems.unshift('Choose a course.');
    if (problems.length) {
      setShowErrors(true);
      action.setError(problems[0]!);
      return;
    }
    const input = bankInputOf(editing.question, editing.courseId, { topic: editing.topic.trim() || null, difficulty: editing.difficulty || null });
    const ok = await action.run(() => (editing.id ? updateBankItem(editing.id, input) : createBankItem(input)), editing.id ? 'Question updated.' : 'Question saved to the bank.');
    if (!ok) return;
    void bank.reload();
    if (another && !editing.id) {
      setShowErrors(false);
      setEditing({ ...editing, question: blankQuestion(editing.question.type) });
    } else setEditing(null);
  }

  return (
    <div className="qb-workspace">
      <div className="qb-head">
        <div>
          <h2>Question bank</h2>
          <p className="lp-muted">
            Write questions ahead of time and keep them per course. Pick them when setting a quiz or exam, or tick some here and build a paper from them.
            {all.length > 0 && ` ${counts.mcq} multiple choice · ${counts.written} structured.`}
          </p>
        </div>
        <div className="aq-new-buttons">
          <button className="lp-primary" onClick={() => startNew('MCQ')} disabled={!courses.length}>
            + Multiple choice
          </button>
          <button className="lp-outline" onClick={() => startNew('STRUCTURED')} disabled={!courses.length}>
            + Structured
          </button>
        </div>
      </div>
      <BankFilters courses={courses} course={course} setCourse={setCourse} type={type} setType={setType} topic={topic} setTopic={setTopic} topics={bank.data?.topics ?? []} query={query} setQuery={setQuery} />
      <Banner
        notice={action.notice}
        error={editing ? '' : action.error || bank.error}
        onClear={() => {
          action.setNotice('');
          action.setError('');
        }}
      />
      {picked.length > 0 && (
        <div className="qb-selection">
          <span>
            <strong>{picked.length}</strong> selected · {marksLabel(chosen.reduce((sum, item) => sum + item.marks, 0))}
          </span>
          <button
            type="button"
            className="lp-primary"
            disabled={chosenCourses.length !== 1}
            title={chosenCourses.length !== 1 ? 'Pick questions from one course' : undefined}
            onClick={() => {
              onUseInPaper(chosenCourses[0]!, chosen);
              setPicked([]);
            }}
          >
            Build a paper from these
          </button>
          <button type="button" className="lp-outline" onClick={() => setPicked([])}>
            Clear
          </button>
          {chosenCourses.length > 1 && <small>Questions from different courses can&apos;t go in one paper.</small>}
        </div>
      )}
      {bank.loading && !bank.data ? (
        <LoadingState label="Loading the bank…" />
      ) : items.length ? (
        <ul className="qb-list">
          {items.map((item) => (
            <li key={item.id} className={`qb-row${picked.includes(item.id) ? ' selected' : ''}`}>
              <input
                type="checkbox"
                aria-label="Select question"
                checked={picked.includes(item.id)}
                onChange={() => setPicked((current) => (current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id]))}
              />
              <ul className="qb-inline">
                <BankQuestion
                  item={item}
                  actions={
                    <>
                      <button type="button" className="lp-outline" onClick={() => startEdit(item)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className="lp-outline ll-danger-text"
                        onClick={() =>
                          confirm({
                            title: 'Delete this question from the bank?',
                            body: <p>Papers that already use it keep their copy.</p>,
                            confirmLabel: 'Delete',
                            danger: true,
                            onConfirm: () =>
                              action.run(async () => {
                                await deleteBankItem(item.id);
                                await bank.reload();
                              }, 'Question deleted from the bank.'),
                          })
                        }
                      >
                        Delete
                      </button>
                    </>
                  }
                />
              </ul>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={all.length ? 'No questions match' : 'Your question bank is empty'}>
          {all.length ? 'Try another filter.' : 'Add questions here, or press ☆ on a question while writing a paper to keep it for later.'}
        </EmptyState>
      )}

      {editing && (
        <LecturerDialog label={editing.id ? 'Edit bank question' : 'Add to question bank'} onClose={() => setEditing(null)} wide>
          <h2>{editing.id ? 'Edit question' : `New ${QUESTION_TYPE_LABELS[editing.question.type].toLowerCase()} question`}</h2>
          <div className="lp-form-grid aq-grid-3">
            <label>
              Course
              <select value={editing.courseId} onChange={(event) => setEditing({ ...editing, courseId: event.target.value })}>
                {courses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.code} · {item.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Topic
              <input list="qb-topics" value={editing.topic} maxLength={120} placeholder="e.g. Pauline epistles" onChange={(event) => setEditing({ ...editing, topic: event.target.value })} />
              <datalist id="qb-topics">
                {(bank.data?.topics ?? []).map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </label>
            <label>
              Difficulty
              <select value={editing.difficulty} onChange={(event) => setEditing({ ...editing, difficulty: event.target.value as Difficulty | '' })}>
                <option value="">Not set</option>
                {(Object.keys(DIFFICULTY_LABELS) as Difficulty[]).map((value) => (
                  <option key={value} value={value}>
                    {DIFFICULTY_LABELS[value]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <ol className="aq-question-list">
            <QuestionEditor
              question={editing.question}
              number={1}
              invalid={showErrors && questionProblems(editing.question, 'q').length > 0}
              onChange={(change) => setEditing((current) => (current ? { ...current, question: change(current.question) } : current))}
            />
          </ol>
          <Banner error={action.error} />
          <div className="lp-actions">
            <button type="button" className="lp-primary" disabled={action.busy} onClick={() => save(false)}>
              {action.busy ? 'Saving…' : editing.id ? 'Save changes' : 'Save to bank'}
            </button>
            {!editing.id && (
              <button type="button" className="lp-outline" disabled={action.busy} onClick={() => save(true)}>
                Save &amp; add another
              </button>
            )}
            <button type="button" className="lp-outline" onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </LecturerDialog>
      )}
      {dialog}
    </div>
  );
}
