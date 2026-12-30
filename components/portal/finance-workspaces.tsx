'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  Clock3,
  CreditCard,
  FilePlus,
  FileText,
  List,
  Receipt,
  RefreshCw,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { portalHref } from '@/lib/demo-data';
import { downloadReceiptHtml, type PrintableReceiptInput } from '@/lib/receipt-print';
import { ReceiptPreviewModal } from '@/components/portal/receipt-preview-modal';
import {
  listFeeAccounts,
  listFeePayments,
  type FeeAccountRecord,
  type FeeAccountStatus,
  type FeeCategory,
  type FeePaymentListRecord,
  type MoneyValue,
} from '@/lib/api';
import { downloadArchiveFile } from '@/lib/archive-api';
import {
  createFinanceDocument,
  downloadFinanceDocument,
  getFinanceReport,
  listFinanceDocuments,
  listFinanceReports,
  saveFinanceReport,
  setFinanceDocumentStatus,
  type FinanceDocumentCategory,
  type FinanceDocumentRecord,
  type FinanceReportCategory,
  type FinanceReportData,
  type FinanceReportDatum,
  type FinanceReportRecord,
} from '@/lib/finance-api';
import {
  listRequisitions,
  listRequisitionPayments,
  type RequisitionCategory,
  type RequisitionPaymentRegisterRecord,
} from '@/lib/requisitions-api';

const feeCategories: { value: FeeCategory; label: string }[] = [
  { value: 'TUITION', label: 'Tuition' },
  { value: 'REGISTRATION', label: 'Registration' },
  { value: 'EXAMINATION', label: 'Examination' },
  { value: 'LIBRARY', label: 'Library' },
  { value: 'ACCOMMODATION', label: 'Accommodation' },
  { value: 'OTHER', label: 'Other' },
];

const documentCategories: { value: FinanceDocumentCategory; label: string }[] = [
  { value: 'BANK_STATEMENT', label: 'Bank statements' },
  { value: 'BUDGET', label: 'Budgets' },
  { value: 'FEE_SCHEDULE', label: 'Fee schedules' },
  { value: 'INVOICE', label: 'Invoices' },
  { value: 'PAYMENT_SUPPORT', label: 'Payment support' },
  { value: 'AUDIT', label: 'Audit records' },
  { value: 'OTHER', label: 'Other' },
];

const reportCategories: { value: FinanceReportCategory; label: string }[] = [
  { value: 'COLLECTIONS', label: 'Collections by fee category' },
  { value: 'BALANCES', label: 'Student balances' },
  { value: 'PAYMENT_METHODS', label: 'Payment methods' },
  { value: 'REQUISITIONS', label: 'Payment requisitions' },
];

const requisitionPaymentCategories: { value: RequisitionCategory; label: string }[] = [
  { value: 'GOODS', label: 'Goods & supplies' },
  { value: 'SERVICES', label: 'Services' },
  { value: 'TRAVEL', label: 'Travel' },
  { value: 'REIMBURSEMENT', label: 'Reimbursement' },
  { value: 'UTILITIES', label: 'Utilities' },
  { value: 'POLICY_CHANGE', label: 'Policy change' },
  { value: 'ACADEMIC', label: 'Academic' },
  { value: 'COMMUNICATION', label: 'Communication' },
  { value: 'OTHER', label: 'Other' },
];

type PaymentCategoryFilter = '' | `FEE:${FeeCategory}` | `REQUISITION:${RequisitionCategory}`;
type PaymentRegisterRow =
  | { kind: 'fee'; payment: FeePaymentListRecord }
  | { kind: 'requisition'; payment: RequisitionPaymentRegisterRecord };

function feeCategoryLabel(category: FeeCategory) {
  return feeCategories.find((item) => item.value === category)?.label ?? category;
}

function requisitionPaymentCategoryLabel(category: RequisitionCategory) {
  return requisitionPaymentCategories.find((item) => item.value === category)?.label ?? category;
}

function documentCategoryLabel(category: FinanceDocumentCategory) {
  return documentCategories.find((item) => item.value === category)?.label ?? category;
}

function reportCategoryLabel(category: FinanceReportCategory) {
  return reportCategories.find((item) => item.value === category)?.label ?? category;
}

