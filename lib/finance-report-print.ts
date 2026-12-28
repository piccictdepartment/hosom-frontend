import type { FeeAccountRecord, FeePaymentListRecord } from './api';
import type { FinanceReportCategory, FinanceReportData, FinanceReportDatum } from './finance-api';
import type {
  RequisitionCategory,
  RequisitionPaymentRegisterRecord,
  RequisitionRecord,
} from './requisitions-api';

export interface PrintableFinanceReportInput {
  title: string;
  category: FinanceReportCategory;
  categoryLabel: string;
  generatedAt: string;
  generatedBy?: string;
  periodFrom?: string;
  periodTo?: string;
  requisitionCategoryLabel?: string;
  data: FinanceReportData;
  requisitions?: RequisitionRecord[];
  reimbursementPayments?: RequisitionPaymentRegisterRecord[];
  feePayments?: FeePaymentListRecord[];
  feeAccounts?: FeeAccountRecord[];
}

function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? '—')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatMk(value: number | string | undefined): string {
  return `MK ${Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatSummaryLabel(key: string): string {
  return key
    .replaceAll(/([A-Z])/g, ' $1')
    .replace(/^./, (letter) => letter.toUpperCase());
}

function isMoneyKey(key: string): boolean {
  const lower = key.toLowerCase();
  return (
    lower.includes('amount') ||
    ['collected', 'due', 'paid', 'balance', 'requested', 'average'].some((word) =>
      lower.includes(word),
    )
  );
}

function formatDateDisplay(value?: string | null): string {
  if (!value) return 'All dates';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTimeDisplay(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const requisitionCategoryLabels: Record<RequisitionCategory, string> = {
  GOODS: 'Goods & supplies',
  SERVICES: 'Services',
  TRAVEL: 'Travel',
  REIMBURSEMENT: 'Reimbursement',
  UTILITIES: 'Utilities',
  POLICY_CHANGE: 'Policy change',
  ACADEMIC: 'Academic',
  COMMUNICATION: 'Communication',
  OTHER: 'Other',
};

function renderChartTable(chartName: string, rows: FinanceReportDatum[]): string {
  const hasRequested = rows.some((row) => row.requested !== undefined);
  const hasPaid = rows.some((row) => row.paid !== undefined);
  const hasBalance = rows.some((row) => row.balance !== undefined);
  const hasAmount = rows.some((row) => row.amount !== undefined);
  const hasCount = rows.some((row) => row.count !== undefined);

  const headers: string[] = ['Category / Item'];
  if (hasCount) headers.push('Count');
  if (hasRequested) headers.push('Requested');
  if (hasAmount) headers.push('Amount');
  if (hasPaid) headers.push('Paid');
  if (hasBalance) headers.push('Balance');

  const bodyRows = rows.length === 0
    ? `<tr><td colspan="${headers.length}" class="empty-cell">No breakdown records for this period.</td></tr>`
    : rows
        .map((row) => {
          const cells = [`<td>${escapeHtml(row.label)}</td>`];
          if (hasCount) cells.push(`<td class="num">${row.count !== undefined ? row.count.toLocaleString('en-US') : '—'}</td>`);
          if (hasRequested) cells.push(`<td class="num">${row.requested !== undefined ? escapeHtml(formatMk(row.requested)) : '—'}</td>`);
          if (hasAmount) cells.push(`<td class="num">${row.amount !== undefined ? escapeHtml(formatMk(row.amount)) : '—'}</td>`);
          if (hasPaid) cells.push(`<td class="num">${row.paid !== undefined ? escapeHtml(formatMk(row.paid)) : '—'}</td>`);
          if (hasBalance) cells.push(`<td class="num">${row.balance !== undefined ? escapeHtml(formatMk(row.balance)) : '—'}</td>`);
          return `<tr>${cells.join('')}</tr>`;
        })
        .join('');

  return `
    <section class="report-section">
      <h3>${escapeHtml(formatSummaryLabel(chartName))}</h3>
      <table>
        <thead>
          <tr>${headers.map((h, idx) => `<th class="${idx === 0 ? '' : 'num'}">${escapeHtml(h)}</th>`).join('')}</tr>
        </thead>
        <tbody>${bodyRows}</tbody>
      </table>
    </section>
  `;
}

function renderRequisitionsDetailTable(requisitions: RequisitionRecord[]): string {
  if (requisitions.length === 0) {
    return `
      <section class="report-section">
        <h3>Detailed Requisitions &amp; Reimbursements</h3>
        <table>
          <tbody>
            <tr><td class="empty-cell">No requisition records match the selected filters.</td></tr>
          </tbody>
        </table>
      </section>
    `;
  }

  const totalRequested = requisitions.reduce((sum, item) => sum + (item.requiresPayment ? Number(item.amount) : 0), 0);
  const totalPaid = requisitions.reduce((sum, item) => sum + Number(item.amountPaid || 0), 0);

  const rowsHtml = requisitions
    .map((item) => {
      const catLabel = requisitionCategoryLabels[item.category] ?? item.category;
      const receiptNames = item.payments
        .map((payment) => payment.receiptOriginalName)
        .filter(Boolean)
        .join(', ');
      return `
        <tr>
          <td>${escapeHtml(item.requestNumber)}</td>
          <td>${escapeHtml(item.title)}</td>
          <td>${escapeHtml(catLabel)}</td>
          <td>${escapeHtml(`${item.requestedBy.firstName} ${item.requestedBy.surname}`)}</td>
          <td>${escapeHtml(item.beneficiaryName || '—')}</td>
          <td>${escapeHtml(item.status.replaceAll('_', ' '))}</td>
          <td class="num">${item.requiresPayment ? escapeHtml(formatMk(item.amount)) : '—'}</td>
          <td class="num">${escapeHtml(formatMk(item.amountPaid))}</td>
          <td>${escapeHtml(receiptNames || '—')}</td>
        </tr>
      `;
    })
    .join('');

  return `
    <section class="report-section">
      <h3>Detailed Requisitions &amp; Reimbursements (${requisitions.length})</h3>
      <table>
        <thead>
          <tr>
            <th>Reference</th>
            <th>Title</th>
            <th>Category</th>
            <th>Requested By</th>
            <th>Beneficiary</th>
            <th>Status</th>
            <th class="num">Requested</th>
            <th class="num">Paid</th>
            <th>Proof / Receipts</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
          <tr class="total-row">
            <td colspan="6"><strong>Total</strong></td>
            <td class="num"><strong>${escapeHtml(formatMk(totalRequested))}</strong></td>
            <td class="num"><strong>${escapeHtml(formatMk(totalPaid))}</strong></td>
            <td></td>
          </tr>
        </tbody>
      </table>
    </section>
  `;
}

function renderFeePaymentsDetailTable(
  payments: FeePaymentListRecord[],
  heading: string,
): string {
  if (payments.length === 0) {
    return `
      <section class="report-section">
        <h3>${escapeHtml(heading)}</h3>
        <table>
          <tbody>
            <tr><td class="empty-cell">No student payment records match the selected period.</td></tr>
          </tbody>
        </table>
      </section>
    `;
  }

  const totalAmount = payments.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const rowsHtml = payments
    .map((payment) => {
      const student = payment.studentFeeAccount?.student;
      const studentName = student?.user
        ? `${student.user.firstName} ${student.user.surname}`
        : '—';
      const fee = payment.studentFeeAccount?.feeStructure;
      return `
        <tr>
          <td>${escapeHtml(payment.receipt?.receiptNumber || payment.reference || '—')}</td>
          <td>${escapeHtml(studentName)}</td>
          <td>${escapeHtml(student?.studentNumber || '—')}</td>
          <td>${escapeHtml(student?.program || '—')}</td>
          <td>${escapeHtml(fee ? `${fee.name} (${fee.category.replaceAll('_', ' ')})` : '—')}</td>
          <td>${escapeHtml(payment.method.replaceAll('_', ' '))}</td>
          <td>${escapeHtml(payment.status)}</td>
          <td>${escapeHtml(formatDateDisplay(payment.paidAt))}</td>
          <td class="num">${escapeHtml(formatMk(Number(payment.amount)))}</td>
        </tr>
      `;
    })
    .join('');

  return `
    <section class="report-section">
      <h3>${escapeHtml(heading)} (${payments.length})</h3>
      <table>
        <thead>
          <tr>
            <th>Receipt / Ref</th>
            <th>Student</th>
            <th>Student #</th>
            <th>Programme</th>
            <th>Fee Item</th>
            <th>Method</th>
            <th>Status</th>
            <th>Date Paid</th>
            <th class="num">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
          <tr class="total-row">
            <td colspan="8"><strong>Total</strong></td>
            <td class="num"><strong>${escapeHtml(formatMk(totalAmount))}</strong></td>
          </tr>
        </tbody>
      </table>
    </section>
  `;
}

function renderFeeBalancesDetailTable(accounts: FeeAccountRecord[]): string {
  if (accounts.length === 0) {
    return `
      <section class="report-section">
        <h3>Detailed Student Outstanding Balances</h3>
        <table>
          <tbody>
            <tr><td class="empty-cell">No student accounts with outstanding balances match this report.</td></tr>
          </tbody>
        </table>
      </section>
    `;
  }

  const totalDue = accounts.reduce((sum, item) => sum + Number(item.amountDue || 0), 0);
  const totalPaid = accounts.reduce((sum, item) => sum + Number(item.amountPaid || 0), 0);
  const totalBalance = accounts.reduce((sum, item) => sum + Number(item.balance || 0), 0);

  const rowsHtml = accounts
    .map((account) => {
      const studentName = `${account.student.user.firstName} ${account.student.user.surname}`;
      return `
        <tr>
          <td>${escapeHtml(studentName)}</td>
          <td>${escapeHtml(account.student.studentNumber || '—')}</td>
          <td>${escapeHtml(account.student.program || '—')}</td>
          <td>${escapeHtml(account.feeStructure.name)}</td>
          <td>${escapeHtml(account.feeStructure.category.replaceAll('_', ' '))}</td>
          <td>${escapeHtml(account.status.replaceAll('_', ' '))}</td>
          <td class="num">${escapeHtml(formatMk(Number(account.amountDue)))}</td>
          <td class="num">${escapeHtml(formatMk(Number(account.amountPaid)))}</td>
          <td class="num">${escapeHtml(formatMk(Number(account.balance)))}</td>
        </tr>
      `;
    })
    .join('');

  return `
    <section class="report-section">
      <h3>Detailed Student Outstanding Balances (${accounts.length})</h3>
      <table>
        <thead>
          <tr>
            <th>Student</th>
            <th>Student #</th>
            <th>Programme</th>
            <th>Fee Structure</th>
            <th>Category</th>
            <th>Status</th>
            <th class="num">Due</th>
            <th class="num">Paid</th>
            <th class="num">Balance</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
          <tr class="total-row">
            <td colspan="6"><strong>Total</strong></td>
            <td class="num"><strong>${escapeHtml(formatMk(totalDue))}</strong></td>
            <td class="num"><strong>${escapeHtml(formatMk(totalPaid))}</strong></td>
            <td class="num"><strong>${escapeHtml(formatMk(totalBalance))}</strong></td>
          </tr>
        </tbody>
      </table>
    </section>
  `;
}

function renderReimbursementPaymentsTable(payments: RequisitionPaymentRegisterRecord[]): string {
  if (payments.length === 0) {
    return `
      <section class="report-section">
        <h3>Detailed Reimbursed Funds &amp; Payment Receipts</h3>
        <table>
          <tbody>
            <tr><td class="empty-cell">No reimbursed payment receipts match the selected filters.</td></tr>
          </tbody>
        </table>
      </section>
    `;
  }

  const totalPaid = payments.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const rowsHtml = payments
    .map((payment) => {
      const catLabel = requisitionCategoryLabels[payment.requisition.category] ?? payment.requisition.category;
      return `
        <tr>
          <td>${escapeHtml(payment.requisition.requestNumber)}</td>
          <td>${escapeHtml(payment.requisition.title)}</td>
          <td>${escapeHtml(catLabel)}</td>
          <td>${escapeHtml(payment.requisition.beneficiaryName || '—')}</td>
          <td>${escapeHtml(payment.method.replaceAll('_', ' '))}</td>
          <td>${escapeHtml(payment.reference || '—')}</td>
          <td>${escapeHtml(formatDateDisplay(payment.paidAt))}</td>
          <td class="num">${escapeHtml(formatMk(Number(payment.amount)))}</td>
          <td>${escapeHtml(payment.receiptOriginalName || 'No receipt')}</td>
        </tr>
      `;
    })
    .join('');

  return `
    <section class="report-section">
      <h3>Detailed Reimbursed Funds &amp; Payment Receipts (${payments.length})</h3>
      <table>
        <thead>
          <tr>
            <th>Reference</th>
            <th>Requisition</th>
            <th>Category</th>
            <th>Beneficiary</th>
            <th>Method</th>
            <th>Transfer Ref</th>
            <th>Date Paid</th>
            <th class="num">Amount</th>
            <th>Proof of Payment</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
          <tr class="total-row">
            <td colspan="7"><strong>Total Reimbursed</strong></td>
            <td class="num"><strong>${escapeHtml(formatMk(totalPaid))}</strong></td>
            <td></td>
          </tr>
        </tbody>
      </table>
    </section>
  `;
}

export function buildFinanceReportHtml(input: PrintableFinanceReportInput): string {
  const logoUrl = `${window.location.origin}/images/picc-receipt-logo.jpg`;
  const periodLabel = input.periodFrom || input.periodTo
    ? `${formatDateDisplay(input.periodFrom)} — ${formatDateDisplay(input.periodTo)}`
    : 'All dates';

  const summaryEntries = Object.entries(input.data.summary);
  const summaryHtml = summaryEntries
    .map(([key, value]) => `
      <div class="kpi-card">
        <span>${escapeHtml(formatSummaryLabel(key))}</span>
        <strong>${escapeHtml(isMoneyKey(key) ? formatMk(value) : value.toLocaleString('en-US'))}</strong>
      </div>
    `)
    .join('');

  const chartsHtml = Object.entries(input.data.charts)
    .map(([chartName, rows]) => renderChartTable(chartName, rows))
    .join('');

  const requisitionDetailHtml = input.category === 'REQUISITIONS' && input.requisitions
    ? renderRequisitionsDetailTable(input.requisitions)
    : '';

  const reimbursementPaymentsHtml = input.category === 'REQUISITIONS' && input.reimbursementPayments
    ? renderReimbursementPaymentsTable(input.reimbursementPayments)
    : '';

  const feePaymentsDetailHtml =
    (input.category === 'COLLECTIONS' || input.category === 'PAYMENT_METHODS') && input.feePayments
      ? renderFeePaymentsDetailTable(
          input.feePayments,
          input.category === 'COLLECTIONS'
            ? 'Detailed Student Collections'
            : 'Detailed Student Payments',
        )
      : '';

  const feeBalancesDetailHtml =
    input.category === 'BALANCES' && input.feeAccounts
      ? renderFeeBalancesDetailTable(input.feeAccounts)
      : '';

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>${escapeHtml(input.title)} · HOSOM Finance Report</title>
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
        gap: 8px;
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
      .kpi-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
        gap: 12px;
        margin: 20px 0 24px;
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
        letter-spacing: 0.03em;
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
        letter-spacing: 0.03em;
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
      .total-row td {
        background: #f8fafd;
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
        body {
          padding: 0;
          background: #ffffff;
        }
        .toolbar {
          display: none;
        }
        .sheet {
          max-width: none;
          border: none;
          box-shadow: none;
          padding: 0;
        }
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
            <p class="report-subtitle">
              Category: ${escapeHtml(input.categoryLabel)}
              ${input.requisitionCategoryLabel ? ` · Requisition Type: ${escapeHtml(input.requisitionCategoryLabel)}` : ''}
            </p>
          </div>
        </div>
        <div class="meta-block">
          <div><strong>Period:</strong> ${escapeHtml(periodLabel)}</div>
          <div><strong>Generated:</strong> ${escapeHtml(formatDateTimeDisplay(input.generatedAt))}</div>
          ${input.generatedBy ? `<div><strong>Prepared by:</strong> ${escapeHtml(input.generatedBy)}</div>` : ''}
        </div>
      </header>

      <section class="kpi-grid">${summaryHtml}</section>
      ${chartsHtml}
      ${feePaymentsDetailHtml}
      ${feeBalancesDetailHtml}
      ${reimbursementPaymentsHtml}
      ${requisitionDetailHtml}

      <footer class="report-footer">
        <span>HOSOM Financial Management System</span>
        <span>Official Financial Report · ${escapeHtml(input.categoryLabel)}</span>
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

export function openPrintableFinanceReport(input: PrintableFinanceReportInput): void {
  const html = buildFinanceReportHtml(input);
  const printWindow = window.open('', '_blank', 'width=1024,height=820');
  if (printWindow) {
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    return;
  }

  // Fallback to hidden iframe if popup blocker prevents window.open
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
