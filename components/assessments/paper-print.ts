import type { AssessmentDetail, StaffQuestion } from '@/lib/assessments-api';
import { defaultAnswerLines } from './question-editor';

const LETTERS = 'ABCDEFGH';

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
const multiline = (value: string) => escape(value).replace(/\n/g, '<br />');
const marks = (value: number) => `${Number.isInteger(value) ? value : value.toFixed(1)} mark${value === 1 ? '' : 's'}`;

function duration(minutes: number | null) {
  if (!minutes) return 'No time limit';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? `${h} hour${h === 1 ? '' : 's'}` : '', m ? `${m} minutes` : ''].filter(Boolean).join(' ');
}

/** Ruled lines for a written answer: the lecturer's count, or about two lines per mark. */
const answerLines = (question: StaffQuestion) =>
  question.answerLines && question.answerLines >= 2 && question.answerLines <= 40 ? question.answerLines : defaultAnswerLines(question.marks);

function questionHtml(question: StaffQuestion, number: number, scheme: boolean) {
  const head = `<div class="q-head"><span class="q-num">${number}.</span><div class="q-text">${multiline(question.text)}</div><span class="q-marks">[${marks(question.marks)}]</span></div>`;
  if (question.type === 'MCQ') {
    const choices = question.choices
      .map(
        (choice, index) =>
          `<li class="${scheme && choice.isCorrect ? 'right' : ''}"><span class="letter">${LETTERS[index]}.</span>${escape(choice.text)}${scheme && choice.isCorrect ? ' <b>✓</b>' : ''}</li>`,
      )
      .join('');
    const explain = scheme && question.explanation ? `<p class="guide"><b>Note:</b> ${multiline(question.explanation)}</p>` : '';
    return `<li class="q">${head}<ol class="choices">${choices}</ol>${explain}</li>`;
  }
  const body = scheme
    ? `<div class="guide"><b>Marking guide:</b><br />${question.answerGuide ? multiline(question.answerGuide) : '<i>No guide written.</i>'}</div>`
    : `<div class="lines">${'<span></span>'.repeat(answerLines(question))}</div>`;
  return `<li class="q">${head}${body}</li>`;
}

/**
 * Opens a print-ready copy of a paper so it can be printed or saved as PDF ("Save as PDF" in the print dialog).
 * `scheme` adds the correct answers and marking guides (for markers, not students).
 */
