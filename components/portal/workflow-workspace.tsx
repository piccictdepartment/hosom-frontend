
'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { courses, roles, type RoleSlug } from '@/lib/demo-data';
import { useWorkflows } from '@/components/providers/workflow-provider';
import type { Assessment, CandidateStatus, Notice, Requisition } from '@/lib/workflows';
import {
  listFeeAccounts,
  type FeeAccountRecord,
  type FeePaymentRecord,
} from '@/lib/api';
import { StudentModal } from '@/components/student/student-modal';
import { EventsWorkspace } from './events-workspace';

const money = (value: number | string) =>
  `MWK ${Number(value || 0).toLocaleString('en-GB')}`;

const actionLabel = (status: string) => (status === 'Published' ? 'Published' : status);

function Status({ value }: { value: string }) {
  return (
    <span
      className={`flow-status ${['Published', 'Enrolled', 'Approved', 'Confirmed', 'Reviewed', 'Marked', 'Payment initiated'].includes(value) ? 'is-done' : ''}`}
    >
      {actionLabel(value)}
    </span>
  );
}

function FormButton({ children }: { children: React.ReactNode }) {
  return (
    <button className="flow-button" type="submit">
      {children}
    </button>
  );
}

function Empty({ message }: { message: string }) {
  return <div className="flow-empty">{message}</div>;
}

function WorkflowIntro({
  title,
  detail,
  step,
}: {
  title: string;
  detail: string;
  step: string;
}) {
  return (
    <div className="flow-intro">
      <div>
        <p className="eyebrow">{step}</p>
        <h2>{title}</h2>
        <p>{detail}</p>
      </div>
      <span aria-hidden="true">✦</span>
    </div>
  );
}

export function WorkflowWorkspace({ role, section }: { role: RoleSlug; section: string }) {
  const { dispatch } = useWorkflows();

  return (
    <div className="workflow-page">
      <div className="flow-page-heading">
        <div>
          <p className="eyebrow">{roles[role].label} workspace</p>
          <h1>{section === 'Finance' ? 'Fees & payments' : section}</h1>
        </div>
        <button
          className="flow-reset"
          onClick={() => dispatch({ type: 'reset' })}
          title="Restore all initial demo records"
        >
          Reset demo processes
        </button>
      </div>

      {['Applications', 'Admissions', 'Enrolment', 'Admission Approvals'].includes(section) ? (
        <AdmissionsWorkflow section={section} />
      ) : null}

      {[
        'Assessments',
        'Assignments',
        'Quizzes & Exams',
        'Submissions',
        'Marks',
        'Exam Approval',
        'Results Approval',
        'Results Publication',
        'Results',
      ].includes(section) ? (
        <AssessmentWorkflow role={role} section={section} />
      ) : null}

      {['Learning Space', 'Library', 'Materials'].includes(section) ? (
        <LearningWorkflow role={role} section={section} />
      ) : null}

      {[
        'Finance',
        'Payments',
        'Receipts',
        'Receipts & Balances',
        'Fee Accounts',
        'Fees Collection',
        'Balances',
      ].includes(section) ? (
        <FinanceWorkflow role={role} section={section} />
      ) : null}

      {['Requisition', 'Requisitions'].includes(section) ? (
        <RequisitionWorkflow role={role} />
      ) : null}

      {['Announcements', 'Course Announcements', 'Notifications'].includes(section) ? (
        <NoticeWorkflow role={role} />
      ) : null}

      {['Events', 'Operations'].includes(section) ? (
        <EventsWorkspace role={role} section={section} />
      ) : null}

      <p className="flow-footnote">
        Demo process · Changes last only while this page remains open. Refreshing clears them. No
        real submission, payment, email, or account change occurs.
      </p>
    </div>
  );
}