function currency(value: MoneyValue | number) {
  return new Intl.NumberFormat('en-MW', {
    style: 'currency',
    currency: 'MWK',
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function displayDate(value: string) {
  return new Date(value).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

const feeAccountStatusLabels: Record<FeeAccountStatus, string> = {
  OPEN: 'Open balance',
  PAID: 'Paid',
  OVERDUE: 'Overdue',
  CLOSED: 'Closed',
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] ?? character);
}

function dateInputValue(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isWithinDateRange(value: string, from: string, to: string) {
  const date = value.slice(0, 10);
  return (!from || date >= from) && (!to || date <= to);
}

function compactCurrency(value: number) {
  return `MK ${new Intl.NumberFormat('en-MW', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)}`;
}

type DashboardRange = '6M' | '12M' | 'ALL';

export function FinanceDashboardWorkspace() {
  const { user, token, demoMode } = useAuth();
  const router = useRouter();
  const [accounts, setAccounts] = useState<FeeAccountRecord[]>([]);
  const [payments, setPayments] = useState<FeePaymentListRecord[]>([]);
  const [requisitionPayments, setRequisitionPayments] = useState<RequisitionPaymentRegisterRecord[]>([]);
  const [pendingRequisitions, setPendingRequisitions] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [academicYear, setAcademicYear] = useState('current');
  const [trendRange, setTrendRange] = useState<DashboardRange>('6M');
  const [dateFrom, setDateFrom] = useState(() => {
    const now = new Date();
    return dateInputValue(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [dateTo, setDateTo] = useState(() => dateInputValue(new Date()));

  const load = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const [nextAccounts, nextPayments, nextRequisitionPayments, requisitions] = await Promise.all([
        listFeeAccounts(),
        listFeePayments(),
        listRequisitionPayments(),
        listRequisitions({ status: 'PENDING_FINANCE', page: 1, limit: 1 }),
      ]);
      setAccounts(nextAccounts);
      setPayments(nextPayments);
      setRequisitionPayments(nextRequisitionPayments);
      setPendingRequisitions(requisitions.total);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load Finance dashboard data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token || demoMode) return;
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [demoMode, load, token]);

  const academicYears = useMemo(
    () => [...new Set(accounts.map((account) => account.feeStructure.academicPeriod.academicYear))]
      .sort((left, right) => right.localeCompare(left)),
    [accounts],
  );
  const selectedAcademicYear = academicYear === 'current'
    ? accounts.find((account) => account.feeStructure.academicPeriod.isCurrent)?.feeStructure.academicPeriod.academicYear
      ?? academicYears[0]
      ?? 'all'
    : academicYear;
  const dateRangeValid = !dateFrom || !dateTo || dateFrom <= dateTo;
  const visibleAccounts = useMemo(
    () => selectedAcademicYear === 'all'
      ? accounts
      : accounts.filter((account) => account.feeStructure.academicPeriod.academicYear === selectedAcademicYear),
    [accounts, selectedAcademicYear],
  );
  const accountsById = useMemo(
    () => new Map(accounts.map((account) => [account.id, account])),
    [accounts],
  );
  const visiblePayments = useMemo(
    () => payments.filter((payment) => {
      const account = accountsById.get(payment.studentFeeAccountId);
      const yearMatches = selectedAcademicYear === 'all'
        || account?.feeStructure.academicPeriod.academicYear === selectedAcademicYear;
      return dateRangeValid && yearMatches && isWithinDateRange(payment.paidAt, dateFrom, dateTo);
    }),
    [accountsById, dateFrom, dateRangeValid, dateTo, payments, selectedAcademicYear],
  );
  const totals = useMemo(() => ({
    balance: visibleAccounts.reduce((sum, account) => sum + Number(account.balance), 0),
    collected: visiblePayments
      .filter((payment) => payment.status === 'CONFIRMED')
      .reduce((sum, payment) => sum + Number(payment.amount), 0),
    overdueStudents: new Set(
      visibleAccounts.filter((account) => account.status === 'OVERDUE').map((account) => account.studentId),
    ).size,
    overdue: visibleAccounts.filter((account) => account.status === 'OVERDUE').length,
    open: visibleAccounts.filter((account) => account.status === 'OPEN' && Number(account.balance) > 0).length,
    unverified: visiblePayments.filter((payment) => payment.status === 'PENDING').length,
  }), [visibleAccounts, visiblePayments]);
  const confirmedTrendPayments = useMemo(
    () => payments.filter((payment) => {
      const account = accountsById.get(payment.studentFeeAccountId);
      const yearMatches = selectedAcademicYear === 'all'
        || account?.feeStructure.academicPeriod.academicYear === selectedAcademicYear;
      return payment.status === 'CONFIRMED' && yearMatches;
    }),
    [accountsById, payments, selectedAcademicYear],
  );
  const trendMonths = useMemo(() => {
    const now = new Date();
    const monthCount = trendRange === '6M' ? 6 : trendRange === '12M' ? 12 : undefined;
    const earliestPayment = confirmedTrendPayments.reduce((earliest, payment) => {
      const timestamp = new Date(payment.paidAt).getTime();
      return Number.isFinite(timestamp) ? Math.min(earliest, timestamp) : earliest;
    }, Number.POSITIVE_INFINITY);
    const start = monthCount
      ? new Date(now.getFullYear(), now.getMonth() - monthCount + 1, 1)
      : Number.isFinite(earliestPayment)
        ? new Date(new Date(earliestPayment).getFullYear(), new Date(earliestPayment).getMonth(), 1)
        : new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const monthlyAmounts = new Map<string, number>();
    confirmedTrendPayments.forEach((payment) => {
      const date = new Date(payment.paidAt);
      if (!Number.isFinite(date.getTime())) return;
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      monthlyAmounts.set(key, (monthlyAmounts.get(key) ?? 0) + Number(payment.amount));
    });
    const result: { key: string; label: string; amount: number }[] = [];
    for (let cursor = new Date(start); cursor <= new Date(now.getFullYear(), now.getMonth(), 1); cursor.setMonth(cursor.getMonth() + 1)) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
      result.push({
        key,
        label: cursor.toLocaleDateString('en-GB', { month: 'short' }),
        amount: monthlyAmounts.get(key) ?? 0,
      });
    }
    return result;
  }, [confirmedTrendPayments, trendRange]);
  const transactions = useMemo(() => {
    const feeTransactions = visiblePayments.map((payment) => {
      const student = payment.studentFeeAccount.student.user;
      return {
        id: `fee-${payment.id}`,
        party: `${student.firstName} ${student.surname}`,
        reference: payment.reference || payment.receipt?.receiptNumber || '—',
        amount: Number(payment.amount),
        date: payment.paidAt,
        status: payment.status === 'CONFIRMED' ? 'Paid' : payment.status === 'PENDING' ? 'Pending' : 'Reversed',
        statusType: payment.status.toLowerCase(),
      };
    });
    const requisitionTransactions = requisitionPayments
      .filter((payment) => dateRangeValid && isWithinDateRange(payment.paidAt, dateFrom, dateTo))
      .map((payment) => ({
        id: `requisition-${payment.id}`,
        party: payment.requisition.beneficiaryName
          || `${payment.requisition.requestedBy.firstName} ${payment.requisition.requestedBy.surname}`,
        reference: payment.requisition.requestNumber,
        amount: Number(payment.amount),
        date: payment.paidAt,
        status: 'Paid',
        statusType: 'confirmed',
      }));
    return [...feeTransactions, ...requisitionTransactions]
      .sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime())
      .slice(0, 5);
  }, [dateFrom, dateRangeValid, dateTo, requisitionPayments, visiblePayments]);
  const chartHasData = trendMonths.some((month) => month.amount > 0);
  const chartMaximum = Math.max(...trendMonths.map((month) => month.amount), 1);
  const chartPoints = trendMonths.map((month, index) => {
    const x = trendMonths.length === 1 ? 323 : 66 + index * (514 / (trendMonths.length - 1));
    const y = 182 - (month.amount / chartMaximum) * 142;
    return { ...month, x, y };
  });
  const chartLine = chartPoints.length > 1
    ? `M ${chartPoints[0].x} ${chartPoints[0].y} ${chartPoints.slice(1).map((point, index) => {
      const previous = chartPoints[index];
      const midpoint = (previous.x + point.x) / 2;
      return `C ${midpoint} ${previous.y} ${midpoint} ${point.y} ${point.x} ${point.y}`;
    }).join(' ')}`
    : '';
  const chartArea = chartLine
    ? `${chartLine} L ${chartPoints[chartPoints.length - 1].x} 182 L ${chartPoints[0].x} 182 Z`
    : '';
  const attentionItems = [
    { label: `${totals.overdueStudents} students have overdue fees`, count: totals.overdueStudents, section: 'Balances', icon: AlertTriangle, tone: 'danger' },
    { label: `${pendingRequisitions} pending requisitions`, count: pendingRequisitions, section: 'Requisition', icon: Clock3, tone: 'warning' },
    { label: `${totals.unverified} unverified payments`, count: totals.unverified, section: 'Payments', icon: CreditCard, tone: 'info' },
    { label: `${totals.open} accounts require follow-up`, count: totals.open, section: 'Balances', icon: FileText, tone: 'purple' },
  ].filter((item) => item.count > 0);
  const goToSection = (section: string) => router.push(portalHref('finance', section));

  return (
    <main className="connected-workspace finance-dashboard">
      <header className="finance-dashboard-header">
        <div className="finance-dashboard-title">
          <div className="finance-dashboard-title-icon"><BarChart3 aria-hidden="true" /></div>
          <div>
            <p className="eyebrow">FINANCE · LIVE OVERVIEW</p>
            <h1>Finance Dashboard</h1>
            <p>Welcome back, {user?.firstName || 'Finance team'}! Here&apos;s an overview of the financial activities.</p>
          </div>
        </div>
        <div className="finance-dashboard-controls">
          <label><span>Academic year</span>
            <select
              value={selectedAcademicYear}
              onChange={(event) => setAcademicYear(event.target.value)}
              aria-label="Filter by academic year"
            >
              <option value="all">All academic years</option>
              {academicYears.map((year) => <option value={year} key={year}>{year}</option>)}
            </select>
          </label>
          <label><span>From</span><input aria-label="From date" type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /></label>
          <label><span>To</span><input aria-label="To date" type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /></label>
          <button className="connected-primary finance-dashboard-refresh" type="button" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={15} aria-hidden="true" /> {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </header>
      {demoMode || !token ? (
        <div className="connected-notice">Sign in to view live Finance records. No sample figures are shown.</div>
      ) : (
        <>
          {error && <div className="connected-error" role="alert">{error}</div>}
          {!dateRangeValid && <div className="connected-error" role="alert">The start date must be on or before the end date.</div>}
          {loading ? (
            <div className="connected-panel connected-empty">Loading Finance records…</div>
          ) : (
            <>
              <section className="finance-dashboard-metrics" aria-label="Finance summary">
                <article className="finance-dashboard-metric metric-blue">
                  <span className="finance-metric-icon"><Users aria-hidden="true" /></span>
                  <div><span>Fee Accounts</span><strong>{visibleAccounts.length.toLocaleString()}</strong><small>Student fee accounts</small></div>
                </article>
                <article className="finance-dashboard-metric metric-green">
                  <span className="finance-metric-icon"><Wallet aria-hidden="true" /></span>
                  <div><span>Total Collected</span><strong>{currency(totals.collected)}</strong><small>Confirmed payments in selected dates</small></div>
                </article>
                <article className="finance-dashboard-metric metric-orange">
                  <span className="finance-metric-icon"><Clock3 aria-hidden="true" /></span>
                  <div><span>Outstanding Fees</span><strong>{currency(totals.balance)}</strong><small>{totals.overdue} overdue accounts</small></div>
                </article>
                <article className="finance-dashboard-metric metric-purple">
                  <span className="finance-metric-icon"><FileText aria-hidden="true" /></span>
                  <div><span>Pending Requisitions</span><strong>{pendingRequisitions.toLocaleString()}</strong><small>Awaiting Finance review</small></div>
                </article>
              </section>

              <section className="finance-dashboard-main-grid">
                <article className="finance-dashboard-card finance-trend-card">
                  <div className="finance-dashboard-card-heading">
                    <div><h2><BarChart3 aria-hidden="true" /> Fee Collection Trend</h2><p>Confirmed student payments by month</p></div>
                    <div className="finance-trend-ranges" role="group" aria-label="Chart range">
                      {(['6M', '12M', 'ALL'] as DashboardRange[]).map((range) => (
                        <button
                          type="button"
                          key={range}
                          className={trendRange === range ? 'active' : ''}
                          aria-pressed={trendRange === range}
                          onClick={() => setTrendRange(range)}
                        >{range}</button>
                      ))}
                    </div>
                  </div>
                  {chartHasData ? (
                    <div className="finance-trend-chart">
                      <svg viewBox="0 0 600 220" role="img" aria-label={`Fee collection trend, ${trendRange.toLowerCase()} range`}>
                        <defs><linearGradient id="finance-chart-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#2c75dc" stopOpacity=".22" /><stop offset="100%" stopColor="#2c75dc" stopOpacity="0" /></linearGradient></defs>
                        {[0, 1, 2, 3, 4].map((tick) => {
                          const y = 40 + tick * 35.5;
                          return <g key={tick}><line x1="66" x2="580" y1={y} y2={y} /><text x="58" y={y + 4} textAnchor="end">{compactCurrency(chartMaximum * (1 - tick / 4))}</text></g>;
                        })}
                        {chartPoints.length > 1 && <path className="finance-trend-area" d={chartArea} />}
                        {chartPoints.length > 1 && <path className="finance-trend-line" d={chartLine} />}
                        {chartPoints.map((point) => <g key={point.key}><circle cx={point.x} cy={point.y} r="4" /><text className="finance-trend-month" x={point.x} y="211" textAnchor="middle">{point.label}</text></g>)}
                      </svg>
                    </div>
                  ) : (
                    <div className="finance-dashboard-empty"><BarChart3 aria-hidden="true" /><p>No confirmed fee payments in this range yet.</p></div>
                  )}
                  {visibleAccounts.length === 0 && <p className="finance-dashboard-footnote">No fee accounts are available for this academic year.</p>}
                </article>

                <article className="finance-dashboard-card finance-transactions-card">
                  <div className="finance-dashboard-card-heading">
                    <div><h2><List aria-hidden="true" /> Recent Transactions</h2><p>Latest payments and requisition disbursements</p></div>
                    <button className="finance-view-all" type="button" onClick={() => goToSection('Payments')}>View all <ArrowUpRight size={15} aria-hidden="true" /></button>
                  </div>
                  <div className="finance-dashboard-table-wrap">
                    <table className="finance-dashboard-table">
                      <thead><tr><th>#</th><th>Student / Payee</th><th>Reference</th><th>Amount</th><th>Date</th><th>Status</th></tr></thead>
                      <tbody>
                        {transactions.map((transaction, index) => (
                          <tr key={transaction.id}>
                            <td>{index + 1}</td><td>{transaction.party}</td><td>{transaction.reference}</td><td>{currency(transaction.amount)}</td><td>{displayDate(transaction.date)}</td>
                            <td><span className={`finance-transaction-status status-${transaction.statusType}`}>{transaction.status}</span></td>
                          </tr>
                        ))}
                        {transactions.length === 0 && <tr><td colSpan={6} className="finance-dashboard-table-empty">No transactions found for these dates.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </article>
              </section>

              <section className="finance-dashboard-bottom-grid">
                <article className="finance-dashboard-card finance-attention-card">
                  <div className="finance-dashboard-card-heading">
                    <div><h2><AlertTriangle aria-hidden="true" /> Needs Attention</h2><p>Live work items requiring follow-up</p></div>
                    <span className="finance-attention-count">{attentionItems.length}</span>
                  </div>
                  {attentionItems.length ? (
                    <div className="finance-attention-list">
                      {attentionItems.map(({ label, section, icon: Icon, tone }) => (
                        <button type="button" key={label} onClick={() => goToSection(section)}>
                          <span className={`finance-attention-icon tone-${tone}`}><Icon aria-hidden="true" /></span>
                          <span>{label}</span>
                          <ChevronRight aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="finance-dashboard-clear"><CheckCircle2 aria-hidden="true" /><span>No outstanding Finance follow-ups.</span></div>
                  )}
                </article>

                <article className="finance-dashboard-card finance-quick-actions">
                  <div className="finance-dashboard-card-heading"><div><h2><ArrowUpRight aria-hidden="true" /> Quick Actions</h2><p>Go directly to common Finance tasks</p></div></div>
                  <div className="finance-quick-action-grid">
                    <button type="button" onClick={() => goToSection('Fee Accounts')}><span className="quick-blue"><Users aria-hidden="true" /></span><span>Add / Manage<br />Fee Accounts</span></button>
                    <button type="button" onClick={() => goToSection('Payments')}><span className="quick-green"><CreditCard aria-hidden="true" /></span><span>Record<br />Payment</span></button>
                    <button type="button" onClick={() => goToSection('Receipts')}><span className="quick-purple"><Receipt aria-hidden="true" /></span><span>Issue / View<br />Receipt</span></button>
                    <button type="button" onClick={() => goToSection('Requisition')}><span className="quick-orange"><FilePlus aria-hidden="true" /></span><span>New<br />Requisition</span></button>
                  </div>
                </article>

                <article className="finance-dashboard-promo">
                  <div><span>HOSOM Finance</span><p>Smart. Transparent. Efficient.</p></div>
                  <div className="finance-promo-chart" aria-hidden="true"><BarChart3 /><ArrowUpRight /></div>
                  <button type="button" onClick={() => goToSection('Reports')}>View Reports <ArrowUpRight size={15} aria-hidden="true" /></button>
                </article>
              </section>
            </>
          )}
        </>
      )}
    </main>
  );
}

export function FinanceBalancesWorkspace() {
  const { token, demoMode } = useAuth();
  const [accounts, setAccounts] = useState<FeeAccountRecord[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<FeeCategory | ''>('');
  const [status, setStatus] = useState<FeeAccountStatus | 'ALL'>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setAccounts(await listFeeAccounts());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load student balances.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token || demoMode) return;
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [demoMode, load, token]);

  const filteredAccounts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return accounts.filter((account) => {
      const studentName = [
        account.student.user.firstName,
        account.student.user.middleName,
        account.student.user.surname,
      ].filter(Boolean).join(' ').toLowerCase();
      const matchesSearch = !term
        || studentName.includes(term)
        || (account.student.studentNumber ?? '').toLowerCase().includes(term)
        || account.student.user.email.toLowerCase().includes(term)
        || (account.student.program ?? '').toLowerCase().includes(term)
        || account.feeStructure.name.toLowerCase().includes(term);
      return matchesSearch
        && (!category || account.feeStructure.category === category)
        && (status === 'ALL' || account.status === status);
    });
  }, [accounts, category, search, status]);

  const totals = accounts.reduce(
    (result, account) => ({
      billed: result.billed + Number(account.amountDue),
      paid: result.paid + Number(account.amountPaid),
      balance: result.balance + Number(account.balance),
      overdue: result.overdue + Number(account.status === 'OVERDUE'),
    }),
    { billed: 0, paid: 0, balance: 0, overdue: 0 },
  );

  return (
    <main className="connected-workspace">
      <header className="connected-heading">
        <div>
          <p className="eyebrow">FINANCE · STUDENT ACCOUNTS</p>
          <h1>Balances</h1>
          <p>Review amounts billed, paid and outstanding for each student fee account.</p>
        </div>
        <button className="connected-secondary" type="button" onClick={() => void load()} disabled={loading}>
          Refresh
        </button>
      </header>
      {demoMode || !token ? (
        <div className="connected-notice">Sign in to view live student balances. No sample figures are shown.</div>
      ) : (
        <>
          {error && <div className="connected-error" role="alert">{error}</div>}
          {loading ? (
            <div className="connected-panel connected-empty">Loading student balances…</div>
          ) : (
            <>
              <section className="report-metrics" aria-label="Student balance summary">
                <article><span>Fee accounts</span><strong>{accounts.length.toLocaleString()}</strong><small>Student accounts</small></article>
                <article><span>Total billed</span><strong>{currency(totals.billed)}</strong><small>Across all fee accounts</small></article>
                <article><span>Collected</span><strong>{currency(totals.paid)}</strong><small>Payments recorded</small></article>
                <article><span>Outstanding</span><strong>{currency(totals.balance)}</strong><small>{totals.overdue} overdue accounts</small></article>
              </section>
              <section className="connected-panel">
                <div className="connected-panel-heading">
                  <div>
                    <p className="eyebrow">BALANCE REGISTER</p>
                    <h2>Student fee balances</h2>
                    <span>{filteredAccounts.length.toLocaleString()} of {accounts.length.toLocaleString()} accounts</span>
                  </div>
                  <div className="connected-filters">
                    <input
                      aria-label="Search balances"
                      type="search"
                      placeholder="Student, number, programme or fee"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                    <select aria-label="Filter balances by fee category" value={category} onChange={(event) => setCategory(event.target.value as FeeCategory | '')}>
                      <option value="">All fee categories</option>
                      {feeCategories.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}
                    </select>
                    <select aria-label="Filter balances by status" value={status} onChange={(event) => setStatus(event.target.value as FeeAccountStatus | 'ALL')}>
                      <option value="ALL">All statuses</option>
                      {Object.entries(feeAccountStatusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                    </select>
                  </div>
                </div>
                {filteredAccounts.length ? (
                  <div className="communication-list">
                    {filteredAccounts.map((account) => {
                      const studentName = [
                        account.student.user.firstName,
                        account.student.user.middleName,
                        account.student.user.surname,
                      ].filter(Boolean).join(' ');
                      return (
                        <article className="communication-card" key={account.id}>
                          <div className="communication-card-heading">
                            <div>
                              <span className="communication-badge">{feeCategoryLabel(account.feeStructure.category)}</span>
                              <span className={`communication-badge status-${account.status.toLowerCase()}`}>{feeAccountStatusLabels[account.status]}</span>
                              <h3>{studentName}</h3>
                            </div>
                            <strong>{currency(account.balance)} outstanding</strong>
                          </div>
                          <p>{account.student.studentNumber || 'Student number not assigned'} · {account.student.program || 'Programme not recorded'} · {account.feeStructure.name}</p>
                          <p>Billed {currency(account.amountDue)} · Paid {currency(account.amountPaid)} · Balance {currency(account.balance)}</p>
                          <small>{account.feeStructure.academicPeriod.name} · Due {account.feeStructure.dueDate ? displayDate(account.feeStructure.dueDate) : 'No due date'}</small>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <p className="connected-empty">
                    {accounts.length ? 'No balances match these filters.' : 'No student fee accounts are available yet.'}
                  </p>
                )}
              </section>
            </>
          )}
        </>
      )}
    </main>
  );
}

function buildFeeReceiptInput(
  account: FeePaymentListRecord['studentFeeAccount'],
  payment: FeePaymentListRecord,
): PrintableReceiptInput | null {
  if (!payment.receipt) {
    window.alert('A receipt is not available for this payment.');
    return null;
  }
  const student = account.student.user;
  const studentFullName = [student.firstName, student.middleName, student.surname].filter(Boolean).join(' ');

  return {
    receiptNumber: payment.receipt.receiptNumber,
    subtitle: 'Official Fee Payment Receipt',
    amountLabel: 'Amount Received',
    amountValue: currency(payment.amount),
    status: payment.status,
    rows: [
      { label: 'Student', value: studentFullName },
      { label: 'Student number', value: account.student.studentNumber ?? 'Not assigned' },
      { label: 'Fee category', value: feeCategoryLabel(payment.receipt.category) },
      { label: 'Fee structure', value: account.feeStructure.name },
      { label: 'Payment method', value: payment.method.replaceAll('_', ' ') },
      { label: 'Payment date', value: displayDate(payment.paidAt) },
      { label: 'Reference', value: payment.reference ?? 'Not provided' },
    ],
  };
}

export function FinanceReceiptsWorkspace({ section }: { section: 'Receipts' | 'Payments' }) {
  const { token, demoMode } = useAuth();
  const [receiptCategory, setReceiptCategory] = useState<FeeCategory | ''>('');
  const [paymentCategory, setPaymentCategory] = useState<PaymentCategoryFilter>('');
  const [payments, setPayments] = useState<FeePaymentListRecord[]>([]);
  const [requisitionPayments, setRequisitionPayments] = useState<RequisitionPaymentRegisterRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloadingReceipt, setDownloadingReceipt] = useState('');
  const [previewReceipt, setPreviewReceipt] = useState<PrintableReceiptInput | null>(null);

  const load = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      if (section === 'Receipts') {
        setPayments(await listFeePayments({ category: receiptCategory || undefined }));
        setRequisitionPayments([]);
      } else {
        const includeFeePayments = paymentCategory === '' || paymentCategory.startsWith('FEE:');
        const includeRequisitionPayments =
          paymentCategory === '' || paymentCategory.startsWith('REQUISITION:');
        const feeCategory = paymentCategory.startsWith('FEE:')
          ? paymentCategory.slice('FEE:'.length) as FeeCategory
          : undefined;
        const requisitionCategory = paymentCategory.startsWith('REQUISITION:')
          ? paymentCategory.slice('REQUISITION:'.length) as RequisitionCategory
          : undefined;
        const [feeResults, requisitionResults] = await Promise.all([
          includeFeePayments
            ? listFeePayments({ category: feeCategory })
            : Promise.resolve<FeePaymentListRecord[]>([]),
          includeRequisitionPayments
            ? listRequisitionPayments({ category: requisitionCategory })
            : Promise.resolve<RequisitionPaymentRegisterRecord[]>([]),
        ]);
        setPayments(feeResults);
        setRequisitionPayments(requisitionResults);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load Finance transactions.');
    } finally {
      setLoading(false);
    }
  }, [paymentCategory, receiptCategory, section]);

  useEffect(() => {
    if (!token || demoMode) return;
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [demoMode, load, token]);

  const total = payments.reduce((sum, payment) => sum + Number(payment.amount), 0)
    + requisitionPayments.reduce((sum, payment) => sum + Number(payment.amount), 0);
  const paymentRows: PaymentRegisterRow[] = [
    ...payments.map((payment): PaymentRegisterRow => ({ kind: 'fee', payment })),
    ...requisitionPayments.map((payment): PaymentRegisterRow => ({ kind: 'requisition', payment })),
  ].sort((left, right) => Date.parse(right.payment.paidAt) - Date.parse(left.payment.paidAt));

  async function downloadRequisitionReceipt(payment: RequisitionPaymentRegisterRecord) {
    setDownloadingReceipt(payment.id);
    setError('');
    try {
      if (!payment.receiptOriginalName) {
        throw new Error('No payment receipt is available for this record.');
      }
      await downloadArchiveFile('receipt', payment.id, payment.receiptOriginalName);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to download the payment receipt.');
    } finally {
      setDownloadingReceipt('');
    }
  }

  return (
    <main className="connected-workspace">
      <header className="connected-heading">
        <div>
          <p className="eyebrow">FINANCE · TRANSACTION REGISTER</p>
          <h1>{section}</h1>
          <p>{section === 'Receipts' ? 'Find, review and print fee receipts by category.' : 'Review student fee collections and requisition payments by category.'}</p>
        </div>
      </header>
      {demoMode || !token ? (
        <div className="connected-notice">Sign in to view live payment records. No sample transactions are shown.</div>
      ) : (
        <>
          <section className="connected-panel report-controls">
            {section === 'Receipts' ? (
              <label>
                Fee category
                <select value={receiptCategory} onChange={(event) => setReceiptCategory(event.target.value as FeeCategory | '')}>
                  <option value="">All fee categories</option>
                  {feeCategories.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}
                </select>
              </label>
            ) : (
              <label>
                Payment category
                <select value={paymentCategory} onChange={(event) => setPaymentCategory(event.target.value as PaymentCategoryFilter)}>
                  <option value="">All payment categories</option>
                  <optgroup label="Student fees">
                    {feeCategories.map((item) => <option value={`FEE:${item.value}`} key={`fee-${item.value}`}>{item.label}</option>)}
                  </optgroup>
                  <optgroup label="Requisition payments">
                    {requisitionPaymentCategories.map((item) => <option value={`REQUISITION:${item.value}`} key={`requisition-${item.value}`}>{item.label}</option>)}
                  </optgroup>
                </select>
              </label>
            )}
            <span>{paymentRows.length.toLocaleString()} records · {currency(total)} recorded</span>
          </section>
          {error && <div className="connected-error" role="alert">{error}</div>}
          <section className="connected-panel">
            {loading ? (
              <p className="connected-empty">Loading transactions…</p>
            ) : paymentRows.length ? (
              <div className="communication-list">
                {paymentRows.map((row) => {
                  if (row.kind === 'requisition') {
                    const payment = row.payment;
                    const requisition = payment.requisition;
                    return (
                      <article className="communication-card" key={`requisition-${payment.id}`}>
                        <div className="communication-card-heading">
                          <div>
                            <span className="communication-badge">
                              Requisition · {requisitionPaymentCategoryLabel(requisition.category)}
                            </span>
                            <h3>{requisition.requestNumber} · {requisition.title}</h3>
                          </div>
                          <time>{displayDate(payment.paidAt)}</time>
                        </div>
                        <p>{requisition.beneficiaryName || 'Beneficiary not recorded'} · {currency(payment.amount)} paid · {payment.method.replaceAll('_', ' ')}</p>
                        <p>Requested by {[requisition.requestedBy.firstName, requisition.requestedBy.surname].join(' ')} · Total approved {currency(requisition.amount)} · Total paid {currency(requisition.amountPaid)}</p>
                        {payment.reference && <small>Reference: {payment.reference}</small>}
                        {payment.notes && <small>Payment notes: {payment.notes}</small>}
                        {payment.receiptOriginalName && (
                          <div className="communication-actions">
                            <button
                              className="connected-secondary"
                              type="button"
                              disabled={downloadingReceipt === payment.id}
                              onClick={() => void downloadRequisitionReceipt(payment)}
                            >
                              {downloadingReceipt === payment.id ? 'Preparing receipt…' : `Download receipt · ${payment.receiptOriginalName}`}
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  }
                  const payment = row.payment;
                  const account = payment.studentFeeAccount;
                  const student = account.student.user;
                  return (
                    <article className="communication-card" key={`fee-${payment.id}`}>
                      {section === 'Receipts' && (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '12px',
                            paddingBottom: '10px',
                            marginBottom: '10px',
                            borderBottom: '3px solid #00a8e8',
                            flexWrap: 'wrap',
                          }}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src="/images/picc-receipt-logo.jpg"
                            alt="PICC Logo"
                            style={{ width: '56px', height: '56px', objectFit: 'contain', flexShrink: 0 }}
                          />
                          <div
                            style={{
                              textAlign: 'right',
                              fontFamily: 'Georgia, "Times New Roman", serif',
                              fontSize: '11px',
                              lineHeight: 1.4,
                              color: '#1d3247',
                              marginLeft: 'auto',
                            }}
                          >
                            <div>Camp of God Cathedral, Area 49 · Along Kaunda Road</div>
                            <div>Next to Best Oil Filling Station · P.O. Box 31841, Lilongwe 3, Malawi</div>
                            <div>
                              Tel: +265 884 748 498 · Email:{' '}
                              <span style={{ color: '#0b4fd6', textDecoration: 'underline' }}>info@piccworldwide.org</span> · www.piccworldwide.org
                            </div>
                          </div>
                        </div>
                      )}
                      <div className="communication-card-heading">
                        <div>
                          <span className="communication-badge">
                            Student fees · {payment.receipt ? feeCategoryLabel(payment.receipt.category) : 'Receipt unavailable'}
                          </span>
                          <h3>{payment.receipt?.receiptNumber ?? 'Payment without receipt'}</h3>
                        </div>
                        <time>{displayDate(payment.paidAt)}</time>
                      </div>
                      <p>{[student.firstName, student.middleName, student.surname].filter(Boolean).join(' ')} · {account.student.studentNumber || 'Student number not assigned'}</p>
                      <p>{account.feeStructure.name} · {currency(payment.amount)} · {payment.method.replaceAll('_', ' ')}</p>
                      {payment.reference && <small>Reference: {payment.reference}</small>}
                      {payment.receipt && (
                        <div className="communication-actions">
                          <button
                            className="connected-secondary"
                            type="button"
                            onClick={() => setPreviewReceipt(buildFeeReceiptInput(account, payment))}
                          >
                            View / Print Receipt
                          </button>
                          <button
                            className="connected-secondary"
                            type="button"
                            onClick={() => {
                              const input = buildFeeReceiptInput(account, payment);
                              if (input) downloadReceiptHtml(input);
                            }}
                          >
                            Download Receipt
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="connected-empty">No payment records match this category yet.</p>
            )}
          </section>
        </>
      )}
      <ReceiptPreviewModal receipt={previewReceipt} onClose={() => setPreviewReceipt(null)} />
    </main>
  );
}

export function FinanceDocumentsWorkspace() {
  const { token, demoMode } = useAuth();
  const [documents, setDocuments] = useState<FinanceDocumentRecord[]>([]);
  const [category, setCategory] = useState<FinanceDocumentCategory | ''>('');
  const [status, setStatus] = useState<'ACTIVE' | 'ARCHIVED'>('ACTIVE');
  const [search, setSearch] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [uploadCategory, setUploadCategory] = useState<FinanceDocumentCategory>('OTHER');
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const result = await listFinanceDocuments({
        category: category || undefined,
        status,
        search: search.trim() || undefined,
        limit: 100,
      });
      setDocuments(result.items);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load Finance documents.');
    } finally {
      setLoading(false);
    }
  }, [category, search, status]);

  useEffect(() => {
    if (!token || demoMode) return;
    const timer = window.setTimeout(() => void load(), 250);
    return () => window.clearTimeout(timer);
  }, [demoMode, load, token]);

  async function submitDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setError('Choose a document to upload.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await createFinanceDocument({
        title: title.trim(),
        description: description.trim() || undefined,
        category: uploadCategory,
        file,
      });
      setTitle('');
      setDescription('');
      setFile(null);
      setFileInputKey((current) => current + 1);
      setCategory('');
      setStatus('ACTIVE');
      setSearch('');
      setShowForm(false);
      setNotice('Finance document uploaded and archived successfully.');
      const result = await listFinanceDocuments({ status: 'ACTIVE', limit: 100 });
      setDocuments(result.items);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to upload Finance document.');
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(document: FinanceDocumentRecord, nextStatus: 'ACTIVE' | 'ARCHIVED') {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await setFinanceDocumentStatus(document.id, nextStatus);
      setNotice(nextStatus === 'ARCHIVED' ? 'Document archived.' : 'Document restored to the active archive.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update document status.');
    } finally {
      setBusy(false);
    }
  }

  async function download(document: FinanceDocumentRecord) {
    setError('');
    try {
      const blob = await downloadFinanceDocument(document.id);
      const url = URL.createObjectURL(blob);
      const anchor = window.document.createElement('a');
      anchor.href = url;
      anchor.download = document.originalName;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to download Finance document.');
    }
  }

  return (
    <main className="connected-workspace">
      <header className="connected-heading">
        <div><p className="eyebrow">FINANCE · DOCUMENT ARCHIVE</p><h1>Documents</h1><p>Store financial records in reusable categories and retrieve them when needed.</p></div>
        {!demoMode && token && <button className="connected-primary" type="button" onClick={() => setShowForm((value) => !value)}>{showForm ? 'Close upload form' : 'Upload document'}</button>}
      </header>
      {demoMode || !token ? (
        <div className="connected-notice">Sign in to access the Finance document archive. No sample documents are shown.</div>
      ) : (
        <>
          {error && <div className="connected-error" role="alert">{error}</div>}
          {notice && <div className="connected-notice" role="status">{notice}</div>}
          {showForm && (
            <form className="connected-panel connected-form" onSubmit={(event) => void submitDocument(event)}>
              <label>Document title<input required minLength={2} maxLength={180} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
              <label>Category<select value={uploadCategory} onChange={(event) => setUploadCategory(event.target.value as FinanceDocumentCategory)}>{documentCategories.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select></label>
              <label>Description<textarea maxLength={1000} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
              <label>File<input key={fileInputKey} type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.txt,.xls,.xlsx,.ppt,.pptx,.mp3,.mp4" required onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></label>
              <div className="communication-actions"><button className="connected-primary" type="submit" disabled={busy}>{busy ? 'Uploading…' : 'Save to archive'}</button></div>
            </form>
          )}
          <section className="connected-panel report-controls">
            <label>Category<select value={category} onChange={(event) => setCategory(event.target.value as FinanceDocumentCategory | '')}><option value="">All document categories</option>{documentCategories.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select></label>
            <label>Archive status<select value={status} onChange={(event) => setStatus(event.target.value as 'ACTIVE' | 'ARCHIVED')}><option value="ACTIVE">Active archive</option><option value="ARCHIVED">Archived items</option></select></label>
            <label>Search<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Title or file name" /></label>
          </section>
          <section className="connected-panel">
            {loading ? <p className="connected-empty">Loading archived documents…</p> : documents.length ? (
              <div className="communication-list">
                {documents.map((document) => (
                  <article className="communication-card" key={document.id}>
                    <div className="communication-card-heading">
                      <div><span className="communication-badge">{documentCategoryLabel(document.category)}</span><h3>{document.title}</h3></div>
                      <time>{displayDate(document.createdAt)}</time>
                    </div>
                    {document.description && <p>{document.description}</p>}
                    <small>{document.originalName} · {(document.sizeBytes / 1024).toFixed(0)} KB · Added by {document.uploadedBy.firstName} {document.uploadedBy.surname}</small>
                    <div className="communication-actions">
                      <button className="connected-secondary" type="button" onClick={() => void download(document)}>Download</button>
                      <button className="connected-quiet" type="button" disabled={busy} onClick={() => void changeStatus(document, status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE')}>{status === 'ACTIVE' ? 'Archive' : 'Restore'}</button>
                    </div>
                  </article>
                ))}
              </div>
            ) : <p className="connected-empty">No documents are available in this category.</p>}
          </section>
        </>
      )}
    </main>
  );
}

function reportValue(row: FinanceReportDatum) {
  return row.amount ?? row.balance ?? row.requested ?? row.paid ?? row.count ?? 0;
}

function ReportChart({ title, rows }: { title: string; rows: FinanceReportDatum[] }) {
  const max = Math.max(1, ...rows.map(reportValue));
  return (
    <section className="report-chart">
      <h3>{title}</h3>
      {rows.length ? (
        <div className="report-bars">
          {rows.map((row) => (
            <div className="report-bar-row" key={row.label}>
              <span>{row.label}</span>
              <div className="report-bar-track"><i style={{ width: `${Math.max(3, (reportValue(row) / max) * 100)}%` }} /></div>
              <strong>{reportValue(row).toLocaleString('en-GB', { maximumFractionDigits: 2 })}</strong>
            </div>
          ))}
        </div>
      ) : <p className="report-no-data">No records in this period.</p>}
    </section>
  );
}

function downloadReportCsv(report: FinanceReportData, title: string) {
  const rows: (string | number)[][] = [
    ['HOSOM Finance report', title],
    ['Category', reportCategoryLabel(report.category)],
    ['Generated', report.generatedAt],
    ['From', report.period.from ?? 'All dates'],
    ['To', report.period.to ?? 'All dates'],
    [],
    ['Summary metric', 'Value'],
    ...Object.entries(report.summary),
    [],
  ];
  for (const [chartTitle, chartRows] of Object.entries(report.charts)) {
    rows.push([chartTitle], ['Label', 'Count', 'Amount', 'Balance', 'Requested', 'Paid']);
    chartRows.forEach((row) => rows.push([
      row.label,
      row.count ?? '',
      row.amount ?? '',
      row.balance ?? '',
      row.requested ?? '',
      row.paid ?? '',
    ]));
    rows.push([]);
  }
  const csv = rows.map((row) => row.map((value) => {
    const safeValue = String(value ?? '').replace(/^[=+\-@]/, "'$&");
    return `"${safeValue.replaceAll('"', '""')}"`;
  }).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `hosom-finance-${report.category.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function FinanceReportsWorkspace() {
  const { token, demoMode } = useAuth();
  const [category, setCategory] = useState<FinanceReportCategory>('COLLECTIONS');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [title, setTitle] = useState('Collections by fee category report');
  const [report, setReport] = useState<FinanceReportData | null>(null);
  const [savedReports, setSavedReports] = useState<FinanceReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reviewingSnapshot, setReviewingSnapshot] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [current, saved] = await Promise.all([
        getFinanceReport(category, { from: from || undefined, to: to || undefined }),
        listFinanceReports({ category, limit: 50 }),
      ]);
      setReport(current);
      setSavedReports(saved.items);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load Finance reports.');
    } finally {
      setLoading(false);
    }
  }, [category, from, to]);

  useEffect(() => {
    if (!token || demoMode) return;
    if (reviewingSnapshot) return;
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [demoMode, load, reviewingSnapshot, token]);

  async function saveSnapshot() {
    if (!title.trim()) {
      setError('Enter a title for this report.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await saveFinanceReport({
        title: title.trim(),
        category,
        from: from || undefined,
        to: to || undefined,
      });
      setReviewingSnapshot(false);
      setNotice('Report snapshot saved for later review.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save Finance report.');
    } finally {
      setSaving(false);
    }
  }

  function reviewSavedReport(saved: FinanceReportRecord) {
    setReviewingSnapshot(true);
    setReport(saved.data);
    setCategory(saved.category);
    setTitle(saved.title);
    setFrom(saved.data.period.from ?? '');
    setTo(saved.data.period.to ?? '');
  }

  const summary = report?.summary ?? {};
  const chartEntries = report ? Object.entries(report.charts) : [];

  return (
    <main className="connected-workspace report-workspace">
      <header className="connected-heading">
        <div><p className="eyebrow">FINANCE · LIVE ANALYTICS</p><h1>Reports</h1><p>Review categorized financial performance, save snapshots and export analysis.</p></div>
        <div className="report-export-actions">
          <button className="connected-secondary" type="button" disabled={!report} onClick={() => report && downloadReportCsv(report, title)}>Download CSV</button>
          <button className="connected-primary" type="button" disabled={!report} onClick={() => window.print()}>Print / Save PDF</button>
        </div>
      </header>
      {demoMode || !token ? (
        <div className="connected-notice">Sign in to view Finance analytics. No sample report data is shown.</div>
      ) : (
        <>
          {error && <div className="connected-error" role="alert">{error}</div>}
          {notice && <div className="connected-notice" role="status">{notice}</div>}
          <section className="connected-panel report-controls">
            <label>Report category<select value={category} onChange={(event) => { setReviewingSnapshot(false); setCategory(event.target.value as FinanceReportCategory); setTitle(`${reportCategoryLabel(event.target.value as FinanceReportCategory)} report`); }}>{reportCategories.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select></label>
            <div className="report-date-fields">
              <label>From<input type="date" value={from} onChange={(event) => { setReviewingSnapshot(false); setFrom(event.target.value); }} /></label>
              <label>To<input type="date" value={to} onChange={(event) => { setReviewingSnapshot(false); setTo(event.target.value); }} /></label>
            </div>
            <button className="connected-secondary" type="button" onClick={() => { setReviewingSnapshot(false); void load(); }} disabled={loading}>Refresh report</button>
          </section>
          {loading ? <div className="connected-panel connected-empty">Preparing live report…</div> : report && (
            <>
              <section className="report-metrics" aria-label="Finance report summary">
                {Object.entries(summary).map(([key, value]) => (
                  <article key={key}>
                    <span>{key.replaceAll(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())}</span>
                    <strong>{key.toLowerCase().includes('amount') || ['collected', 'due', 'paid', 'balance', 'requested', 'average'].includes(key) ? currency(value) : value.toLocaleString('en-GB')}</strong>
                    <small>{reportCategoryLabel(report.category)}</small>
                  </article>
                ))}
              </section>
              <section className="report-chart-grid">
                {chartEntries.map(([key, rows]) => <ReportChart key={key} title={key.replaceAll(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())} rows={rows} />)}
              </section>
              <section className="connected-panel connected-form">
                <label>Snapshot title<input value={title} maxLength={180} onChange={(event) => setTitle(event.target.value)} /></label>
                <div className="communication-actions"><button className="connected-primary" type="button" disabled={saving} onClick={() => void saveSnapshot()}>{saving ? 'Saving…' : 'Save report snapshot'}</button></div>
              </section>
              <section className="connected-panel">
                <div className="connected-panel-heading"><div><h2>Saved reports</h2><span>Snapshots retained for future review.</span></div></div>
                {savedReports.length ? (
                  <div className="communication-list">
                    {savedReports.map((saved) => (
                      <article className="communication-card" key={saved.id}>
                        <div className="communication-card-heading"><div><span className="communication-badge">{reportCategoryLabel(saved.category)}</span><h3>{saved.title}</h3></div><time>{displayDate(saved.createdAt)}</time></div>
                        <p>Generated by {saved.generatedBy.firstName} {saved.generatedBy.surname}</p>
                        <div className="communication-actions"><button className="connected-secondary" type="button" onClick={() => reviewSavedReport(saved)}>Review snapshot</button><button className="connected-quiet" type="button" onClick={() => downloadReportCsv(saved.data, saved.title)}>Download CSV</button></div>
                      </article>
                    ))}
                  </div>
                ) : <p className="connected-empty">No saved reports in this category yet.</p>}
              </section>
              <footer className="report-generated">Generated {new Date(report.generatedAt).toLocaleString()}</footer>
            </>
          )}
        </>
      )}
    </main>
  );
}
