'use client';

import type { BankItem, BankItemInput, QuestionType } from '@/lib/assessments-api';

export const LETTERS = 'ABCDEFGH';

export type ChoiceDraft = { key: string; text: string; isCorrect: boolean };
export type QuestionDraft = {
  key: string;
  type: QuestionType;
  /** Key of the section the question sits in (papers with sections). */
  sectionKey: string | null;
  text: string;
  marks: string;
  explanation: string;
  answerGuide: string;
  choices: ChoiceDraft[];
  /** Set when the question came from (or was saved to) the question bank. */
  bankId?: string;
};

export const newKey = () => Math.random().toString(36).slice(2, 10);
export const blankChoice = (isCorrect = false): ChoiceDraft => ({ key: newKey(), text: '', isCorrect });
export const blankQuestion = (type: QuestionType = 'MCQ', sectionKey: string | null = null): QuestionDraft => ({
  key: newKey(),
  type,
  sectionKey,
  text: '',
  marks: type === 'STRUCTURED' ? '5' : '1',
  explanation: '',
  answerGuide: '',
  choices: type === 'MCQ' ? [blankChoice(), blankChoice(), blankChoice(), blankChoice()] : [],
});

/** Problems with one question, as short sentences ("Question 3 has no text."). */
export function questionProblems(question: QuestionDraft, label: string) {
  const problems: string[] = [];
  if (!question.text.trim()) problems.push(`${label} has no text.`);
  if (!(Number(question.marks) >= 0.5)) problems.push(`${label} needs marks (0.5 or more).`);
  if (question.type === 'MCQ') {
    if (question.choices.filter((choice) => choice.text.trim()).length < 2) problems.push(`${label} needs at least two answer choices.`);
    if (question.choices.some((choice) => !choice.text.trim())) problems.push(`${label} has an empty choice. Fill it in or remove it.`);
    if (question.choices.filter((choice) => choice.isCorrect).length !== 1) problems.push(`${label}: choose the correct answer.`);
  }
  return problems;
}

export function bankInputOf(question: QuestionDraft, courseId: string, extra: { topic?: string | null; difficulty?: BankItemInput['difficulty'] } = {}): BankItemInput {
  const mcq = question.type === 'MCQ';
  return {
    courseId,
    type: question.type,
    text: question.text.trim(),
    marks: Math.round(Number(question.marks) * 2) / 2,
    explanation: question.explanation.trim() || null,
    answerGuide: mcq ? null : question.answerGuide.trim() || null,
    choices: mcq ? question.choices.map((choice) => ({ text: choice.text.trim(), isCorrect: choice.isCorrect })) : [],
    topic: extra.topic ?? null,
    difficulty: extra.difficulty ?? null,
  };
}

export function draftOfBankItem(item: BankItem, sectionKey: string | null): QuestionDraft {
  return {
    key: newKey(),
    type: item.type,
    sectionKey,
    text: item.text,
    marks: String(item.marks),
    explanation: item.explanation ?? '',
    answerGuide: item.answerGuide ?? '',
    choices: (item.choices ?? []).map((choice) => ({ key: newKey(), text: choice.text, isCorrect: choice.isCorrect })),
    bankId: item.id,
  };
}

