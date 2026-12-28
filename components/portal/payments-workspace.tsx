'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  CreditCard,
  Download,
  Eye,
  FileText,
  Filter,
  GraduationCap,
  Landmark,
  MoreVertical,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Table2,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { type PrintableReceiptInput } from '@/lib/receipt-print';
import { ReceiptPreviewModal } from '@/components/portal/receipt-preview-modal';
import {
  listAcademicPeriods,
  listFeeAccounts,
  listFeePayments,
  recordFeePayment,
  type AcademicPeriodRecord,
  type FeeAccountRecord,
  type FeePaymentListRecord,
  type FeePaymentMethod,
  type FeePaymentStatus,
} from '@/lib/api';
import { downloadArchiveFile } from '@/lib/archive-api';
import {
  listRequisitionPayments,
  type RequisitionCategory,
  type RequisitionPaymentRegisterRecord,
} from '@/lib/requisitions-api';

type DateRangeFilter = 'ALL' | '30D' | '7D' | '90D' | 'MONTH';

interface UnifiedPaymentRow {
  id: string;
  kind: 'fee' | 'requisition';
  receiptNumber: string;
  partyName: string;
  programOrCategory: string;
  amount: number;
  method: FeePaymentMethod;
  status: FeePaymentStatus;
  paidAt: string;
  academicPeriodId: string | null;
  reference: string | null;
  notes: string | null;
  feePayment?: FeePaymentListRecord;
  requisitionPayment?: RequisitionPaymentRegisterRecord;
}

const paymentMethodLabels: Record<FeePaymentMethod, string> = {
  CASH: 'Cash',
  BANK_TRANSFER: 'Bank Transfer',
  AIRTEL_MONEY: 'Airtel Money',
  TNM_MPAMBA: 'TNM Mpamba',
  OTHER: 'Other',
};

const requisitionCategoryLabels: Record<RequisitionCategory, string> = {
  GOODS: 'Goods & Supplies',
  SERVICES: 'Services',
  TRAVEL: 'Travel',
  REIMBURSEMENT: 'Reimbursement',
  UTILITIES: 'Utilities',
  POLICY_CHANGE: 'Policy Change',
  ACADEMIC: 'Academic',
  COMMUNICATION: 'Communication',
  OTHER: 'Other',
};

function formatMk(value: number) {
  return `MK ${value.toLocaleString('en-US', {
    maximumFractionDigits: 0,
  })}`;
}

function formatAmountCell(value: number) {
  const hasDecimals = Math.round(value * 100) % 100 !== 0;
  return value.toLocaleString('en-US', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  });
}

