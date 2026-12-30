'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  ArrowUp,
  BadgeDollarSign,
  CalendarDays,
  Check,
  Eye,
  FileDown,
  FilePlus2,
  FileText,
  Landmark,
  Printer,
  Receipt,
  Search,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import {
  listFeeAccounts,
  listFeePayments,
  recordFeePayment,
  type FeeAccountRecord,
  type FeeCategory,
  type FeePaymentListRecord,
  type FeePaymentMethod,
  type FeePaymentStatus,
} from '@/lib/api';

const feeCategoryLabels: Record<FeeCategory, string> = {
  TUITION: 'Tuition',
  REGISTRATION: 'Registration',
  EXAMINATION: 'Examination',
  LIBRARY: 'Library',
  ACCOMMODATION: 'Accommodation',
  OTHER: 'Other',
};

const paymentMethodLabels: Record<FeePaymentMethod, string> = {
  CASH: 'Cash',
  BANK_TRANSFER: 'Bank Transfer',
  AIRTEL_MONEY: 'Airtel Money',
  TNM_MPAMBA: 'TNM Mpamba',
  OTHER: 'Other',
};

const statusOptions: { value: '' | FeePaymentStatus; label: string }[] = [
  { value: '', label: 'All Statuses' },
  { value: 'CONFIRMED', label: 'Issued' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'REVERSED', label: 'Reversed' },
];

