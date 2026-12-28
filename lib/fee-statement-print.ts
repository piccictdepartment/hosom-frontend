import type { FeeAccountRecord } from './api';

export type StatementPeriodType = 'WEEKLY' | 'MONTHLY' | 'YEARLY' | 'CUSTOM' | 'ALL';

export interface PrintableStatementInput {
  title: string;
  periodLabel: string;
  periodFrom?: string;
  periodTo?: string;
  accounts: FeeAccountRecord[];
  preparedBy?: string;
}

interface StatementLedgerEntry {
  sortTime: number;
  dateIso: string;
  reference: string;
  studentLabel: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
}

function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? '—')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatMwk(value: number | string | undefined): string {
  return `MWK ${Number(value || 0).toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value?: string | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function studentFullName(student: FeeAccountRecord['student']): string {
  return [student.user.firstName, student.user.middleName, student.user.surname]
    .filter(Boolean)
    .join(' ');
}

export interface ComputedStatementData {
  openingBalance: number;
  periodDebits: number;
  periodCredits: number;
  closingBalance: number;
  totalDue: number;
  totalPaidAllTime: number;
  ledger: StatementLedgerEntry[];
}

export function computeFeeStatementData(
  accounts: FeeAccountRecord[],
  periodFrom?: string,
  periodTo?: string,
): ComputedStatementData {
  const fromTime = periodFrom ? Date.parse(`${periodFrom}T00:00:00`) : null;
  const toTime = periodTo ? Date.parse(`${periodTo}T23:59:59`) : null;

  const rawEvents: Omit<StatementLedgerEntry, 'runningBalance'>[] = [];

  for (const acc of accounts) {
    const label = `${studentFullName(acc.student)}${acc.student.studentNumber ? ` (${acc.student.studentNumber})` : ''}`;
    const chargeTime = Date.parse(acc.createdAt);
    rawEvents.push({
      sortTime: Number.isNaN(chargeTime) ? 0 : chargeTime,
      dateIso: acc.createdAt,
      reference: acc.feeStructure.academicPeriod.name,
      studentLabel: label,
      description: `Fee Charge: ${acc.feeStructure.name}`,
      debit: Number(acc.amountDue || 0),
      credit: 0,
    });

    for (const payment of acc.payments) {
      if (payment.status !== 'CONFIRMED') continue;
      const payTime = Date.parse(payment.paidAt);
      rawEvents.push({
        sortTime: Number.isNaN(payTime) ? 0 : payTime,
        dateIso: payment.paidAt,
        reference: payment.receipt?.receiptNumber || payment.reference || 'PAYMENT',
        studentLabel: label,
        description: `Payment (${payment.method.replaceAll('_', ' ')}) — ${acc.feeStructure.name}`,
        debit: 0,
        credit: Number(payment.amount || 0),
      });
    }
  }

  rawEvents.sort((a, b) => a.sortTime - b.sortTime);

  let openingBalance = 0;
  let periodDebits = 0;
  let periodCredits = 0;
  const ledger: StatementLedgerEntry[] = [];

  for (const event of rawEvents) {
    if (fromTime !== null && event.sortTime < fromTime) {
      openingBalance += event.debit - event.credit;
      continue;
    }
    if (toTime !== null && event.sortTime > toTime) {
      continue;
    }
    periodDebits += event.debit;
    periodCredits += event.credit;
    const runningBalance = openingBalance + periodDebits - periodCredits;
    ledger.push({
      ...event,
      runningBalance,
    });
  }

  const closingBalance = openingBalance + periodDebits - periodCredits;
  const totalDue = accounts.reduce((sum, acc) => sum + Number(acc.amountDue || 0), 0);
  const totalPaidAllTime = accounts.reduce((sum, acc) => sum + Number(acc.amountPaid || 0), 0);

  return {
    openingBalance,
    periodDebits,
    periodCredits,
    closingBalance,
    totalDue,
    totalPaidAllTime,
    ledger,
  };
}

export function buildFeeStatementCsv(input: PrintableStatementInput): string {
  const computed = computeFeeStatementData(input.accounts, input.periodFrom, input.periodTo);
  const rows: (string | number)[][] = [
    ['HOSOM FINANCIAL STATEMENT', input.title],
    ['Period', input.periodLabel],
    ['Generated', new Date().toISOString().slice(0, 10)],
    ['Accounts Included', input.accounts.length],
    ['Opening Balance (MWK)', computed.openingBalance.toFixed(2)],
    ['Charges in Period (MWK)', computed.periodDebits.toFixed(2)],
    ['Payments in Period (MWK)', computed.periodCredits.toFixed(2)],
    ['Closing Balance (MWK)', computed.closingBalance.toFixed(2)],
    [],
    ['Date', 'Reference / Receipt #', 'Student', 'Description', 'Debit / Charged (MWK)', 'Credit / Paid (MWK)', 'Running Balance (MWK)'],
    ['—', 'OPENING', '—', 'Opening Balance Brought Forward', '', '', computed.openingBalance.toFixed(2)],
    ...computed.ledger.map((entry) => [
      entry.dateIso.slice(0, 10),
      entry.reference,
      entry.studentLabel,
      entry.description,
      entry.debit ? entry.debit.toFixed(2) : '',
      entry.credit ? entry.credit.toFixed(2) : '',
      entry.runningBalance.toFixed(2),
    ]),
    ['—', 'CLOSING', '—', 'Closing Balance Carried Forward', computed.periodDebits.toFixed(2), computed.periodCredits.toFixed(2), computed.closingBalance.toFixed(2)],
  ];

  return rows
    .map((row) =>
      row
        .map((value) => {
          const safeValue = String(value ?? '').replace(/^[=+\-@]/, "'$&");
          return `"${safeValue.replaceAll('"', '""')}"`;
        })
        .join(','),
    )
    .join('\r\n');
}