/** Editor for one question: multiple choice (tick the right answer) or structured (written, with a marking guide). */
export function QuestionEditor({
  question,
  number,
  invalid,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
  onSaveToBank,
  canMoveUp = false,
  canMoveDown = false,
}: {
  question: QuestionDraft;
  number: number;
  invalid?: boolean;
  onChange: (change: (question: QuestionDraft) => QuestionDraft) => void;
  onMove?: (by: number) => void;
  onDuplicate?: () => void;
  onRemove?: () => void;
  onSaveToBank?: () => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
}) {
  const mcq = question.type === 'MCQ';
  const missingAnswer = mcq && question.choices.filter((choice) => choice.isCorrect).length !== 1;

  function switchType(type: QuestionType) {
    if (type === question.type) return;
    onChange((q) => ({
      ...q,
      type,
      marks: type === 'STRUCTURED' && Number(q.marks) <= 1 ? '5' : q.marks,
      choices: type === 'MCQ' ? (q.choices.length >= 2 ? q.choices : [blankChoice(), blankChoice(), blankChoice(), blankChoice()]) : q.choices,
    }));
  }

  return (
    <li className={`aq-q-editor${invalid ? ' invalid' : ''}${mcq ? '' : ' structured'}`}>
      <div className="aq-q-top">
        <strong>Question {number}</strong>
        <div className="aq-q-type" role="radiogroup" aria-label={`Question ${number} type`}>
          {(['MCQ', 'STRUCTURED'] as const).map((type) => (
            <button key={type} type="button" role="radio" aria-checked={question.type === type} className={question.type === type ? 'active' : ''} onClick={() => switchType(type)}>
              {type === 'MCQ' ? 'Multiple choice' : 'Structured'}
            </button>
          ))}
        </div>
        <label className="aq-marks">
          <input
            type="number"
            min={0.5}
            step={0.5}
            value={question.marks}
            aria-label={`Marks for question ${number}`}
            onChange={(event) => onChange((q) => ({ ...q, marks: event.target.value }))}
          />
          marks
        </label>
        <div className="aq-q-tools">
          {onSaveToBank && (
            <button type="button" title={question.bankId ? 'In the question bank' : 'Save to question bank'} aria-label="Save question to the bank" className={question.bankId ? 'saved' : ''} onClick={onSaveToBank} disabled={Boolean(question.bankId)}>
              {question.bankId ? '★' : '☆'}
            </button>
          )}
          {onMove && (
            <>
              <button type="button" title="Move up" aria-label="Move question up" disabled={!canMoveUp} onClick={() => onMove(-1)}>
                ↑
              </button>
              <button type="button" title="Move down" aria-label="Move question down" disabled={!canMoveDown} onClick={() => onMove(1)}>
                ↓
              </button>
            </>
          )}
          {onDuplicate && (
            <button type="button" title="Duplicate" aria-label="Duplicate question" onClick={onDuplicate}>
              ⧉
            </button>
          )}
          {onRemove && (
            <button type="button" title="Remove" aria-label="Remove question" className="danger" onClick={onRemove}>
              ✕
            </button>
          )}
        </div>
      </div>
      <textarea
        rows={mcq ? 2 : 3}
        placeholder={mcq ? 'Type the question' : 'Type the question, e.g. "Explain the doctrine of grace, with two scripture references."'}
        aria-label={`Question ${number} text`}
        value={question.text}
        onChange={(event) => onChange((q) => ({ ...q, text: event.target.value }))}
      />
      {mcq ? (
        <>
          {missingAnswer ? (
            <p className="aq-hint aq-hint-warn">Click the circle next to the correct answer. Students are marked against the one you tick.</p>
          ) : (
            <p className="aq-hint">Students are marked automatically against the ticked answer.</p>
          )}
          <ul className="aq-choice-editor">
            {question.choices.map((choice, choiceIndex) => (
              <li key={choice.key} className={choice.isCorrect ? 'correct' : ''}>
                <label className="aq-correct" title="Correct answer">
                  <input
                    type="radio"
                    name={`correct-${question.key}`}
                    checked={choice.isCorrect}
                    aria-label={`Choice ${LETTERS[choiceIndex]} is correct`}
                    onChange={() => onChange((q) => ({ ...q, choices: q.choices.map((c) => ({ ...c, isCorrect: c.key === choice.key })) }))}
                  />
                  <b>{LETTERS[choiceIndex]}</b>
                </label>
                <input
                  value={choice.text}
                  maxLength={1000}
                  placeholder={`Choice ${LETTERS[choiceIndex]}`}
                  aria-label={`Choice ${LETTERS[choiceIndex]} text`}
                  onChange={(event) => onChange((q) => ({ ...q, choices: q.choices.map((c) => (c.key === choice.key ? { ...c, text: event.target.value } : c)) }))}
                />
                {choice.isCorrect && <em>Correct</em>}
                <button
                  type="button"
                  aria-label={`Remove choice ${LETTERS[choiceIndex]}`}
                  disabled={question.choices.length <= 2}
                  onClick={() => onChange((q) => ({ ...q, choices: q.choices.filter((c) => c.key !== choice.key) }))}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          <div className="aq-q-foot">
            {question.choices.length < 8 && (
              <button type="button" className="lp-link" onClick={() => onChange((q) => ({ ...q, choices: [...q.choices, blankChoice()] }))}>
                + Add choice
              </button>
            )}
            <button type="button" className="lp-link" onClick={() => onChange((q) => ({ ...q, choices: [{ ...blankChoice(), text: 'True' }, { ...blankChoice(), text: 'False' }] }))}>
              Make it True / False
            </button>
          </div>
          <label className="aq-explain-field">
            Explanation shown after marking (optional)
            <input
              value={question.explanation}
              maxLength={3000}
              placeholder="Why the answer is right, or where to read more"
              onChange={(event) => onChange((q) => ({ ...q, explanation: event.target.value }))}
            />
          </label>
        </>
      ) : (
        <>
          <p className="aq-hint">Students write their answer. You mark it after they hand in, and they see your comments with the score.</p>
          <label className="aq-explain-field">
            Model answer / marking guide (staff only)
            <textarea
              rows={3}
              value={question.answerGuide}
              maxLength={10000}
              placeholder="Points to look for and how marks are shared, e.g. 2 marks: definition; 4 marks: two scriptures explained; 2 marks: application."
              onChange={(event) => onChange((q) => ({ ...q, answerGuide: event.target.value }))}
            />
          </label>
        </>
      )}
    </li>
  );
}