export function printPaper(paper: AssessmentDetail, { scheme = false }: { scheme?: boolean } = {}) {
  const win = window.open('', '_blank', 'width=900,height=1100');
  if (!win) {
    window.alert('Allow pop-ups for this site to print or save the paper as PDF.');
    return;
  }
  const sections: { section: AssessmentDetail['sections'][number] | null; questions: StaffQuestion[] }[] = paper.sections.length
    ? paper.sections.map((section) => ({ section, questions: paper.questions.filter((question) => question.sectionId === section.id) }))
    : [{ section: null, questions: paper.questions }];
  const loose = paper.sections.length ? paper.questions.filter((question) => !question.sectionId) : [];
  if (loose.length) sections.push({ section: null, questions: loose });

  let number = 0;
  const body = sections
    .map(({ section, questions }, index) => {
      const sectionMarks = questions.reduce((sum, question) => sum + question.marks, 0);
      const heading = section
        ? `<div class="section"><h2>Section ${LETTERS[index] ?? index + 1}: ${escape(section.title.replace(/^section\s+[a-z0-9]+\s*[:.\-–]\s*/i, ''))}<span>${marks(sectionMarks)}</span></h2>${
            section.instructions ? `<p class="section-note">${multiline(section.instructions)}</p>` : ''
          }</div>`
        : '';
      const items = questions.map((question) => questionHtml(question, ++number, scheme)).join('');
      return `${heading}<ol class="questions">${items}</ol>`;
    })
    .join('');

  const kind = paper.kind === 'EXAM' ? 'Examination' : 'Quiz';
  const mcqCount = paper.questions.filter((question) => question.type === 'MCQ').length;
  const writtenCount = paper.questions.length - mcqCount;
  const html = `<!doctype html><html><head><meta charset="utf-8" /><title>${escape(paper.course.code)} ${escape(paper.title)}${scheme ? ' — marking scheme' : ''}</title>
<style>
  @page { size: A4; margin: 18mm 16mm 20mm; }
  * { box-sizing: border-box; }
  body { font-family: "Times New Roman", Georgia, serif; color: #111; font-size: 12pt; line-height: 1.45; margin: 0; }
  .sheet { max-width: 780px; margin: 0 auto; padding: 24px; }
  header { text-align: center; border-bottom: 2px solid #111; padding-bottom: 10px; margin-bottom: 14px; }
  header .school { font-size: 15pt; font-weight: bold; letter-spacing: 1px; text-transform: uppercase; }
  header .sub { font-size: 10.5pt; }
  header h1 { font-size: 15pt; margin: 10px 0 2px; }
  header .course { font-weight: bold; }
  .scheme-tag { display: inline-block; margin-top: 6px; padding: 2px 10px; border: 1.5px solid #b91c1c; color: #b91c1c; font-weight: bold; font-family: Arial, sans-serif; font-size: 9.5pt; letter-spacing: 1px; }
  table.facts { width: 100%; border-collapse: collapse; margin: 8px 0 12px; font-size: 11pt; }
  table.facts td { padding: 3px 6px; border: 1px solid #999; }
  .candidate { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 24px; margin: 10px 0 14px; font-size: 11pt; }
  .candidate div { border-bottom: 1px solid #111; padding-top: 14px; }
  .instructions { border: 1px solid #111; padding: 8px 12px; margin-bottom: 16px; font-size: 11pt; }
  .instructions b { display: block; margin-bottom: 4px; text-transform: uppercase; font-size: 10pt; letter-spacing: 0.5px; }
  .section h2 { display: flex; justify-content: space-between; margin: 18px 0 4px; padding: 4px 0; border-bottom: 1px solid #111; font-size: 12.5pt; text-transform: uppercase; }
  .section h2 span { font-size: 10.5pt; text-transform: none; font-weight: normal; }
  .section-note { margin: 0 0 8px; font-style: italic; font-size: 11pt; }
  ol.questions { list-style: none; padding: 0; margin: 0; }
  li.q { margin: 0 0 14px; break-inside: avoid; page-break-inside: avoid; }
  .q-head { display: grid; grid-template-columns: 28px 1fr auto; gap: 6px; }
  .q-num { font-weight: bold; }
  .q-marks { white-space: nowrap; font-size: 10.5pt; }
  ol.choices { list-style: none; margin: 6px 0 0 34px; padding: 0; display: grid; gap: 3px; }
  ol.choices li { display: flex; gap: 8px; align-items: baseline; }
  ol.choices .letter { flex: none; min-width: 1.4em; font-weight: bold; }
  ol.choices li.right { font-weight: bold; }
  .lines { margin: 6px 0 0 34px; }
  .lines span { display: block; height: 26px; border-bottom: 1px dotted #555; }
  .guide { margin: 6px 0 0 34px; padding: 6px 10px; border-left: 3px solid #b91c1c; background: #fef2f2; font-size: 11pt; }
  footer { margin-top: 24px; text-align: center; font-size: 10pt; border-top: 1px solid #999; padding-top: 6px; }
  .toolbar { position: sticky; top: 0; display: flex; gap: 8px; justify-content: center; padding: 10px; background: #f1f5f9; border-bottom: 1px solid #cbd5e1; font-family: Arial, sans-serif; }
  .toolbar button { padding: 8px 16px; border: 0; border-radius: 8px; background: #1d4ed8; color: #fff; font-weight: bold; cursor: pointer; }
  .toolbar span { align-self: center; color: #334155; font-size: 13px; }
  @media print { .toolbar { display: none; } .sheet { padding: 0; } }
</style></head><body>
<div class="toolbar"><button onclick="window.print()">Print / Save as PDF</button><span>Choose “Save as PDF” as the printer to download a PDF.</span></div>
<div class="sheet">
<header>
  <div class="school">Hope School of Ministry (HOSOM)</div>
  <div class="sub">${escape(paper.course.code)} · ${escape(paper.course.title)}</div>
  <h1>${escape(paper.title)}</h1>
  <div class="course">${kind}</div>
  ${scheme ? '<div class="scheme-tag">MARKING SCHEME — CONFIDENTIAL</div>' : ''}
</header>
<table class="facts"><tr>
  <td><b>Time allowed:</b> ${duration(paper.durationMinutes)}</td>
  <td><b>Total:</b> ${marks(paper.totalMarks)}</td>
  <td><b>Questions:</b> ${paper.questions.length}${mcqCount && writtenCount ? ` (${mcqCount} multiple choice, ${writtenCount} structured)` : ''}</td>
  ${paper.passMark !== null ? `<td><b>Pass mark:</b> ${paper.passMark}%</td>` : ''}
</tr></table>
${scheme ? '' : '<div class="candidate"><div>Name:</div><div>Student number:</div><div>Programme / intake:</div><div>Date:</div></div>'}
<div class="instructions"><b>Instructions</b>${paper.instructions ? multiline(paper.instructions) : 'Answer all questions.'}${
    mcqCount && !scheme ? '<br />For multiple-choice questions, circle the letter of the one best answer.' : ''
  }${writtenCount && !scheme ? '<br />Write structured answers in the space provided.' : ''}</div>
${body}
<footer>— End of ${kind.toLowerCase()} —</footer>
</div>
</body></html>`;
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  win.setTimeout(() => win.print(), 400);
}