function formatPaymentDateTime(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  const datePart = parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timePart = parsed.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${datePart}, ${timePart}`;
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

function accountStudentName(account: FeeAccountRecord) {
  const user = account.student.user;
  return [user.firstName, user.middleName, user.surname].filter(Boolean).join(' ') || 'Unknown Student';
}

function buildFeeReceiptInput(payment: FeePaymentListRecord): PrintableReceiptInput {
  const receiptNo = payment.receipt?.receiptNumber ?? `PAY-${payment.id.slice(0, 8).toUpperCase()}`;
  const student = payment.studentFeeAccount.student.user;
  const studentName = [student.firstName, student.middleName, student.surname].filter(Boolean).join(' ');

  return {
    receiptNumber: receiptNo,
    subtitle: 'Official Fee Payment Receipt',
    amountLabel: 'Amount Received',
    amountValue: formatMk(Number(payment.amount)),
    status: payment.status,
    rows: [
      { label: 'Student', value: studentName },
      { label: 'Student number', value: payment.studentFeeAccount.student.studentNumber ?? 'Not assigned' },
      { label: 'Fee structure', value: payment.studentFeeAccount.feeStructure.name },
      { label: 'Payment method', value: paymentMethodLabels[payment.method] ?? payment.method },
      { label: 'Payment date', value: formatPaymentDateTime(payment.paidAt) },
      { label: 'Reference', value: payment.reference ?? 'Not provided' },
    ],
  };
}

function methodBadgeMeta(method: FeePaymentMethod) {
  switch (method) {
    case 'AIRTEL_MONEY':
      return { className: 'is-airtel', short: 'A' };
    case 'TNM_MPAMBA':
      return { className: 'is-mpamba', short: 'T' };
    case 'BANK_TRANSFER':
      return { className: 'is-bank', short: 'B' };
    case 'CASH':
      return { className: 'is-cash', short: 'C' };
    default:
      return { className: 'is-other', short: 'O' };
  }
}

export function PaymentsWorkspace() {
  const { token, demoMode } = useAuth();
  const [feePayments, setFeePayments] = useState<FeePaymentListRecord[]>([]);
  const [requisitionPayments, setRequisitionPayments] = useState<RequisitionPaymentRegisterRecord[]>([]);
  const [accounts, setAccounts] = useState<FeeAccountRecord[]>([]);
  const [academicPeriods, setAcademicPeriods] = useState<AcademicPeriodRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Staged filter inputs
  const [draftDateRange, setDraftDateRange] = useState<DateRangeFilter>('ALL');
  const [draftMethod, setDraftMethod] = useState<'ALL' | FeePaymentMethod>('ALL');
  const [draftStatus, setDraftStatus] = useState<'ALL' | FeePaymentStatus>('ALL');
  const [draftPeriodId, setDraftPeriodId] = useState<string>('ALL');

  // Applied filters
  const [appliedDateRange, setAppliedDateRange] = useState<DateRangeFilter>('ALL');
  const [appliedMethod, setAppliedMethod] = useState<'ALL' | FeePaymentMethod>('ALL');
  const [appliedStatus, setAppliedStatus] = useState<'ALL' | FeePaymentStatus>('ALL');
  const [appliedPeriodId, setAppliedPeriodId] = useState<string>('ALL');

  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [viewingPayment, setViewingPayment] = useState<UnifiedPaymentRow | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<PrintableReceiptInput | null>(null);
  const [recordModalOpen, setRecordModalOpen] = useState(false);

  // Record Payment form state
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<FeePaymentMethod>('AIRTEL_MONEY');
  const [reference, setReference] = useState('');
  const [paidAt, setPaidAt] = useState(dateTimeInputValue);
  const [notes, setNotes] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);

  const loadData = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const [feeRows, reqRows, accountRows, periodRows] = await Promise.all([
        listFeePayments(),
        listRequisitionPayments(),
        listFeeAccounts(),
        listAcademicPeriods(),
      ]);
      setFeePayments(feeRows);
      setRequisitionPayments(reqRows);
      setAccounts(accountRows);
      setAcademicPeriods(periodRows);
      setSelectedAccountId((current) => {
        if (current && accountRows.some((item) => item.id === current)) return current;
        const firstOpen = accountRows.find((item) => Number(item.balance) > 0);
        return firstOpen?.id ?? accountRows[0]?.id ?? '';
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load payments.');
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

  useEffect(() => {
    if (!openMenuId) return;
    const handleOutside = () => setOpenMenuId(null);
    window.addEventListener('click', handleOutside);
    return () => window.removeEventListener('click', handleOutside);
  }, [openMenuId]);

  const allRows: UnifiedPaymentRow[] = useMemo(() => {
    const feeRows: UnifiedPaymentRow[] = feePayments.map((payment) => {
      const student = payment.studentFeeAccount.student;
      const name = [student.user.firstName, student.user.middleName, student.user.surname]
        .filter(Boolean)
        .join(' ') || 'Unknown Student';
      return {
        id: `fee-${payment.id}`,
        kind: 'fee',
        receiptNumber: payment.receipt?.receiptNumber ?? `PAY-${payment.id.slice(0, 8).toUpperCase()}`,
        partyName: name,
        programOrCategory: student.program || payment.studentFeeAccount.feeStructure.name,
        amount: Number(payment.amount || 0),
        method: payment.method,
        status: payment.status,
        paidAt: payment.paidAt,
        academicPeriodId: payment.studentFeeAccount.feeStructure.academicPeriodId,
        reference: payment.reference,
        notes: payment.notes,
        feePayment: payment,
      };
    });

    const reqRows: UnifiedPaymentRow[] = requisitionPayments.map((payment) => ({
      id: `req-${payment.id}`,
      kind: 'requisition',
      receiptNumber: payment.requisition.requestNumber,
      partyName:
        payment.requisition.beneficiaryName ||
        [payment.requisition.requestedBy.firstName, payment.requisition.requestedBy.surname].join(' '),
      programOrCategory: `Requisition · ${requisitionCategoryLabels[payment.requisition.category] ?? payment.requisition.category}`,
      amount: Number(payment.amount || 0),
      method: payment.method,
      status: 'CONFIRMED',
      paidAt: payment.paidAt,
      academicPeriodId: null,
      reference: payment.reference,
      notes: payment.notes,
      requisitionPayment: payment,
    }));

    return [...feeRows, ...reqRows].sort(
      (left, right) => Date.parse(right.paidAt) - Date.parse(left.paidAt),
    );
  }, [feePayments, requisitionPayments]);

  const metrics = useMemo(() => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    const prevMonthDate = new Date(currentYear, currentMonth - 1, 1);
    const prevMonth = prevMonthDate.getMonth();
    const prevYear = prevMonthDate.getFullYear();

    let totalAmount = 0;
    let confirmedAmount = 0;
    let pendingAmount = 0;
    let receiptCount = 0;

    let thisMonthTotal = 0;
    let lastMonthTotal = 0;
    let thisMonthConfirmed = 0;
    let lastMonthConfirmed = 0;
    let thisMonthPending = 0;
    let lastMonthPending = 0;
    let thisMonthReceipts = 0;
    let lastMonthReceipts = 0;

    for (const row of allRows) {
      if (row.status !== 'REVERSED') {
        totalAmount += row.amount;
      }
      if (row.status === 'CONFIRMED') {
        confirmedAmount += row.amount;
      } else if (row.status === 'PENDING') {
        pendingAmount += row.amount;
      }
      const hasReceipt =
        row.kind === 'fee' ? Boolean(row.feePayment?.receipt) : Boolean(row.requisitionPayment?.receiptOriginalName);
      if (hasReceipt) {
        receiptCount += 1;
      }

      const paidDate = new Date(row.paidAt);
      if (Number.isNaN(paidDate.getTime())) continue;
      const isThisMonth = paidDate.getFullYear() === currentYear && paidDate.getMonth() === currentMonth;
      const isLastMonth = paidDate.getFullYear() === prevYear && paidDate.getMonth() === prevMonth;

      if (isThisMonth) {
        if (row.status !== 'REVERSED') thisMonthTotal += row.amount;
        if (row.status === 'CONFIRMED') thisMonthConfirmed += row.amount;
        if (row.status === 'PENDING') thisMonthPending += row.amount;
        if (hasReceipt) thisMonthReceipts += 1;
      } else if (isLastMonth) {
        if (row.status !== 'REVERSED') lastMonthTotal += row.amount;
        if (row.status === 'CONFIRMED') lastMonthConfirmed += row.amount;
        if (row.status === 'PENDING') lastMonthPending += row.amount;
        if (hasReceipt) lastMonthReceipts += 1;
      }
    }

    const pct = (current: number, previous: number) => {
      if (previous > 0) return Math.round(((current - previous) / previous) * 100);
      return current > 0 ? 100 : 0;
    };

    return {
      totalAmount,
      confirmedAmount,
      pendingAmount,
      receiptCount,
      totalTrend: pct(thisMonthTotal, lastMonthTotal),
      confirmedTrend: pct(thisMonthConfirmed, lastMonthConfirmed),
      pendingTrend: pct(thisMonthPending, lastMonthPending),
      receiptTrend: pct(thisMonthReceipts, lastMonthReceipts),
    };
  }, [allRows]);

  const filteredRows = useMemo(() => {
    const now = Date.now();
    const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();

    return allRows.filter((row) => {
      if (appliedMethod !== 'ALL' && row.method !== appliedMethod) return false;
      if (appliedStatus !== 'ALL' && row.status !== appliedStatus) return false;
      if (appliedPeriodId !== 'ALL' && row.academicPeriodId !== appliedPeriodId) return false;

      if (appliedDateRange !== 'ALL') {
        const paidTime = Date.parse(row.paidAt);
        if (Number.isNaN(paidTime)) return false;
        if (appliedDateRange === 'MONTH') {
          if (paidTime < startOfMonth) return false;
        } else {
          const days = appliedDateRange === '7D' ? 7 : appliedDateRange === '30D' ? 30 : 90;
          if (now - paidTime > days * 86_400_000) return false;
        }
      }

      return true;
    });
  }, [allRows, appliedDateRange, appliedMethod, appliedPeriodId, appliedStatus]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginatedRows = filteredRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const pageNumbers = useMemo(() => {
    const maxButtons = 5;
    const start = Math.max(1, Math.min(currentPage - 2, totalPages - maxButtons + 1));
    const end = Math.min(totalPages, start + maxButtons - 1);
    const items: number[] = [];
    for (let i = start; i <= end; i += 1) {
      items.push(i);
    }
    return items;
  }, [currentPage, totalPages]);

  function applyFilters() {
    setAppliedDateRange(draftDateRange);
    setAppliedMethod(draftMethod);
    setAppliedStatus(draftStatus);
    setAppliedPeriodId(draftPeriodId);
    setPage(1);
  }

  function resetFilters() {
    setDraftDateRange('ALL');
    setDraftMethod('ALL');
    setDraftStatus('ALL');
    setDraftPeriodId('ALL');
    setAppliedDateRange('ALL');
    setAppliedMethod('ALL');
    setAppliedStatus('ALL');
    setAppliedPeriodId('ALL');
    setPage(1);
  }

  function exportCsv() {
    if (filteredRows.length === 0) return;
    const headers = ['Receipt No.', 'Student / Party', 'Program / Category', 'Amount (MK)', 'Method', 'Status', 'Date'];
    const csvRows = filteredRows.map((row) => [
      row.receiptNumber,
      row.partyName,
      row.programOrCategory,
      String(row.amount),
      paymentMethodLabels[row.method] ?? row.method,
      row.status,
      formatPaymentDateTime(row.paidAt),
    ]);
    const csvContent = [headers, ...csvRows]
      .map((line) => line.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `hosom-payments-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function openRecordModal() {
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
    setMethod('AIRTEL_MONEY');
    setReference('');
    setPaidAt(dateTimeInputValue());
    setNotes('');
    setRecordModalOpen(true);
  }

  async function handleRecordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedAccountId) {
      setError('Select a student fee account before recording a payment.');
      return;
    }
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a valid payment amount greater than zero.');
      return;
    }

    setSavingPayment(true);
    setError('');
    try {
      const result = await recordFeePayment(selectedAccountId, {
        amount: parsedAmount,
        method,
        reference: reference.trim() || null,
        paidAt: paidAt ? new Date(paidAt).toISOString() : undefined,
        notes: notes.trim() || null,
      });
      setRecordModalOpen(false);
      setNotice(`Payment recorded and receipt ${result.receipt.receiptNumber} issued.`);
      await loadData();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to record payment.');
    } finally {
      setSavingPayment(false);
    }
  }

  async function handleDownloadRequisitionReceipt(payment: RequisitionPaymentRegisterRecord) {
    if (!payment.receiptOriginalName) return;
    setError('');
    try {
      await downloadArchiveFile('receipt', payment.id, payment.receiptOriginalName);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to download receipt.');
    }
  }

  const startIndex = filteredRows.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endIndex = Math.min(currentPage * pageSize, filteredRows.length);

  return (
    <div className="workflow-page fee-accounts-dashboard">
      <header className="fee-accounts-header">
        <div className="fee-accounts-title">
          <span className="fee-accounts-title-icon">
            <CreditCard aria-hidden="true" />
          </span>
          <div>
            <h1>Payments</h1>
            <p>Manage and track all student and institutional payments</p>
          </div>
        </div>

        <div className="fee-accounts-header-actions">
          <button
            type="button"
            className="fee-header-button fee-header-primary receipts-issue-btn"
            onClick={openRecordModal}
            disabled={demoMode || !token || loading || accounts.length === 0}
          >
            <Plus size={15} aria-hidden="true" />
            Record Payment
          </button>
        </div>
      </header>

      {(demoMode || !token) && (
        <p className="flow-hint" role="status">
          Sign in to view live student and institutional payment records.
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

      <section className="fee-account-metrics" aria-label="Payments summary">
        <article className="fee-account-metric fee-metric-blue">
          <span>
            <Coins aria-hidden="true" />
          </span>
          <div>
            <small>Total Payments</small>
            <strong>{loading ? '…' : formatMk(metrics.totalAmount)}</strong>
            <em className={`receipts-metric-trend ${metrics.totalTrend >= 0 ? 'is-positive' : ''}`}>
              {metrics.totalTrend >= 0 ? <ArrowUp size={10} aria-hidden="true" /> : <ArrowDown size={10} aria-hidden="true" />}
              {Math.abs(metrics.totalTrend)}% from last month
            </em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-green">
          <span>
            <CheckCircle2 aria-hidden="true" />
          </span>
          <div>
            <small>Confirmed</small>
            <strong>{loading ? '…' : formatMk(metrics.confirmedAmount)}</strong>
            <em className={`receipts-metric-trend ${metrics.confirmedTrend >= 0 ? 'is-positive' : ''}`}>
              {metrics.confirmedTrend >= 0 ? <ArrowUp size={10} aria-hidden="true" /> : <ArrowDown size={10} aria-hidden="true" />}
              {Math.abs(metrics.confirmedTrend)}% from last month
            </em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-orange">
          <span>
            <Clock aria-hidden="true" />
          </span>
          <div>
            <small>Pending</small>
            <strong>{loading ? '…' : formatMk(metrics.pendingAmount)}</strong>
            <em className="receipts-metric-trend">
              {metrics.pendingTrend >= 0 ? <ArrowUp size={10} aria-hidden="true" /> : <ArrowDown size={10} aria-hidden="true" />}
              {Math.abs(metrics.pendingTrend)}% from last month
            </em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-purple">
          <span>
            <FileText aria-hidden="true" />
          </span>
          <div>
            <small>Total Receipts</small>
            <strong>{loading ? '…' : metrics.receiptCount.toLocaleString('en-US')}</strong>
            <em className={`receipts-metric-trend ${metrics.receiptTrend >= 0 ? 'is-positive' : ''}`}>
              {metrics.receiptTrend >= 0 ? <ArrowUp size={10} aria-hidden="true" /> : <ArrowDown size={10} aria-hidden="true" />}
              {Math.abs(metrics.receiptTrend)}% from last month
            </em>
          </div>
        </article>
      </section>

      <section className="fee-account-panel payments-filter-panel" aria-label="Search and filter payments">
        <h2 className="payments-filter-heading">
          <Filter aria-hidden="true" />
          Search &amp; Filter
        </h2>

        <div className="payments-filter-grid">
          <label className="payments-filter-field">
            <span>Date Range</span>
            <div className="payments-select-wrap">
              <CalendarDays aria-hidden="true" />
              <select
                aria-label="Filter by date range"
                value={draftDateRange}
                onChange={(event) => setDraftDateRange(event.target.value as DateRangeFilter)}
              >
                <option value="ALL">All Dates</option>
                <option value="30D">Last 30 days</option>
                <option value="7D">Last 7 days</option>
                <option value="90D">Last 90 days</option>
                <option value="MONTH">This month</option>
              </select>
            </div>
          </label>

          <label className="payments-filter-field">
            <span>Payment Method</span>
            <div className="payments-select-wrap">
              <CreditCard aria-hidden="true" />
              <select
                aria-label="Filter by payment method"
                value={draftMethod}
                onChange={(event) => setDraftMethod(event.target.value as 'ALL' | FeePaymentMethod)}
              >
                <option value="ALL">All Methods</option>
                {Object.entries(paymentMethodLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </label>

          <label className="payments-filter-field">
            <span>Status</span>
            <div className="payments-select-wrap">
              <CheckCircle2 aria-hidden="true" />
              <select
                aria-label="Filter by payment status"
                value={draftStatus}
                onChange={(event) => setDraftStatus(event.target.value as 'ALL' | FeePaymentStatus)}
              >
                <option value="ALL">All Statuses</option>
                <option value="CONFIRMED">Confirmed</option>
                <option value="PENDING">Pending</option>
                <option value="REVERSED">Reversed</option>
              </select>
            </div>
          </label>

          <label className="payments-filter-field">
            <span>Academic Period</span>
            <div className="payments-select-wrap">
              <GraduationCap aria-hidden="true" />
              <select
                aria-label="Filter by academic period"
                value={draftPeriodId}
                onChange={(event) => setDraftPeriodId(event.target.value)}
              >
                <option value="ALL">All Periods</option>
                {academicPeriods.map((period) => (
                  <option key={period.id} value={period.id}>
                    {period.name}
                  </option>
                ))}
              </select>
            </div>
          </label>

          <div className="payments-filter-actions">
            <button
              type="button"
              className="fee-header-button fee-header-primary"
              onClick={applyFilters}
            >
              <Search size={14} aria-hidden="true" />
              Search
            </button>
            <button
              type="button"
              className="fee-header-button fee-header-secondary"
              onClick={resetFilters}
            >
              <RotateCcw size={14} aria-hidden="true" />
              Reset
            </button>
          </div>
        </div>
      </section>

      <section className="fee-account-panel" aria-label="Recent payments">
        <div className="fee-account-panel-heading">
          <div>
            <h2>
              <Table2 aria-hidden="true" />
              Recent Payments
            </h2>
          </div>

          <button
            type="button"
            className="fee-header-button fee-header-secondary"
            onClick={exportCsv}
            disabled={loading || filteredRows.length === 0}
          >
            <Download size={14} aria-hidden="true" />
            Export Report
          </button>
        </div>

        <div className="receipts-table-wrap">
          <table className="payments-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Receipt No.</th>
                <th>Student</th>
                <th>Program</th>
                <th>Amount (MK)</th>
                <th>Method</th>
                <th>Status</th>
                <th>Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="fee-table-empty">
                    Loading payments…
                  </td>
                </tr>
              ) : paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="fee-table-empty">
                    {allRows.length === 0
                      ? 'No payments have been recorded yet.'
                      : 'No payments match the selected filters.'}
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row, index) => {
                  const methodBadge = methodBadgeMeta(row.method);
                  const statusClass =
                    row.status === 'CONFIRMED'
                      ? 'is-confirmed'
                      : row.status === 'PENDING'
                        ? 'is-pending'
                        : 'is-reversed';
                  const statusLabel =
                    row.status === 'CONFIRMED'
                      ? 'Confirmed'
                      : row.status === 'PENDING'
                        ? 'Pending'
                        : 'Reversed';

                  return (
                    <tr key={row.id}>
                      <td>{(currentPage - 1) * pageSize + index + 1}</td>
                      <td className="receipts-number-cell">{row.receiptNumber}</td>
                      <td>{row.partyName}</td>
                      <td>{row.programOrCategory}</td>
                      <td className="receipts-amount-cell">{formatAmountCell(row.amount)}</td>
                      <td>
                        <span className="payments-method-badge">
                          <span className={`payments-method-dot ${methodBadge.className}`} aria-hidden="true">
                            {row.method === 'BANK_TRANSFER' ? <Landmark size={11} /> : methodBadge.short}
                          </span>
                          {paymentMethodLabels[row.method] ?? row.method}
                        </span>
                      </td>
                      <td>
                        <span className={`payments-status-pill ${statusClass}`}>
                          {row.status === 'CONFIRMED' ? (
                            <CheckCircle2 size={12} aria-hidden="true" />
                          ) : row.status === 'PENDING' ? (
                            <Clock size={12} aria-hidden="true" />
                          ) : (
                            <XCircle size={12} aria-hidden="true" />
                          )}
                          {statusLabel}
                        </span>
                      </td>
                      <td>{formatPaymentDateTime(row.paidAt)}</td>
                      <td>
                        <div className="payments-action-cell">
                          <button
                            type="button"
                            className="payments-kebab-btn"
                            aria-label={`Actions for ${row.receiptNumber}`}
                            aria-expanded={openMenuId === row.id}
                            onClick={(event) => {
                              event.stopPropagation();
                              setOpenMenuId((current) => (current === row.id ? null : row.id));
                            }}
                          >
                            <MoreVertical size={14} aria-hidden="true" />
                          </button>

                          {openMenuId === row.id && (
                            <div
                              className="payments-action-menu"
                              role="menu"
                              onClick={(event) => event.stopPropagation()}
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setViewingPayment(row);
                                }}
                              >
                                <Eye size={13} aria-hidden="true" />
                                View Details
                              </button>

                              {row.kind === 'fee' && row.feePayment?.receipt && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    if (row.feePayment) setPreviewReceipt(buildFeeReceiptInput(row.feePayment));
                                  }}
                                >
                                  <Printer size={13} aria-hidden="true" />
                                  Print Receipt
                                </button>
                              )}

                              {row.kind === 'requisition' && row.requisitionPayment?.receiptOriginalName && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    if (row.requisitionPayment) {
                                      void handleDownloadRequisitionReceipt(row.requisitionPayment);
                                    }
                                  }}
                                >
                                  <Download size={13} aria-hidden="true" />
                                  Download Receipt
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="payments-pagination-footer">
          <span>
            Showing {startIndex}–{endIndex} of {filteredRows.length.toLocaleString('en-US')} payments
          </span>

          <div className="payments-pagination-controls">
            <button
              type="button"
              className="payments-page-btn"
              disabled={currentPage <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              <ChevronLeft size={13} aria-hidden="true" />
              Previous
            </button>

            {pageNumbers.map((num) => (
              <button
                key={num}
                type="button"
                className={`payments-page-btn ${num === currentPage ? 'active' : ''}`}
                onClick={() => setPage(num)}
              >
                {num}
              </button>
            ))}

            <button
              type="button"
              className="payments-page-btn"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
            >
              Next
              <ChevronRight size={13} aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {viewingPayment && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Payment details"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setViewingPayment(null);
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
                <p className="eyebrow" style={{ marginBottom: 4 }}>
                  {viewingPayment.kind === 'fee' ? 'STUDENT FEE PAYMENT' : 'INSTITUTIONAL PAYMENT'}
                </p>
                <h2 style={{ margin: 0, fontSize: '1.15rem', color: '#0c2348' }}>
                  {viewingPayment.receiptNumber}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close payment details"
                onClick={() => setViewingPayment(null)}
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
                <span>{viewingPayment.kind === 'fee' ? 'Student' : 'Beneficiary'}</span>
                <strong>{viewingPayment.partyName}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '1px solid #edf2f8' }}>
                <span>{viewingPayment.kind === 'fee' ? 'Program / Fee' : 'Category'}</span>
                <strong>{viewingPayment.programOrCategory}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '1px solid #edf2f8' }}>
                <span>Amount</span>
                <strong>{formatMk(viewingPayment.amount)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '1px solid #edf2f8' }}>
                <span>Method</span>
                <strong>{paymentMethodLabels[viewingPayment.method] ?? viewingPayment.method}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '1px solid #edf2f8' }}>
                <span>Date</span>
                <strong>{formatPaymentDateTime(viewingPayment.paidAt)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Reference</span>
                <strong>{viewingPayment.reference || 'Not provided'}</strong>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              {viewingPayment.kind === 'fee' && viewingPayment.feePayment?.receipt && (
                <button
                  type="button"
                  className="fee-header-button fee-header-primary"
                  onClick={() => viewingPayment.feePayment && setPreviewReceipt(buildFeeReceiptInput(viewingPayment.feePayment))}
                >
                  <Printer size={14} aria-hidden="true" />
                  Print Receipt
                </button>
              )}
              {viewingPayment.kind === 'requisition' && viewingPayment.requisitionPayment?.receiptOriginalName && (
                <button
                  type="button"
                  className="fee-header-button fee-header-primary"
                  onClick={() =>
                    viewingPayment.requisitionPayment &&
                    void handleDownloadRequisitionReceipt(viewingPayment.requisitionPayment)
                  }
                >
                  <Download size={14} aria-hidden="true" />
                  Download Receipt
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {recordModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Record Payment"
          className="finance-modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget && !savingPayment) {
              setRecordModalOpen(false);
            }
          }}
        >
          <form className="finance-modal-card" onSubmit={handleRecordPayment}>
            <div className="finance-modal-header">
              <div>
                <p className="eyebrow">FINANCIAL OPERATIONS</p>
                <h2>Record Payment</h2>
                <p className="finance-modal-subtitle">
                  Post a confirmed student fee payment and generate an official receipt.
                </p>
              </div>
              <button
                type="button"
                className="finance-modal-close"
                aria-label="Close record payment modal"
                disabled={savingPayment}
                onClick={() => setRecordModalOpen(false)}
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
                      {accountStudentName(account)} · {account.feeStructure.name} · Bal: {formatMk(Number(account.balance))}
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
                    placeholder="Transaction ID or slip no."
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
                  placeholder="Additional payment notes"
                />
              </label>
            </div>

            <div className="finance-modal-footer">
              <button
                type="button"
                className="fee-header-button fee-header-secondary"
                disabled={savingPayment}
                onClick={() => setRecordModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="fee-header-button fee-header-primary"
                disabled={savingPayment}
              >
                <Plus size={14} aria-hidden="true" />
                {savingPayment ? 'Recording…' : 'Record Payment'}
              </button>
            </div>
          </form>
        </div>
      )}
      <ReceiptPreviewModal receipt={previewReceipt} onClose={() => setPreviewReceipt(null)} />
    </div>
  );
}