export function buildFeeStatementHtml(input: PrintableStatementInput): string {
  const logoUrl = `${window.location.origin}/images/picc-receipt-logo.jpg`;
  const computed = computeFeeStatementData(input.accounts, input.periodFrom, input.periodTo);
  const singleStudent = input.accounts.length === 1 ? input.accounts[0].student : null;
  const statementRef = `STM-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${input.accounts.length}`;

  const ledgerRowsHtml = computed.ledger.length === 0
    ? `<tr><td colspan="7" class="empty-cell">No charges or confirmed payments recorded within this period.</td></tr>`
    : computed.ledger
        .map((entry) => `
          <tr>
            <td>${escapeHtml(formatDate(entry.dateIso))}</td>
            <td>${escapeHtml(entry.reference)}</td>
            <td>${escapeHtml(entry.studentLabel)}</td>
            <td>${escapeHtml(entry.description)}</td>
            <td class="num">${entry.debit > 0 ? escapeHtml(formatMwk(entry.debit)) : '—'}</td>
            <td class="num">${entry.credit > 0 ? escapeHtml(formatMwk(entry.credit)) : '—'}</td>
            <td class="num"><strong>${escapeHtml(formatMwk(entry.runningBalance))}</strong></td>
          </tr>
        `)
        .join('');

  const accountRowsHtml = input.accounts.length === 0
    ? `<tr><td colspan="7" class="empty-cell">No fee accounts match this statement selection.</td></tr>`
    : input.accounts
        .map((acc) => `
          <tr>
            <td>${escapeHtml(studentFullName(acc.student))}</td>
            <td>${escapeHtml(acc.student.studentNumber || '—')}</td>
            <td>${escapeHtml(acc.feeStructure.name)}</td>
            <td>${escapeHtml(acc.status.replaceAll('_', ' '))}</td>
            <td class="num">${escapeHtml(formatMwk(acc.amountDue))}</td>
            <td class="num">${escapeHtml(formatMwk(acc.amountPaid))}</td>
            <td class="num">${escapeHtml(formatMwk(acc.balance))}</td>
          </tr>
        `)
        .join('');

  const totalAccountBalance = input.accounts.reduce((sum, acc) => sum + Number(acc.balance || 0), 0);

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>${escapeHtml(input.title)} · HOSOM Financial Statement</title>
    <style>
      * { box-sizing: border-box; }
      body {
        margin: 0;
        padding: 24px 16px;
        background: #f1f5f9;
        color: #142d47;
        font-family: Arial, Helvetica, sans-serif;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .toolbar {
        max-width: 960px;
        margin: 0 auto 12px;
        display: flex;
        justify-content: flex-end;
      }
      .toolbar button {
        padding: 8px 14px;
        border-radius: 6px;
        border: 1px solid #cbd5e1;
        background: #0c2348;
        color: #ffffff;
        font-weight: 600;
        font-size: 13px;
        cursor: pointer;
      }
      .sheet {
        max-width: 960px;
        margin: 0 auto;
        background: #ffffff;
        border: 1px solid #dbe4ef;
        border-radius: 6px;
        padding: 32px 36px;
        box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08);
      }
      .letterhead {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 20px;
        padding-bottom: 16px;
        border-bottom: 4px solid #00a8e8;
      }
      .letterhead-left {
        display: flex;
        align-items: center;
        gap: 16px;
      }
      .letterhead-logo {
        width: 72px;
        height: 72px;
        object-fit: contain;
      }
      .org-name {
        margin: 0;
        font-size: 12px;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #0077b6;
        font-weight: 700;
      }
      .report-title {
        margin: 4px 0 2px;
        font-size: 22px;
        color: #0c2348;
      }
      .report-subtitle {
        margin: 0;
        font-size: 12px;
        color: #475569;
      }
      .meta-block {
        text-align: right;
        font-size: 12px;
        color: #475569;
        line-height: 1.55;
      }
      .account-holder-box {
        margin-top: 16px;
        padding: 12px 14px;
        border: 1px solid #dbe4ef;
        border-radius: 6px;
        background: #f8fafd;
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
        gap: 8px 16px;
        font-size: 12px;
      }
      .account-holder-box span {
        display: block;
        font-size: 10px;
        text-transform: uppercase;
        color: #64748b;
        font-weight: 700;
      }
      .kpi-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
        gap: 12px;
        margin: 18px 0 22px;
      }
      .kpi-card {
        border: 1px solid #dbe4ef;
        border-radius: 6px;
        padding: 12px 14px;
        background: #f8fafd;
      }
      .kpi-card span {
        display: block;
        font-size: 11px;
        color: #64748b;
        font-weight: 600;
        text-transform: uppercase;
      }
      .kpi-card strong {
        display: block;
        margin-top: 6px;
        font-size: 16px;
        color: #0c2348;
      }
      .report-section {
        margin-top: 22px;
      }
      .report-section h3 {
        margin: 0 0 10px;
        font-size: 14px;
        color: #0c2348;
        border-left: 4px solid #00a8e8;
        padding-left: 10px;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        font-size: 12px;
      }
      th, td {
        padding: 8px 10px;
        border-bottom: 1px solid #e2e8f0;
        text-align: left;
      }
      th {
        background: #eaf2ff;
        color: #1e3a5f;
        font-weight: 700;
        font-size: 11px;
        text-transform: uppercase;
      }
      th.num, td.num {
        text-align: right;
        white-space: nowrap;
      }
      .empty-cell {
        text-align: center;
        color: #64748b;
        padding: 18px;
      }
      .balance-row td {
        background: #f8fafd;
        font-weight: 600;
      }
      .total-row td {
        background: #eaf2ff;
        border-top: 2px solid #cbd5e1;
      }
      .report-footer {
        margin-top: 28px;
        padding-top: 12px;
        border-top: 1px solid #e2e8f0;
        display: flex;
        justify-content: space-between;
        font-size: 11px;
        color: #64748b;
      }
      @media print {
        body { padding: 0; background: #ffffff; }
        .toolbar { display: none; }
        .sheet { max-width: none; border: none; box-shadow: none; padding: 0; }
      }
    </style>
  </head>
  <body>
    <div class="toolbar">
      <button type="button" onclick="window.print()">Print / Save as PDF</button>
    </div>
    <article class="sheet">
      <header class="letterhead">
        <div class="letterhead-left">
          <img class="letterhead-logo" src="${escapeHtml(logoUrl)}" alt="HOSOM Logo" onerror="this.style.display='none'" />
          <div>
            <p class="org-name">Hope School of Ministry · Finance Office</p>
            <h1 class="report-title">${escapeHtml(input.title)}</h1>
            <p class="report-subtitle">Statement Period: ${escapeHtml(input.periodLabel)}</p>
          </div>
        </div>
        <div class="meta-block">
          <div><strong>Statement Ref:</strong> ${escapeHtml(statementRef)}</div>
          <div><strong>Issued:</strong> ${escapeHtml(formatDate(new Date().toISOString()))}</div>
          ${input.preparedBy ? `<div><strong>Prepared by:</strong> ${escapeHtml(input.preparedBy)}</div>` : ''}
        </div>
      </header>

      ${singleStudent ? `
        <section class="account-holder-box">
          <div><span>Student Name</span><strong>${escapeHtml(studentFullName(singleStudent))}</strong></div>
          <div><span>Student Number</span><strong>${escapeHtml(singleStudent.studentNumber || 'Not assigned')}</strong></div>
          <div><span>Programme</span><strong>${escapeHtml(singleStudent.program || '—')}</strong></div>
          <div><span>Email</span><strong>${escapeHtml(singleStudent.user.email)}</strong></div>
        </section>
      ` : ''}

      <section class="kpi-grid">
        <div class="kpi-card"><span>Opening Balance</span><strong>${escapeHtml(formatMwk(computed.openingBalance))}</strong></div>
        <div class="kpi-card"><span>Charges in Period</span><strong>${escapeHtml(formatMwk(computed.periodDebits))}</strong></div>
        <div class="kpi-card"><span>Payments in Period</span><strong>${escapeHtml(formatMwk(computed.periodCredits))}</strong></div>
        <div class="kpi-card"><span>Closing Balance</span><strong>${escapeHtml(formatMwk(computed.closingBalance))}</strong></div>
      </section>

      <section class="report-section">
        <h3>Statement Ledger (${computed.ledger.length} entries)</h3>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Reference</th>
              <th>Student</th>
              <th>Description</th>
              <th class="num">Debit (Charged)</th>
              <th class="num">Credit (Paid)</th>
              <th class="num">Balance</th>
            </tr>
          </thead>
          <tbody>
            <tr class="balance-row">
              <td>${escapeHtml(input.periodFrom ? formatDate(input.periodFrom) : 'Start')}</td>
              <td>OPENING</td>
              <td>—</td>
              <td>Opening Balance Brought Forward</td>
              <td class="num">—</td>
              <td class="num">—</td>
              <td class="num">${escapeHtml(formatMwk(computed.openingBalance))}</td>
            </tr>
            ${ledgerRowsHtml}
            <tr class="total-row">
              <td colspan="4"><strong>Closing Balance Carried Forward</strong></td>
              <td class="num"><strong>${escapeHtml(formatMwk(computed.periodDebits))}</strong></td>
              <td class="num"><strong>${escapeHtml(formatMwk(computed.periodCredits))}</strong></td>
              <td class="num"><strong>${escapeHtml(formatMwk(computed.closingBalance))}</strong></td>
            </tr>
          </tbody>
        </table>
      </section>

      <section class="report-section">
        <h3>Account Summary (${input.accounts.length})</h3>
        <table>
          <thead>
            <tr>
              <th>Student</th>
              <th>Student #</th>
              <th>Fee Structure</th>
              <th>Status</th>
              <th class="num">Total Due</th>
              <th class="num">Total Paid</th>
              <th class="num">Current Balance</th>
            </tr>
          </thead>
          <tbody>
            ${accountRowsHtml}
            ${input.accounts.length > 0 ? `
              <tr class="total-row">
                <td colspan="4"><strong>Totals</strong></td>
                <td class="num"><strong>${escapeHtml(formatMwk(computed.totalDue))}</strong></td>
                <td class="num"><strong>${escapeHtml(formatMwk(computed.totalPaidAllTime))}</strong></td>
                <td class="num"><strong>${escapeHtml(formatMwk(totalAccountBalance))}</strong></td>
              </tr>
            ` : ''}
          </tbody>
        </table>
      </section>

      <footer class="report-footer">
        <span>HOSOM Financial Management System · Official Statement of Account</span>
        <span>${escapeHtml(statementRef)}</span>
      </footer>
    </article>
    <script>
      window.addEventListener('load', function () {
        var img = document.querySelector('.letterhead-logo');
        var triggerPrint = function () { window.setTimeout(function () { window.print(); }, 120); };
        if (img && typeof img.decode === 'function') {
          img.decode().then(triggerPrint).catch(triggerPrint);
        } else {
          triggerPrint();
        }
      });
    </script>
  </body>
</html>`;
}

export function openPrintableFeeStatement(input: PrintableStatementInput): void {
  const html = buildFeeStatementHtml(input);
  const printWindow = window.open('', '_blank', 'width=1024,height=820');
  if (printWindow) {
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    return;
  }

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    window.setTimeout(() => {
      iframe.remove();
    }, 60_000);
  }
}