function AdmissionsWorkflow({ section }: { section: string }) {
  const { state, dispatch } = useWorkflows();
  const [cohort, setCohort] = useState('2026 · Semester 2');

  const eligible =
    section === 'Applications'
      ? ['Submitted', 'Selected']
      : section === 'Admissions'
        ? ['Selected', 'Admitted', 'Approved', 'Published']
        : section === 'Admission Approvals'
          ? ['Admitted', 'Approved']
          : ['Published', 'Enrolled'];

  const items = state.candidates.filter((row) => eligible.includes(row.status));

  function next(status: CandidateStatus): CandidateStatus | null {
    if (section === 'Applications' && status === 'Submitted') return 'Selected';
    if (section === 'Admissions' && status === 'Selected') return 'Admitted';
    if (section === 'Admission Approvals' && status === 'Admitted') return 'Approved';
    if (section === 'Admissions' && status === 'Approved') return 'Published';
    if (section === 'Enrolment' && status === 'Published') return 'Enrolled';
    return null;
  }

  const title =
    {
      Applications: 'Review applications',
      Admissions: 'Admit and publish candidates',
      'Admission Approvals': 'Approve admissions',
      Enrolment: 'Place students into a cohort',
    }[section] || 'Admissions';

  return (
    <>
      <WorkflowIntro
        title={title}
        detail="Candidates move through selection, admission, academic approval, publication and enrolment. Each action is reflected in the next role's workspace."
        step="ADMISSIONS WORKFLOW"
      />

      {section === 'Enrolment' && (
        <label className="flow-field cohort-field">
          Academic cohort
          <input
            value={cohort}
            onChange={(e) => setCohort(e.target.value)}
            required
            placeholder="2026 · Semester 2"
          />
        </label>
      )}

      <div className="flow-list">
        {items.length ? (
          items.map((row) => {
            const target = next(row.status);

            return (
              <article className="flow-item flow-item-stacked" key={row.id}>
                <div className="flow-item-top">
                  <div className="flow-item-main">
                    <span className="flow-reference">{row.id}</span>
                    <h3>{row.name}</h3>
                    <p>
                      {row.programme}
                      {row.cohort ? ` · ${row.cohort}` : ''}
                    </p>
                  </div>
                  <Status value={row.status} />
                </div>

                <details className="flow-candidate-details">
                  <summary>Review candidate details</summary>
                  <dl>
                    {Object.entries(
                      row.details ?? {
                        Programme: row.programme,
                        Intake: '2026 · Semester 2',
                        'Application reference': row.id,
                      },
                    )
                      .filter(([key, value]) => value && !['nationalIdName'].includes(key))
                      .map(([key, value]) => (
                        <div key={key}>
                          <dt>{key.replace(/([A-Z])/g, ' $1').trim()}</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}

                    {row.details?.nationalIdName && (
                      <div>
                        <dt>National ID selection</dt>
                        <dd>{row.details.nationalIdName} · file not uploaded</dd>
                      </div>
                    )}
                  </dl>
                </details>

                {target && (
                  <div className="flow-actions">
                    <button
                      className="flow-button"
                      disabled={target === 'Enrolled' && !cohort.trim()}
                      onClick={() =>
                        dispatch({
                          type: 'candidate/status',
                          id: row.id,
                          status: target,
                          cohort: target === 'Enrolled' ? cohort.trim() : undefined,
                        })
                      }
                    >
                      {
                        (
                          {
                            Selected: 'Select',
                            Admitted: 'Admit',
                            Approved: 'Approve',
                            Published: 'Publish',
                            Enrolled: 'Enrol',
                          } as Record<string, string>
                        )[target]
                      }
                    </button>
                  </div>
                )}
              </article>
            );
          })
        ) : (
          <Empty message="No candidates at this stage yet. Complete the preceding workflow step to see them here." />
        )}
      </div>
    </>
  );
}

function AssessmentWorkflow({ role, section }: { role: RoleSlug; section: string }) {
  const { state, dispatch } = useWorkflows();
  const [title, setTitle] = useState('');
  const [course, setCourse] = useState('BI101');
  const [kind, setKind] = useState<Assessment['type']>('Assignment');
  const [question, setQuestion] = useState('');
  const [submissionNotice, setSubmissionNotice] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [dates, setDates] = useState<Record<string, string>>({});

  const authoring = role === 'lecturer' && ['Assignments', 'Quizzes & Exams'].includes(section);
  const isStudent = role === 'student';

  function create(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !question.trim()) return;

    dispatch({
      type: 'assessment/add',
      title: title.trim(),
      course,
      kind,
      question: question.trim(),
    });

    setTitle('');
    setQuestion('');
  }

  const filtered = state.assessments.filter((a) =>
    isStudent
      ? a.status === 'Published'
      : section === 'Exam Approval'
        ? a.type === 'Exam'
        : section === 'Assignments'
          ? a.type === 'Assignment'
          : section === 'Quizzes & Exams'
            ? ['Quiz', 'Exam'].includes(a.type)
            : section === 'Assessments'
              ? a.status === 'Published'
              : section === 'Results' ||
                  section === 'Results Approval' ||
                  section === 'Results Publication' ||
                  section === 'Submissions' ||
                  section === 'Marks'
                ? false
                : true,
  );

  const submissions = state.submissions.filter((s) =>
    section === 'Results'
      ? s.status === 'Published'
      : section === 'Results Approval'
        ? ['Marked', 'Reviewed'].includes(s.status)
        : section === 'Results Publication'
          ? ['Reviewed', 'Published'].includes(s.status)
          : ['Submissions', 'Marks'].includes(section)
            ? ['Submitted', 'Marked', 'Reviewed', 'Published'].includes(s.status)
            : false,
  );

  const workflowTitle = isStudent
    ? section === 'Results'
      ? 'Published results'
      : 'Your assessments'
    : section === 'Exam Approval'
      ? 'Review written exams'
      : section === 'Results Approval'
        ? 'Review marked results'
        : section === 'Results Publication'
          ? 'Publish reviewed results'
          : section === 'Submissions' || section === 'Marks'
            ? 'Student submissions'
            : 'Build and release assessments';

  return (
    <>
      <WorkflowIntro
        title={workflowTitle}
        detail="Lecturers prepare activities, students submit answers, and results move through academic review and publication."
        step="ASSESSMENT & RESULTS"
      />

      {authoring && (
        <form className="flow-form" onSubmit={create}>
          <h3>Create assessment</h3>
          <div className="flow-fields">
            <label className="flow-field">
              Title
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="e.g. Unit 3 reflection"
              />
            </label>

            <label className="flow-field">
              Course
              <select value={course} onChange={(e) => setCourse(e.target.value)}>
                {courses.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} · {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flow-field">
              Type
              <select value={kind} onChange={(e) => setKind(e.target.value as Assessment['type'])}>
                {(section === 'Assignments' ? ['Assignment'] : ['Quiz', 'Exam']).map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
          </div>

          <label className="flow-field">
            Question or instructions
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              required
              rows={3}
              placeholder="Enter the question students should answer"
            />
          </label>

          <FormButton>Create draft</FormButton>
        </form>
      )}

      {submissionNotice && (
        <p className="flow-hint" role="status">
          {submissionNotice}
        </p>
      )}

      {filtered.length > 0 && (
        <div className="flow-list">
          {filtered.map((a) => {
            const mine = state.submissions.find(
              (s) => s.assessmentId === a.id && s.student === 'Thoko Banda',
            );

            return (
              <article className="flow-item flow-item-stacked" key={a.id}>
                <div className="flow-item-top">
                  <div>
                    <span className="flow-reference">
                      {a.course} · {a.type}
                    </span>
                    <h3>{a.title}</h3>
                    <p>{a.question}</p>
                  </div>
                  <Status value={a.status} />
                </div>

                {isStudent ? (
                  <>
                    {mine ? (
                      <p className="flow-success">Submitted · {mine.status}</p>
                    ) : (
                      <form
                        className="flow-inline-form"
                        onSubmit={(e) => {
                          e.preventDefault();

                          if (a.closesAt && Date.now() > new Date(a.closesAt).getTime()) {
                            setSubmissionNotice('The submission window has closed.');
                            return;
                          }

                          if (answers[a.id]?.trim()) {
                            dispatch({
                              type: 'submission/add',
                              assessmentId: a.id,
                              answer: answers[a.id].trim(),
                            });
                            setSubmissionNotice('');
                          }
                        }}
                      >
                        <label className="flow-field">
                          Your answer
                          <textarea
                            rows={3}
                            value={answers[a.id] || ''}
                            onChange={(e) => setAnswers({ ...answers, [a.id]: e.target.value })}
                            required
                            placeholder="Write your answer here"
                          />
                        </label>
                        <FormButton>Submit answer</FormButton>
                      </form>
                    )}
                  </>
                ) : (
                  <div className="flow-actions">
                    {role === 'lecturer' && a.status === 'Draft' && (
                      <button
                        className="flow-button"
                        onClick={() =>
                          dispatch({
                            type: 'assessment/status',
                            id: a.id,
                            status: a.type === 'Exam' ? 'Awaiting approval' : 'Published',
                          })
                        }
                      >
                        {a.type === 'Exam' ? 'Send for approval' : 'Publish'}
                      </button>
                    )}

                    {role === 'head-of-programs' && a.status === 'Awaiting approval' && (
                      <button
                        className="flow-button"
                        onClick={() =>
                          dispatch({ type: 'assessment/status', id: a.id, status: 'Approved' })
                        }
                      >
                        Approve exam
                      </button>
                    )}

                    {role === 'lecturer' && a.status === 'Approved' && (
                      <>
                        <label className="flow-field">
                          Closing time
                          <input
                            type="datetime-local"
                            value={dates[a.id] || ''}
                            onChange={(e) => setDates({ ...dates, [a.id]: e.target.value })}
                          />
                        </label>

                        <button
                          className="flow-button"
                          disabled={!dates[a.id]}
                          onClick={() =>
                            dispatch({
                              type: 'assessment/status',
                              id: a.id,
                              status: 'Published',
                              closesAt: dates[a.id],
                            })
                          }
                        >
                          Schedule & publish
                        </button>
                      </>
                    )}

                    {a.closesAt && <small>Closes: {a.closesAt.replace('T', ' ')}</small>}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {submissions.length > 0 && (
        <div className="flow-list">
          <h2 className="flow-list-title">
            {section === 'Results' ? 'Your released marks' : 'Submissions and review'}
          </h2>

          {submissions.map((s) => {
            const a = state.assessments.find((item) => item.id === s.assessmentId);

            return (
              <article className="flow-item flow-item-stacked" key={s.id}>
                <div className="flow-item-top">
                  <div>
                    <span className="flow-reference">
                      {s.student} · {a?.course}
                    </span>
                    <h3>{a?.title || 'Assessment'}</h3>
                    <p>
                      <strong>Answer:</strong> {s.answer}
                    </p>

                    {s.mark != null && (
                      <p>
                        <strong>Mark:</strong> {s.mark}% · {s.feedback}
                      </p>
                    )}
                  </div>
                  <Status value={s.status} />
                </div>

                {role === 'lecturer' && s.status === 'Submitted' && (
                  <form
                    className="flow-inline-form flow-mark-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const mark = Number(marks[s.id]);

                      if (mark >= 0 && mark <= 100 && feedback[s.id]?.trim())
                        dispatch({
                          type: 'submission/mark',
                          id: s.id,
                          mark,
                          feedback: feedback[s.id].trim(),
                        });
                    }}
                  >
                    <label className="flow-field">
                      Mark %
                      <input
                        type="number"
                        min="0"
                        max="100"
                        required
                        value={marks[s.id] || ''}
                        onChange={(e) => setMarks({ ...marks, [s.id]: e.target.value })}
                      />
                    </label>

                    <label className="flow-field">
                      Feedback
                      <input
                        required
                        value={feedback[s.id] || ''}
                        onChange={(e) => setFeedback({ ...feedback, [s.id]: e.target.value })}
                        placeholder="Feedback for student"
                      />
                    </label>

                    <FormButton>Submit mark</FormButton>
                  </form>
                )}

                {role === 'head-of-programs' && s.status === 'Marked' && (
                  <button
                    className="flow-button"
                    onClick={() =>
                      dispatch({ type: 'submission/status', id: s.id, status: 'Reviewed' })
                    }
                  >
                    Approve result
                  </button>
                )}

                {role === 'secretariat' && s.status === 'Reviewed' && (
                  <button
                    className="flow-button"
                    onClick={() =>
                      dispatch({ type: 'submission/status', id: s.id, status: 'Published' })
                    }
                  >
                    Publish result
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      {!filtered.length && !submissions.length && (
        <Empty message="Nothing at this stage yet. Complete the earlier steps and return here." />
      )}
    </>
  );
}

function LearningWorkflow({ role, section }: { role: RoleSlug; section: string }) {
  const { state, dispatch } = useWorkflows();
  const [title, setTitle] = useState('');
  const [course, setCourse] = useState('BI101');
  const [kind, setKind] = useState('Lesson');
  const [url, setUrl] = useState('');

  const items = state.resources.filter((r) =>
    role === 'student' ? r.status === 'Published' : true,
  );

  return (
    <>
      <WorkflowIntro
        title={role === 'student' ? 'Course learning resources' : 'Prepare learning materials'}
        detail="Lecturers prepare and publish resources; students can open published links and mark lessons complete."
        step="COURSE DELIVERY"
      />

      {role === 'lecturer' && (
        <form
          className="flow-form"
          onSubmit={(e) => {
            e.preventDefault();

            if (!title.trim()) return;

            dispatch({ type: 'resource/add', title: title.trim(), course, kind, url: url.trim() });
            setTitle('');
            setUrl('');
          }}
        >
          <h3>Add a resource</h3>

          <div className="flow-fields">
            <label className="flow-field">
              Title
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Week 4 study guide"
              />
            </label>

            <label className="flow-field">
              Course
              <select value={course} onChange={(e) => setCourse(e.target.value)}>
                {courses.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} · {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flow-field">
              Type
              <select value={kind} onChange={(e) => setKind(e.target.value as Assessment['type'])}>
                {['Lesson', 'Document', 'Video', 'Audio', 'Link'].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
          </div>

          <label className="flow-field">
            Optional HTTPS resource link
            <input
              type="url"
              pattern="https://.*"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/resource"
            />
          </label>

          <FormButton>Save draft</FormButton>
        </form>
      )}

      <div className="flow-grid">
        {items.map((r) => (
          <article className="flow-card" key={r.id}>
            <div className="flow-card-icon">
              {r.type === 'Video' ? '▷' : r.type === 'Document' ? '▤' : '✦'}
            </div>
            <span className="flow-reference">
              {r.course} · {r.type}
            </span>
            <h3>{r.title}</h3>
            <Status value={r.status} />

            <div className="flow-actions">
              {role === 'lecturer' && r.status === 'Draft' && (
                <button
                  className="flow-button"
                  onClick={() =>
                    dispatch({ type: 'resource/status', id: r.id, status: 'Published' })
                  }
                >
                  Publish
                </button>
              )}

              {role === 'student' && (
                <>
                  {r.url && (
                    <a className="flow-outline" href={r.url} target="_blank" rel="noreferrer">
                      Open resource ↗
                    </a>
                  )}

                  <button
                    className="flow-button"
                    disabled={r.completed}
                    onClick={() => dispatch({ type: 'resource/complete', id: r.id })}
                  >
                    {r.completed ? 'Completed ✓' : 'Mark complete'}
                  </button>
                </>
              )}
            </div>
          </article>
        ))}
      </div>

      {role === 'student' && section === 'Learning Space' && (
        <p className="flow-hint">
          Progress in this demo updates only during this open page session.
        </p>
      )}
    </>
  );
}

/**
 * Finance payment and receipt views.
 *
 * Finance reads the actual fee accounts from the backend. Payment history,
 * receipts and outstanding balances are derived from those accounts.
 * Other roles retain their existing demo workflow.
 */
function FinanceWorkflow({ role, section }: { role: RoleSlug; section: string }) {
  const { state, dispatch } = useWorkflows();

  const [amount, setAmount] = useState('50000');
  const [method, setMethod] = useState('Airtel Money');

  const [accounts, setAccounts] = useState<FeeAccountRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    if (role !== 'finance') return;

    let active = true;

    async function loadFinanceData() {
      setLoading(true);
      setLoadError('');

      try {
        const result = await listFeeAccounts();

        if (active) {
          setAccounts(result);
        }
      } catch (error) {
        if (active) {
          setLoadError(
            error instanceof Error
              ? error.message
              : 'Unable to load finance records. Please try again.',
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadFinanceData();

    return () => {
      active = false;
    };
  }, [role, section]);

  // The student-facing sample payment workflow remains demo-only.
  if (role !== 'finance') {
    const confirmed = state.payments
      .filter((p) => p.status === 'Confirmed')
      .reduce((sum, p) => sum + p.amount, 0);

    const balance = Math.max(0, 125000 - confirmed);

    return (
      <>
        <WorkflowIntro
          title={role === 'student' ? 'My fee account' : 'Fee collection'}
          detail="Students can stage a payment. Secretariat or Finance can confirm it and the displayed balance and receipts update together."
          step="FINANCE WORKFLOW"
        />

        <div className="flow-stats">
          <div>
            <span>Expected balance</span>
            <strong>{money(125000)}</strong>
          </div>
          <div>
            <span>Confirmed payments</span>
            <strong>{money(confirmed)}</strong>
          </div>
          <div>
            <span>Outstanding</span>
            <strong>{money(balance)}</strong>
          </div>
        </div>

        {role === 'student' && (
          <form
            className="flow-form"
            onSubmit={(e) => {
              e.preventDefault();
              const value = Number(amount);

              if (value > 0) dispatch({ type: 'payment/add', amount: value, method });
            }}
          >
            <h3>Stage a sample payment</h3>

            <div className="flow-fields">
              <label className="flow-field">
                Amount (MWK)
                <input
                  type="number"
                  min="1"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </label>

              <label className="flow-field">
                Payment method
                <select value={method} onChange={(e) => setMethod(e.target.value)}>
                  {['Airtel Money', 'TNM Mpamba', 'Bank transfer'].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
            </div>

            <FormButton>Submit sample payment</FormButton>
            <p className="flow-hint">
              No money is sent. Finance must confirm this item in the demo.
            </p>
          </form>
        )}

        <div className="flow-list">
          <h2 className="flow-list-title">
            {section === 'Receipts'
              ? 'Confirmed receipts'
              : section === 'Fees Collection'
                ? 'Fees collection register'
                : 'Payment activity'}
          </h2>

          {state.payments.filter((p) =>
            section === 'Receipts' ? p.status === 'Confirmed' : true,
          ).length ? (
            state.payments
              .filter((p) => (section === 'Receipts' ? p.status === 'Confirmed' : true))
              .map((p) => (
                <article className="flow-item" key={p.id}>
                  <div className="flow-item-main">
                    <span className="flow-reference">
                      {p.id} · {p.method}
                    </span>
                    <h3>{p.student}</h3>
                    <p>{money(p.amount)}</p>
                  </div>

                  <Status value={p.status} />
                </article>
              ))
          ) : (
            <Empty message="No payments at this stage. Stage one from the student Fees page." />
          )}
        </div>
      </>
    );
  }

  const payments: {
    payment: FeePaymentRecord;
    account: FeeAccountRecord;
  }[] = accounts.flatMap((account) =>
    (account.payments || []).map((payment) => ({
      payment,
      account,
    })),
  );

  const confirmedPayments = payments.filter(
    ({ payment }) => payment.status === 'CONFIRMED',
  );

  const totalCollected = confirmedPayments.reduce(
    (sum, { payment }) => sum + Number(payment.amount || 0),
    0,
  );

  const totalDue = accounts.reduce(
    (sum, account) => sum + Number(account.amountDue || 0),
    0,
  );

  const totalOutstanding = accounts.reduce(
    (sum, account) => sum + Number(account.balance || 0),
    0,
  );

  const totalAccounts = accounts.length;

  const studentName = (account: FeeAccountRecord) => {
    const user = account.student?.user;

    if (!user) return account.student?.studentNumber || 'Student';

    return [user.firstName, user.middleName, user.surname]
      .filter(Boolean)
      .join(' ') || account.student?.studentNumber || 'Student';
  };

  const paymentMethodLabel = (value: string) =>
    ({
      CASH: 'Cash',
      BANK_TRANSFER: 'Bank transfer',
      AIRTEL_MONEY: 'Airtel Money',
      TNM_MPAMBA: 'TNM Mpamba',
      OTHER: 'Other',
    })[value] || value;

  const paymentStatusLabel = (value: string) =>
    ({
      PENDING: 'Pending',
      CONFIRMED: 'Confirmed',
      REVERSED: 'Reversed',
    })[value] || value;

  const formatDate = (value: string | Date | null | undefined) => {
    if (!value) return '—';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return '—';

    return date.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const isReceipts =
    section === 'Receipts' || section === 'Receipts & Balances';

  const isBalances = section === 'Balances' || section === 'Receipts & Balances';

  const isPayments = section === 'Payments' || section === 'Finance';

  const pageTitle = isPayments
    ? 'Payment records'
    : section === 'Receipts'
      ? 'Issued receipts'
      : section === 'Balances'
        ? 'Student fee balances'
        : 'Receipts and outstanding balances';

  const pageDetail = isPayments
    ? 'Review payments recorded against student fee accounts, including payment methods, references and confirmation statuses.'
    : section === 'Receipts'
      ? 'View confirmed payments and their issued HOSOM receipts.'
      : section === 'Balances'
        ? 'Review fee amounts due, payments received and outstanding balances for student accounts.'
        : 'Review issued receipts and outstanding student fee balances.';

  const visiblePayments = isReceipts
    ? confirmedPayments.filter(({ payment }) => Boolean(payment.receipt))
    : payments;

  return (
    <>
      <WorkflowIntro
        title={pageTitle}
        detail={pageDetail}
        step="FINANCE MANAGEMENT"
      />

      {loadError && (
        <div className="flow-hint" role="alert">
          {loadError}
        </div>
      )}

      {loading ? (
        <Empty message="Loading finance records from the server..." />
      ) : loadError ? (
        <Empty message="Finance records could not be loaded. Check the connection and refresh this page." />
      ) : (
        <>
          <div className="flow-stats">
            <div>
              <span>Fee accounts</span>
              <strong>{totalAccounts.toLocaleString('en-GB')}</strong>
            </div>

            <div>
              <span>Confirmed payments</span>
              <strong>{money(totalCollected)}</strong>
            </div>

            <div>
              <span>Outstanding balance</span>
              <strong>{money(totalOutstanding)}</strong>
            </div>
          </div>

          {isPayments && (
            <div className="flow-list">
              <h2 className="flow-list-title">Payment activity</h2>

              {visiblePayments.length ? (
                visiblePayments
                  .slice()
                  .sort(
                    (a, b) =>
                      new Date(b.payment.paidAt).getTime() -
                      new Date(a.payment.paidAt).getTime(),
                  )
                  .map(({ payment, account }) => (
                    <article className="flow-item flow-item-stacked" key={payment.id}>
                      <div className="flow-item-top">
                        <div className="flow-item-main">
                          <span className="flow-reference">
                            {paymentMethodLabel(payment.method)}
                            {payment.reference ? ` · ${payment.reference}` : ''}
                          </span>

                          <h3>{studentName(account)}</h3>

                          <p>
                            Student number: {account.student?.studentNumber || '—'}
                          </p>

                          <p>
                            Fee structure: {account.feeStructure?.name || '—'}
                          </p>

                          <p>Payment date: {formatDate(payment.paidAt)}</p>

                          <p>Amount: {money(payment.amount)}</p>

                          {payment.receipt && (
                            <p>
                              Receipt number: {payment.receipt.receiptNumber}
                            </p>
                          )}
                        </div>

                        <Status value={paymentStatusLabel(payment.status)} />
                      </div>
                    </article>
                  ))
              ) : (
                <Empty message="No payment records have been recorded yet. Payments recorded through Fee Accounts will appear here." />
              )}
            </div>
          )}

          {isReceipts && (
            <div className="flow-list">
              <h2 className="flow-list-title">Issued receipts</h2>

              {visiblePayments.length ? (
                visiblePayments
                  .slice()
                  .sort(
                    (a, b) =>
                      new Date(b.payment.receipt?.issuedAt || b.payment.paidAt).getTime() -
                      new Date(a.payment.receipt?.issuedAt || a.payment.paidAt).getTime(),
                  )
                  .map(({ payment, account }) => (
                    <article className="flow-item flow-item-stacked" key={payment.id}>
                      <div className="flow-item-top">
                        <div className="flow-item-main">
                          <span className="flow-reference">
                            {payment.receipt?.receiptNumber || 'Receipt'}
                          </span>

                          <h3>{studentName(account)}</h3>

                          <p>
                            Student number: {account.student?.studentNumber || '—'}
                          </p>

                          <p>
                            Fee structure: {account.feeStructure?.name || '—'}
                          </p>

                          <p>Payment method: {paymentMethodLabel(payment.method)}</p>

                          <p>Payment reference: {payment.reference || '—'}</p>

                          <p>Amount paid: {money(payment.amount)}</p>

                          <p>Payment date: {formatDate(payment.paidAt)}</p>

                          <p>
                            Receipt issued: {formatDate(payment.receipt?.issuedAt)}
                          </p>
                        </div>

                        <Status value="Confirmed" />
                      </div>
                    </article>
                  ))
              ) : (
                <Empty message="No issued receipts are available yet. A receipt will appear here after a payment has been confirmed and its receipt issued." />
              )}
            </div>
          )}

          {isBalances && (
            <div className="flow-list">
              <h2 className="flow-list-title">Student fee balances</h2>

              {accounts.length ? (
                accounts
                  .slice()
                  .sort(
                    (a, b) =>
                      Number(b.balance || 0) - Number(a.balance || 0),
                  )
                  .map((account) => (
                    <article className="flow-item flow-item-stacked" key={account.id}>
                      <div className="flow-item-top">
                        <div className="flow-item-main">
                          <span className="flow-reference">
                            {account.student?.studentNumber || 'Student account'}
                          </span>

                          <h3>{studentName(account)}</h3>

                          <p>
                            Fee structure: {account.feeStructure?.name || '—'}
                          </p>

                          <p>
Programme: {account.student?.program || '—'}                          </p>
                        </div>

                        <Status
                          value={
                            account.status === 'PAID'
                              ? 'Paid'
                              : account.status === 'OVERDUE'
                                ? 'Overdue'
                                : account.status === 'CLOSED'
                                  ? 'Closed'
                                  : 'Open'
                          }
                        />
                      </div>

                      <div className="flow-stats">
                        <div>
                          <span>Amount due</span>
                          <strong>{money(account.amountDue)}</strong>
                        </div>

                        <div>
                          <span>Amount paid</span>
                          <strong>{money(account.amountPaid)}</strong>
                        </div>

                        <div>
                          <span>Outstanding</span>
                          <strong>{money(account.balance)}</strong>
                        </div>
                      </div>
                    </article>
                  ))
              ) : (
                <Empty message="No student fee accounts have been generated yet. Generate fee accounts from the Fee Accounts workspace first." />
              )}
            </div>
          )}

          {section === 'Receipts & Balances' && (
            <p className="flow-hint">
              Receipts show confirmed payments with issued receipt numbers. Balances show the
              current amount due, amount paid and outstanding amount for each student fee account.
            </p>
          )}

          {isPayments && (
            <p className="flow-hint">
              Total expected fees across all loaded accounts: {money(totalDue)}.
            </p>
          )}
        </>
      )}
    </>
  );
}

function RequisitionWorkflow({ role }: { role: RoleSlug }) {
  const { state, dispatch } = useWorkflows();
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');

  const canCreate = ['administration', 'secretariat'].includes(role);

  function next(row: Requisition): { label: string; status: Requisition['status'] } | null {
    if (canCreate && ['Draft', 'Returned'].includes(row.status))
      return { label: 'Submit for review', status: 'Submitted' };

    if (role === 'head-of-hosom' && row.status === 'Submitted')
      return { label: 'Forward to Director', status: 'Forwarded' };

    if (role === 'director' && row.status === 'Forwarded')
      return { label: 'Approve', status: 'Approved' };

    if (role === 'finance' && row.status === 'Approved')
      return { label: 'Initiate sample payment', status: 'Payment initiated' };

    return null;
  }

  return (
    <>
      <WorkflowIntro
        title="Requisition review"
        detail="Requests pass from Administration or Secretariat to Head of HOSOM, Director and Finance."
        step="INSTITUTIONAL APPROVALS"
      />

      {canCreate && (
        <form
          className="flow-form"
          onSubmit={(e) => {
            e.preventDefault();

            if (title.trim() && Number(amount) > 0) {
              dispatch({
                type: 'requisition/add',
                title: title.trim(),
                amount: Number(amount),
                requester: roles[role].label,
              });

              setTitle('');
              setAmount('');
            }
          }}
        >
          <h3>New requisition</h3>

          <div className="flow-fields">
            <label className="flow-field">
              Purpose
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Resource or service needed"
              />
            </label>

            <label className="flow-field">
              Total (MWK)
              <input
                type="number"
                required
                min="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
          </div>

          <FormButton>Submit requisition</FormButton>
        </form>
      )}

      <div className="flow-list">
        {state.requisitions.map((row) => {
          const action = next(row);

          return (
            <article className="flow-item" key={row.id}>
              <div className="flow-item-main">
                <span className="flow-reference">
                  {row.id} · {row.requester}
                </span>
                <h3>{row.title}</h3>
                <p>{money(row.amount)}</p>
              </div>

              <Status value={row.status} />

              {action && (
                <button
                  className="flow-button"
                  onClick={() =>
                    dispatch({ type: 'requisition/status', id: row.id, status: action.status })
                  }
                >
                  {action.label}
                </button>
              )}

              {['head-of-hosom', 'director'].includes(role) &&
                ['Submitted', 'Forwarded'].includes(row.status) && (
                  <button
                    className="flow-outline"
                    onClick={() =>
                      dispatch({ type: 'requisition/status', id: row.id, status: 'Returned' })
                    }
                  >
                    Return
                  </button>
                )}
            </article>
          );
        })}
      </div>
    </>
  );
}

function NoticeWorkflow({ role }: { role: RoleSlug }) {
  const { state, dispatch } = useWorkflows();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState('All');
  const [activeId, setActiveId] = useState<string | null>(null);

  const canWrite = role !== 'student';

  const notices = state.notices.filter((n) =>
    role === 'student' ? ['All', 'Students'].includes(n.audience) : true,
  );

  const active: Notice | undefined = notices.find((n) => n.id === activeId);

  return (
    <>
      <WorkflowIntro
        title="Announcements"
        detail="Staff can publish a notice to the selected audience. Students see notices addressed to all users or students."
        step="COMMUNICATION"
      />

      {canWrite && (
        <form
          className="flow-form"
          onSubmit={(e) => {
            e.preventDefault();

            if (title.trim() && body.trim()) {
              dispatch({
                type: 'notice/add',
                title: title.trim(),
                body: body.trim(),
                audience,
                author: roles[role].label,
              });

              setTitle('');
              setBody('');
            }
          }}
        >
          <h3>Write an announcement</h3>

          <div className="flow-fields">
            <label className="flow-field">
              Title
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Announcement title"
              />
            </label>

            <label className="flow-field">
              Audience
              <select value={audience} onChange={(e) => setAudience(e.target.value)}>
                {['All', 'Students', 'Staff', 'Lecturers'].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
          </div>

          <label className="flow-field">
            Message
            <textarea
              rows={4}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write the message"
            />
          </label>

          <FormButton>Publish notice</FormButton>
        </form>
      )}

      <div className="flow-list">
        {notices.map((n) => (
          <article className="flow-item flow-item-stacked flow-notice" key={n.id}>
            <div className="flow-item-top">
              <div>
                <span className="flow-reference">
                  {n.author} · {n.audience}
                </span>
                <h3>{n.title}</h3>
                <p className="flow-notice-preview">{n.body}</p>
              </div>
              <Status value="Published" />
            </div>

            <div className="flow-actions">
              <button
                type="button"
                className="flow-outline"
                onClick={() => setActiveId(n.id)}
                aria-label={`View announcement: ${n.title}`}
              >
                View announcement →
              </button>
            </div>
          </article>
        ))}
      </div>

      {active && (
        <StudentModal
          label={active.title}
          onClose={() => setActiveId(null)}
          className="flow-notice-dialog"
        >
          <button
            type="button"
            className="student-feature-close"
            aria-label="Close announcement"
            onClick={() => setActiveId(null)}
          >
            ×
          </button>

          <p className="eyebrow">ANNOUNCEMENT · {active.id}</p>
          <h2>{active.title}</h2>

          <div className="flow-notice-meta">
            <span>
              From <strong>{active.author}</strong>
            </span>
            <span>
              To <strong>{active.audience === 'All' ? 'All users' : active.audience}</strong>
            </span>
          </div>

          <div className="flow-notice-body">{active.body}</div>
        </StudentModal>
      )}
    </>
  );
}