function formatMk(value: number | string, decimals = 2) {
  return `MK ${Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function formatTableMk(value: number | string) {
  const num = Number(value || 0);
  const hasDecimals = Math.round(num * 100) % 100 !== 0;
  return formatMk(num, hasDecimals ? 2 : 0);
}

function formatDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function dateTimeInputValue() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] ?? character);
}

function studentFullName(payment: FeePaymentListRecord) {
  const user = payment.studentFeeAccount.student.user;
  return [user.firstName, user.middleName, user.surname].filter(Boolean).join(' ') || 'Unknown Student';
}

function accountStudentName(account: FeeAccountRecord) {
  const user = account.student.user;
  return [user.firstName, user.middleName, user.surname].filter(Boolean).join(' ') || 'Unknown Student';
}

function openPrintableReceipt(payment: FeePaymentListRecord, autoPrint = false) {
  const receiptNo = payment.receipt?.receiptNumber ?? `PAY-${payment.id.slice(0, 8).toUpperCase()}`;
  const account = payment.studentFeeAccount;
  const studentName = studentFullName(payment);
  const category = payment.receipt ? feeCategoryLabels[payment.receipt.category] : feeCategoryLabels[account.feeStructure.category];
  const popup = window.open('', '_blank', 'width=820,height=720');
  if (!popup) {
    window.alert('Allow pop-ups to view, print, or download this receipt.');
    return;
  }

  popup.document.write(`<!doctype html>
    <html>
      <head>
        <title>Receipt ${escapeHtml(receiptNo)}</title>
        <style>
          body { font-family: Arial, sans-serif; color: #142d47; margin: 40px; }
          .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #164c8a; padding-bottom: 16px; margin-bottom: 24px; }
          h1 { margin: 0 0 4px; font-size: 22px; color: #0c2348; }
          .sub { margin: 0; font-size: 12px; color: #637a96; }
          .badge { padding: 6px 12px; border-radius: 999px; background: #e3f7ec; color: #14804a; font-size: 12px; font-weight: 700; }
          .row { display: flex; justify-content: space-between; padding: 11px 0; border-bottom: 1px solid #e5edf5; font-size: 14px; }
          .row strong { color: #47607c; font-weight: 600; }
          .actions { margin-top: 24px; }
          button { padding: 10px 18px; border: 0; border-radius: 8px; background: #164c8a; color: #fff; font-weight: 700; cursor: pointer; }
          @media print { .actions { display: none; } }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <h1>HOSOM Payment Receipt</h1>
            <p class="sub">Hope School of Ministry · Financial Operations</p>
          </div>
          <span class="badge">${payment.status === 'CONFIRMED' ? 'Issued' : escapeHtml(payment.status)}</span>
        </div>
        <div class="row"><strong>Receipt Number</strong><span>${escapeHtml(receiptNo)}</span></div>
        <div class="row"><strong>Student Name</strong><span>${escapeHtml(studentName)}</span></div>
        <div class="row"><strong>Student Number</strong><span>${escapeHtml(account.student.studentNumber ?? 'Not assigned')}</span></div>
        <div class="row"><strong>Fee Category</strong><span>${escapeHtml(category)}</span></div>
        <div class="row"><strong>Fee Structure</strong><span>${escapeHtml(account.feeStructure.name)}</span></div>
        <div class="row"><strong>Amount Paid</strong><span>${escapeHtml(formatMk(payment.amount))}</span></div>
        <div class="row"><strong>Payment Method</strong><span>${escapeHtml(paymentMethodLabels[payment.method] ?? payment.method)}</span></div>
        <div class="row"><strong>Payment Date</strong><span>${escapeHtml(formatDate(payment.paidAt))}</span></div>
        <div class="row"><strong>Reference</strong><span>${escapeHtml(payment.reference ?? 'Not provided')}</span></div>
        <div class="actions">
          <button onclick="window.print()">Print / Save as PDF</button>
        </div>
        ${autoPrint ? '<script>window.onload = function () { window.print(); };</script>' : ''}
      </body>
    </html>`);
  popup.document.close();
}

export function ReceiptsWorkspace() {
  const { token, demoMode } = useAuth();
  const [payments, setPayments] = useState<FeePaymentListRecord[]>([]);
  const [accounts, setAccounts] = useState<FeeAccountRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | FeePaymentStatus>('');
  const [showAll, setShowAll] = useState(false);

  const [viewingReceipt, setViewingReceipt] = useState<FeePaymentListRecord | null>(null);
  const [issueModalOpen, setIssueModalOpen] = useState(false);

  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<FeePaymentMethod>('BANK_TRANSFER');
  const [reference, setReference] = useState('');
  const [paidAt, setPaidAt] = useState(dateTimeInputValue);
  const [notes, setNotes] = useState('');
  const [savingReceipt, setSavingReceipt] = useState(false);

  const loadData = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const [paymentRows, accountRows] = await Promise.all([
        listFeePayments(),
        listFeeAccounts(),
      ]);
      const sorted = [...paymentRows].sort(
        (left, right) => Date.parse(right.paidAt) - Date.parse(left.paidAt),
      );
      setPayments(sorted);
      setAccounts(accountRows);
      setSelectedAccountId((current) => {
        if (current && accountRows.some((item) => item.id === current)) return current;
        const firstOpen = accountRows.find((item) => Number(item.balance) > 0);
        return firstOpen?.id ?? accountRows[0]?.id ?? '';
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load receipts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token || demoMode) {
      setLoading(false);
      return;
    }
    const timer = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(timer);
  }, [demoMode, loadData, token]);

  const metrics = useMemo(() => {
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    let totalAmount = 0;
    let todayCount = 0;
    let monthAmount = 0;
    let previousMonthAmount = 0;

    const prevMonthDate = new Date(currentYear, currentMonth - 1, 1);
    const prevMonth = prevMonthDate.getMonth();
    const prevYear = prevMonthDate.getFullYear();

    for (const payment of payments) {
      const value = Number(payment.amount || 0);
      const isActive = payment.status !== 'REVERSED';
      if (isActive) {
        totalAmount += value;
      }

      const paidDate = new Date(payment.paidAt);
      if (Number.isNaN(paidDate.getTime())) continue;

      const paidKey = `${paidDate.getFullYear()}-${paidDate.getMonth()}-${paidDate.getDate()}`;
      if (paidKey === todayKey) {
        todayCount += 1;
      }

      if (isActive && paidDate.getFullYear() === currentYear && paidDate.getMonth() === currentMonth) {
        monthAmount += value;
      } else if (isActive && paidDate.getFullYear() === prevYear && paidDate.getMonth() === prevMonth) {
        previousMonthAmount += value;
      }
    }

    const monthGrowth =
      previousMonthAmount > 0
        ? Math.round(((monthAmount - previousMonthAmount) / previousMonthAmount) * 1000) / 10
        : monthAmount > 0
          ? 100
          : 0;

    return {
      totalCount: payments.length,
      totalAmount,
      todayCount,
      monthAmount,
      monthGrowth,
    };
  }, [payments]);

  const filteredReceipts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return payments.filter((payment) => {
      if (statusFilter && payment.status !== statusFilter) return false;
      if (!term) return true;

      const receiptNo = payment.receipt?.receiptNumber?.toLowerCase() ?? '';
      const studentName = studentFullName(payment).toLowerCase();
      const studentNumber = payment.studentFeeAccount.student.studentNumber?.toLowerCase() ?? '';
      const ref = payment.reference?.toLowerCase() ?? '';
      return (
        receiptNo.includes(term) ||
        studentName.includes(term) ||
        studentNumber.includes(term) ||
        ref.includes(term)
      );
    });
  }, [payments, search, statusFilter]);

  const visibleReceipts = showAll ? filteredReceipts : filteredReceipts.slice(0, 6);

  function openIssueModal() {
    setError('');
    setNotice('');
    const defaultAccount = accounts.find((item) => Number(item.balance) > 0) ?? accounts[0];
    if (defaultAccount) {
      setSelectedAccountId(defaultAccount.id);
      setAmount(Number(defaultAccount.balance) > 0 ? String(Number(defaultAccount.balance)) : '');
    } else {
      setSelectedAccountId('');
      setAmount('');
    }
    setMethod('BANK_TRANSFER');
    setReference('');
    setPaidAt(dateTimeInputValue());
    setNotes('');
    setIssueModalOpen(true);
  }

  async function handleIssueReceipt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedAccountId) {
      setError('Select a student fee account before issuing a receipt.');
      return;
    }
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a valid payment amount greater than zero.');
      return;
    }

    setSavingReceipt(true);
    setError('');
    try {
      const result = await recordFeePayment(selectedAccountId, {
        amount: parsedAmount,
        method,
        reference: reference.trim() || null,
        paidAt: paidAt ? new Date(paidAt).toISOString() : undefined,
        notes: notes.trim() || null,
      });
      setIssueModalOpen(false);
      setNotice(`Receipt ${result.receipt.receiptNumber} issued successfully.`);
      await loadData();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to issue receipt.');
    } finally {
      setSavingReceipt(false);
    }
  }

  function handleQuickPrint(autoPrint: boolean) {
    const target = viewingReceipt ?? filteredReceipts[0] ?? payments[0];
    if (!target) {
      setError('No receipts are available to print or download yet.');
      return;
    }
    openPrintableReceipt(target, autoPrint);
  }

  return (
    <div className="workflow-page fee-accounts-dashboard">
      <header className="fee-accounts-header">
        <div className="fee-accounts-title">
          <span className="fee-accounts-title-icon">
            <Printer aria-hidden="true" />
          </span>
          <div>
            <p className="eyebrow">FINANCIAL OPERATIONS</p>
            <h1>Receipts</h1>
            <p>Issue, manage and view payment receipts.</p>
          </div>
        </div>

        <div className="receipts-header-controls">
          <label className="fee-search-box receipts-search-box">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search receipts"
              placeholder="Search by receipt number, student or reference..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>

          <select
            aria-label="Filter by status"
            className="receipts-status-select"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as '' | FeePaymentStatus)}
          >
            {statusOptions.map((option) => (
              <option key={option.value || 'ALL'} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="fee-header-button fee-header-primary receipts-issue-btn"
            onClick={openIssueModal}
            disabled={demoMode || !token || loading || accounts.length === 0}
          >
            <Printer size={15} aria-hidden="true" />
            Issue Receipt
          </button>
        </div>
      </header>

      {(demoMode || !token) && (
        <p className="flow-hint" role="status">
          Sign in to view live payment receipts and issue new receipts.
        </p>
      )}

      {error && (
        <p className="flow-hint" role="alert">
          {error}
        </p>
      )}

      {notice && (
        <p className="flow-success" role="status">
          {notice}
        </p>
      )}

      <section className="fee-account-metrics" aria-label="Receipt summary">
        <article className="fee-account-metric fee-metric-blue">
          <span>
            <FileText aria-hidden="true" />
          </span>
          <div>
            <small>Total Receipts</small>
            <strong>{loading ? '…' : metrics.totalCount.toLocaleString('en-US')}</strong>
            <em className="receipts-metric-trend is-positive">
              <ArrowUp size={10} aria-hidden="true" />
              {metrics.totalCount > 0 ? 'Recorded receipts' : '0%'}
            </em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-green">
          <span>
            <BadgeDollarSign aria-hidden="true" />
          </span>
          <div>
            <small>Total Amount</small>
            <strong>{loading ? '…' : formatMk(metrics.totalAmount)}</strong>
            <em className="receipts-metric-trend is-positive">
              <ArrowUp size={10} aria-hidden="true" />
              {metrics.monthGrowth >= 0 ? `${metrics.monthGrowth}%` : `${metrics.monthGrowth}%`}
            </em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-orange">
          <span>
            <CalendarDays aria-hidden="true" />
          </span>
          <div>
            <small>Today&apos;s Receipts</small>
            <strong>{loading ? '…' : metrics.todayCount.toLocaleString('en-US')}</strong>
            <em>{metrics.todayCount === 0 ? '— No records' : 'Issued today'}</em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-purple">
          <span>
            <Receipt aria-hidden="true" />
          </span>
          <div>
            <small>This Month</small>
            <strong>{loading ? '…' : formatMk(metrics.monthAmount)}</strong>
            <em className="receipts-metric-trend">
              <ArrowUp size={10} aria-hidden="true" />
              {metrics.monthGrowth >= 0 ? `${metrics.monthGrowth}%` : `${metrics.monthGrowth}%`}
            </em>
          </div>
        </article>
      </section>

      <section className="receipts-workspace-grid">
        <article className="fee-account-panel">
          <div className="fee-account-panel-heading">
            <div>
              <h2>
                <Printer aria-hidden="true" />
                {showAll ? 'All Receipts' : 'Recent Receipts'}
              </h2>
            </div>
            {filteredReceipts.length > 6 && (
              <button
                type="button"
                className="receipts-view-all-btn"
                onClick={() => setShowAll((current) => !current)}
              >
                {showAll ? 'Show Recent' : 'View All'}
                <ArrowRight size={13} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="receipts-table-wrap">
            <table className="receipts-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Receipt No.</th>
                  <th>Student</th>
                  <th>Amount</th>
                  <th>Payment Date</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} className="fee-table-empty">
                      Loading receipts…
                    </td>
                  </tr>
                ) : visibleReceipts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="fee-table-empty">
                      {payments.length === 0
                        ? 'No payment receipts have been issued yet.'
                        : 'No receipts match your current search or status filter.'}
                    </td>
                  </tr>
                ) : (
                  visibleReceipts.map((payment, index) => {
                    const receiptNo =
                      payment.receipt?.receiptNumber ??
                      `PAY-${payment.id.slice(0, 8).toUpperCase()}`;
                    const statusLabel =
                      payment.status === 'CONFIRMED'
                        ? 'Issued'
                        : payment.status === 'PENDING'
                          ? 'Pending'
                          : 'Reversed';
                    const statusClass =
                      payment.status === 'CONFIRMED'
                        ? 'is-issued'
                        : payment.status === 'PENDING'
                          ? 'is-pending'
                          : 'is-reversed';

                    return (
                      <tr key={payment.id}>
                        <td>{index + 1}</td>
                        <td className="receipts-number-cell">{receiptNo}</td>
                        <td>{studentFullName(payment)}</td>
                        <td className="receipts-amount-cell">{formatTableMk(payment.amount)}</td>
                        <td>{formatDate(payment.paidAt)}</td>
                        <td>
                          <span className={`receipts-status-pill ${statusClass}`}>
                            {statusLabel}
                          </span>
                        </td>
                        <td>
                          <div className="receipts-actions-cell">
                            <button
                              type="button"
                              className="receipts-icon-btn"
                              title="View receipt"
                              aria-label={`View receipt ${receiptNo}`}
                              onClick={() => setViewingReceipt(payment)}
                            >
                              <Eye size={14} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="receipts-icon-btn"
                              title="Print receipt"
                              aria-label={`Print receipt ${receiptNo}`}
                              onClick={() => openPrintableReceipt(payment, true)}
                            >
                              <Printer size={14} aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </article>

        <aside className="receipts-sidebar-stack">
          <section className="fee-account-panel">
            <h2 className="receipts-options-title">Receipt Options</h2>
            <div className="receipts-options-list">
              <button
                type="button"
                className="receipts-option-item"
                onClick={openIssueModal}
                disabled={demoMode || !token || loading || accounts.length === 0}
              >
                <span className="receipts-option-icon">
                  <FilePlus2 size={16} aria-hidden="true" />
                </span>
                <span className="receipts-option-text">
                  <strong>Generate Receipt</strong>
                  <span>Create a new receipt</span>
                </span>
              </button>

              <button
                type="button"
                className="receipts-option-item"
                onClick={() => handleQuickPrint(true)}
                disabled={demoMode || !token || payments.length === 0}
              >
                <span className="receipts-option-icon">
                  <Printer size={16} aria-hidden="true" />
                </span>
                <span className="receipts-option-text">
                  <strong>Print Receipt</strong>
                  <span>Print a receipt</span>
                </span>
              </button>

              <button
                type="button"
                className="receipts-option-item"
                onClick={() => handleQuickPrint(false)}
                disabled={demoMode || !token || payments.length === 0}
              >
                <span className="receipts-option-icon">
                  <FileDown size={16} aria-hidden="true" />
                </span>
                <span className="receipts-option-text">
                  <strong>Download PDF</strong>
                  <span>Download as PDF</span>
                </span>
              </button>
            </div>
          </section>

          <section className="receipts-trust-card">
            <span className="receipts-trust-badge" aria-hidden="true">
              <Check size={20} strokeWidth={3} />
            </span>
            <h3>Secure &amp; Reliable Receipts</h3>
            <p>All receipts are digitally recorded and can be verified at any time.</p>
            <Landmark className="receipts-trust-watermark" aria-hidden="true" />
          </section>
        </aside>
      </section>

      {viewingReceipt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Receipt details"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setViewingReceipt(null);
            }
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 50,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '34rem',
              backgroundColor: '#ffffff',
              borderRadius: '1rem',
              border: '1px solid #e2e8f0',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
              padding: '1.5rem',
              display: 'grid',
              gap: '1rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
              <div>
                <p className="eyebrow" style={{ marginBottom: 4 }}>PAYMENT RECEIPT</p>
                <h2 style={{ margin: 0, fontSize: '1.15rem', color: '#0c2348' }}>
                  {viewingReceipt.receipt?.receiptNumber ?? `PAY-${viewingReceipt.id.slice(0, 8).toUpperCase()}`}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close receipt modal"
                onClick={() => setViewingReceipt(null)}
                style={{
                  border: '1px solid #dce5f1',
                  background: '#f8fafd',
                  borderRadius: '8px',
                  width: '32px',
                  height: '32px',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                  color: '#36506d',
                }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'grid', gap: '0.65rem', fontSize: '0.88rem', color: '#24405c' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '1px solid #edf2f8' }}>
                <span>Student</span>
                <strong>{studentFullName(viewingReceipt)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '1px solid #edf2f8' }}>
                <span>Student Number</span>
                <strong>{viewingReceipt.studentFeeAccount.student.studentNumber || 'Not assigned'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '1px solid #edf2f8' }}>
                <span>Fee Structure</span>
                <strong>{viewingReceipt.studentFeeAccount.feeStructure.name}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '1px solid #edf2f8' }}>
                <span>Amount Paid</span>
                <strong>{formatMk(viewingReceipt.amount)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '1px solid #edf2f8' }}>
                <span>Payment Method</span>
                <strong>{paymentMethodLabels[viewingReceipt.method] ?? viewingReceipt.method}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '1px solid #edf2f8' }}>
                <span>Payment Date</span>
                <strong>{formatDate(viewingReceipt.paidAt)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Reference</span>
                <strong>{viewingReceipt.reference || 'Not provided'}</strong>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
              <button
                type="button"
                className="fee-header-button fee-header-secondary"
                onClick={() => openPrintableReceipt(viewingReceipt, false)}
              >
                <FileDown size={14} aria-hidden="true" />
                Download PDF
              </button>
              <button
                type="button"
                className="fee-header-button fee-header-primary"
                onClick={() => openPrintableReceipt(viewingReceipt, true)}
              >
                <Printer size={14} aria-hidden="true" />
                Print Receipt
              </button>
            </div>
          </div>
        </div>
      )}

      {issueModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Issue Payment Receipt"
          className="finance-modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget && !savingReceipt) {
              setIssueModalOpen(false);
            }
          }}
        >
          <form className="finance-modal-card" onSubmit={handleIssueReceipt}>
            <div className="finance-modal-header">
              <div>
                <p className="eyebrow">FINANCIAL OPERATIONS</p>
                <h2>Issue Payment Receipt</h2>
                <p className="finance-modal-subtitle">
                  Record a fee payment and immediately issue a printable receipt.
                </p>
              </div>
              <button
                type="button"
                className="finance-modal-close"
                aria-label="Close issue receipt modal"
                disabled={savingReceipt}
                onClick={() => setIssueModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="finance-modal-body">
              <label className="flow-field">
                <span>Student Fee Account</span>
                <select
                  required
                  value={selectedAccountId}
                  onChange={(event) => {
                    const nextId = event.target.value;
                    setSelectedAccountId(nextId);
                    const found = accounts.find((item) => item.id === nextId);
                    if (found && Number(found.balance) > 0) {
                      setAmount(String(Number(found.balance)));
                    }
                  }}
                >
                  <option value="">Select student fee account…</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {accountStudentName(account)} · {account.feeStructure.name} · Bal: {formatMk(account.balance)}
                    </option>
                  ))}
                </select>
              </label>

              <div className="finance-modal-grid-2">
                <label className="flow-field">
                  <span>Amount (MK)</span>
                  <input
                    required
                    type="number"
                    min="1"
                    step="0.01"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    placeholder="0.00"
                  />
                </label>

                <label className="flow-field">
                  <span>Payment Method</span>
                  <select
                    value={method}
                    onChange={(event) => setMethod(event.target.value as FeePaymentMethod)}
                  >
                    {Object.entries(paymentMethodLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="finance-modal-grid-2">
                <label className="flow-field">
                  <span>Reference</span>
                  <input
                    type="text"
                    value={reference}
                    onChange={(event) => setReference(event.target.value)}
                    placeholder="Bank slip or transaction ID"
                  />
                </label>

                <label className="flow-field">
                  <span>Payment Date</span>
                  <input
                    type="datetime-local"
                    value={paidAt}
                    onChange={(event) => setPaidAt(event.target.value)}
                  />
                </label>
              </div>

              <label className="flow-field">
                <span>Notes (optional)</span>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Additional receipt notes"
                />
              </label>
            </div>

            <div className="finance-modal-footer">
              <button
                type="button"
                className="fee-header-button fee-header-secondary"
                disabled={savingReceipt}
                onClick={() => setIssueModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="fee-header-button fee-header-primary"
                disabled={savingReceipt}
              >
                <Printer size={14} aria-hidden="true" />
                {savingReceipt ? 'Issuing Receipt…' : 'Issue Receipt'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
