'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUp,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Download,
  Eye,
  Filter,
  GraduationCap,
  List,
  MoreVertical,
  Plus,
  RefreshCw,
  Scale,
  Search,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import {
  listAcademicPeriods,
  listFeeAccounts,
  recordFeePayment,
  type AcademicPeriodRecord,
  type FeeAccountRecord,
  type FeePaymentMethod,
} from '@/lib/api';

type BalanceStatusFilter = 'ALL' | 'OUTSTANDING' | 'PARTIAL' | 'PAID' | 'CLOSED';

const paymentMethodLabels: Record<FeePaymentMethod, string> = {
  CASH: 'Cash',
  BANK_TRANSFER: 'Bank Transfer',
  AIRTEL_MONEY: 'Airtel Money',
  TNM_MPAMBA: 'TNM Mpamba',
  OTHER: 'Other',
};

function formatMk(value: number | string) {
  return `MK ${Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function studentName(account: FeeAccountRecord) {
  const user = account.student.user;
  return [user.firstName, user.middleName, user.surname].filter(Boolean).join(' ') || 'Unknown Student';
}

function studentInitials(account: FeeAccountRecord) {
  const user = account.student.user;
  const first = user.firstName?.trim().charAt(0) ?? '';
  const last = user.surname?.trim().charAt(0) ?? '';
  return (first + last).toUpperCase() || 'ST';
}

function deriveBalanceStatus(account: FeeAccountRecord): {
  key: Exclude<BalanceStatusFilter, 'ALL'>;
  label: string;
  className: string;
} {
  if (account.status === 'CLOSED') {
    return { key: 'CLOSED', label: 'Closed', className: 'is-closed' };
  }
  const balance = Number(account.balance || 0);
  const paid = Number(account.amountPaid || 0);
  if (account.status === 'PAID' || balance <= 0) {
    return { key: 'PAID', label: 'Paid', className: 'is-paid' };
  }
  if (account.status === 'OPEN' && paid > 0) {
    return { key: 'PARTIAL', label: 'Partial', className: 'is-partial' };
  }
  return { key: 'OUTSTANDING', label: 'Outstanding', className: 'is-outstanding' };
}

function dateTimeInputValue() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
}

export function BalancesWorkspace() {
  const { token, demoMode } = useAuth();
  const [accounts, setAccounts] = useState<FeeAccountRecord[]>([]);
  const [academicPeriods, setAcademicPeriods] = useState<AcademicPeriodRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Staged filters
  const [draftPeriodId, setDraftPeriodId] = useState('ALL');
  const [draftProgram, setDraftProgram] = useState('ALL');
  const [draftStatus, setDraftStatus] = useState<BalanceStatusFilter>('ALL');
  const [draftSearch, setDraftSearch] = useState('');

  // Applied filters
  const [appliedPeriodId, setAppliedPeriodId] = useState('ALL');
  const [appliedProgram, setAppliedProgram] = useState('ALL');
  const [appliedStatus, setAppliedStatus] = useState<BalanceStatusFilter>('ALL');
  const [appliedSearch, setAppliedSearch] = useState('');

  const [page, setPage] = useState(1);
  const pageSize = 5;

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [viewingAccount, setViewingAccount] = useState<FeeAccountRecord | null>(null);
  const [paymentAccount, setPaymentAccount] = useState<FeeAccountRecord | null>(null);

  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<FeePaymentMethod>('BANK_TRANSFER');
  const [reference, setReference] = useState('');
  const [paidAt, setPaidAt] = useState(dateTimeInputValue);
  const [notes, setNotes] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);

  const loadData = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const [accountRows, periodRows] = await Promise.all([
        listFeeAccounts(),
        listAcademicPeriods(),
      ]);
      setAccounts(accountRows);
      setAcademicPeriods(periodRows);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load student fee balances.');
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

  const programmeOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const account of accounts) {
      const prog = account.student.program?.trim();
      if (prog) unique.add(prog);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [accounts]);

  const metrics = useMemo(() => {
    const uniqueStudents = new Set(accounts.map((item) => item.studentId));
    let totalDue = 0;
    let totalOutstanding = 0;
    let totalPaid = 0;

    for (const account of accounts) {
      totalDue += Number(account.amountDue || 0);
      totalOutstanding += Math.max(0, Number(account.balance || 0));
      totalPaid += Number(account.amountPaid || 0);
    }

    const paidRatio = totalDue > 0 ? Math.round((totalPaid / totalDue) * 100) : 0;
    const outstandingRatio = totalDue > 0 ? Math.round((totalOutstanding / totalDue) * 100) : 0;

    return {
      studentCount: uniqueStudents.size,
      totalDue,
      totalOutstanding,
      totalPaid,
      paidRatio,
      outstandingRatio,
    };
  }, [accounts]);

  const filteredAccounts = useMemo(() => {
    const term = appliedSearch.trim().toLowerCase();
    return accounts.filter((account) => {
      if (appliedPeriodId !== 'ALL' && account.feeStructure.academicPeriodId !== appliedPeriodId) {
        return false;
      }
      if (appliedProgram !== 'ALL' && (account.student.program ?? '') !== appliedProgram) {
        return false;
      }
      if (appliedStatus !== 'ALL') {
        const derived = deriveBalanceStatus(account);
        if (derived.key !== appliedStatus) return false;
      }
      if (term) {
        const name = studentName(account).toLowerCase();
        const studentNumber = account.student.studentNumber?.toLowerCase() ?? '';
        const feeName = account.feeStructure.name.toLowerCase();
        if (!name.includes(term) && !studentNumber.includes(term) && !feeName.includes(term)) {
          return false;
        }
      }
      return true;
    });
  }, [accounts, appliedPeriodId, appliedProgram, appliedSearch, appliedStatus]);

  const totalPages = Math.max(1, Math.ceil(filteredAccounts.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginatedAccounts = filteredAccounts.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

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

  function applyFilters(event?: FormEvent) {
    event?.preventDefault();
    setAppliedPeriodId(draftPeriodId);
    setAppliedProgram(draftProgram);
    setAppliedStatus(draftStatus);
    setAppliedSearch(draftSearch);
    setPage(1);
  }

  function exportCsv() {
    if (filteredAccounts.length === 0) return;
    const headers = [
      'Student',
      'Student Number',
      'Programme',
      'Academic Period',
      'Total Due (MK)',
      'Paid (MK)',
      'Balance (MK)',
      'Status',
    ];
    const rows = filteredAccounts.map((account) => [
      studentName(account),
      account.student.studentNumber ?? '',
      account.student.program ?? 'Not specified',
      account.feeStructure.academicPeriod?.name ?? '—',
      String(Number(account.amountDue || 0).toFixed(2)),
      String(Number(account.amountPaid || 0).toFixed(2)),
      String(Number(account.balance || 0).toFixed(2)),
      deriveBalanceStatus(account).label,
    ]);
    const csvContent = [headers, ...rows]
      .map((line) => line.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `hosom-balances-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function openPaymentModal(account: FeeAccountRecord) {
    setError('');
    setNotice('');
    setPaymentAccount(account);
    setAmount(Number(account.balance) > 0 ? String(Number(account.balance)) : '');
    setMethod('BANK_TRANSFER');
    setReference('');
    setPaidAt(dateTimeInputValue());
    setNotes('');
  }

  async function handleRecordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!paymentAccount) return;
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a valid payment amount greater than zero.');
      return;
    }

    setSavingPayment(true);
    setError('');
    try {
      const result = await recordFeePayment(paymentAccount.id, {
        amount: parsedAmount,
        method,
        reference: reference.trim() || null,
        paidAt: paidAt ? new Date(paidAt).toISOString() : undefined,
        notes: notes.trim() || null,
      });
      setPaymentAccount(null);
      setNotice(`Payment recorded for ${studentName(paymentAccount)} (${result.receipt.receiptNumber}).`);
      await loadData();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to record payment.');
    } finally {
      setSavingPayment(false);
    }
  }

  const startIndex = filteredAccounts.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endIndex = Math.min(currentPage * pageSize, filteredAccounts.length);

  return (
    <div className="workflow-page fee-accounts-dashboard">
      <header className="fee-accounts-header">
        <div className="fee-accounts-title">
          <span className="balances-title-icon">
            <Scale aria-hidden="true" />
          </span>
          <div>
            <h1>Balances</h1>
            <p>View student fee account balances and account status</p>
          </div>
        </div>

        <div className="fee-accounts-header-actions">
          <button
            type="button"
            className="fee-header-button fee-header-secondary receipts-issue-btn"
            onClick={() => void loadData()}
            disabled={demoMode || !token || loading}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            className="fee-header-button fee-header-primary receipts-issue-btn"
            onClick={exportCsv}
            disabled={demoMode || !token || loading || filteredAccounts.length === 0}
          >
            <Download size={14} aria-hidden="true" />
            Export Report
          </button>
        </div>
      </header>

      {(demoMode || !token) && (
        <p className="flow-hint" role="status">
          Sign in to view live student fee account balances.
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

      <section className="fee-account-metrics" aria-label="Balances summary">
        <article className="fee-account-metric fee-metric-blue">
          <span>
            <Users aria-hidden="true" />
          </span>
          <div>
            <small>Total Students</small>
            <strong>{loading ? '…' : metrics.studentCount.toLocaleString('en-US')}</strong>
            <em>With Fee Accounts</em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-green">
          <span>
            <CheckCircle2 aria-hidden="true" />
          </span>
          <div>
            <small>Total Balance</small>
            <strong>{loading ? '…' : formatMk(metrics.totalDue)}</strong>
            <em className="receipts-metric-trend is-positive">
              <ArrowUp size={10} aria-hidden="true" />
              {metrics.paidRatio}% collected
            </em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-orange">
          <span>
            <AlertCircle aria-hidden="true" />
          </span>
          <div>
            <small>Outstanding</small>
            <strong>{loading ? '…' : formatMk(metrics.totalOutstanding)}</strong>
            <em className="receipts-metric-trend">
              {metrics.outstandingRatio}% of total billed
            </em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-purple">
          <span>
            <CreditCard aria-hidden="true" />
          </span>
          <div>
            <small>Current Balance</small>
            <strong>{loading ? '…' : formatMk(metrics.totalPaid)}</strong>
            <em className="receipts-metric-trend is-positive">
              <ArrowUp size={10} aria-hidden="true" />
              Confirmed payments
            </em>
          </div>
        </article>
      </section>

      <section className="fee-account-panel payments-filter-panel" aria-label="Search and filter balances">
        <h2 className="payments-filter-heading">
          <Filter aria-hidden="true" />
          Search &amp; Filter
        </h2>

        <form className="balances-filter-grid" onSubmit={applyFilters}>
          <label className="payments-filter-field">
            <span>Academic Period</span>
            <div className="payments-select-wrap">
              <CalendarDays aria-hidden="true" />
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

          <label className="payments-filter-field">
            <span>Program</span>
            <div className="payments-select-wrap">
              <GraduationCap aria-hidden="true" />
              <select
                aria-label="Filter by programme"
                value={draftProgram}
                onChange={(event) => setDraftProgram(event.target.value)}
              >
                <option value="ALL">All Programmes</option>
                {programmeOptions.map((prog) => (
                  <option key={prog} value={prog}>
                    {prog}
                  </option>
                ))}
              </select>
            </div>
          </label>

          <label className="payments-filter-field">
            <span>Account Status</span>
            <div className="payments-select-wrap">
              <CheckCircle2 aria-hidden="true" />
              <select
                aria-label="Filter by account status"
                value={draftStatus}
                onChange={(event) => setDraftStatus(event.target.value as BalanceStatusFilter)}
              >
                <option value="ALL">All Statuses</option>
                <option value="OUTSTANDING">Outstanding</option>
                <option value="PARTIAL">Partial</option>
                <option value="PAID">Paid</option>
                <option value="CLOSED">Closed</option>
              </select>
            </div>
          </label>

          <div className="payments-filter-field">
            <span aria-hidden="true">&nbsp;</span>
            <div className="balances-search-input-wrap">
              <Search aria-hidden="true" />
              <input
                type="search"
                aria-label="Search by student name or ID"
                placeholder="Search by student name or ID..."
                value={draftSearch}
                onChange={(event) => {
                  const value = event.target.value;
                  setDraftSearch(value);
                  setAppliedSearch(value);
                  setPage(1);
                }}
              />
            </div>
          </div>

          <button type="submit" className="fee-header-button fee-header-primary">
            <Search size={14} aria-hidden="true" />
            Search
          </button>
        </form>
      </section>

      <section className="fee-account-panel" aria-label="Student fee balances">
        <div className="fee-account-panel-heading">
          <div>
            <h2>
              <List aria-hidden="true" />
              Student Fee Balances
            </h2>
          </div>

          <span className="balances-records-pill">
            <Users size={13} aria-hidden="true" />
            {filteredAccounts.length.toLocaleString('en-US')} Records
          </span>
        </div>

        <div className="receipts-table-wrap">
          <table className="payments-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Student</th>
                <th>Programme</th>
                <th>Academic Period</th>
                <th>Total Due</th>
                <th>Paid</th>
                <th>Balance</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="fee-table-empty">
                    Loading student fee balances…
                  </td>
                </tr>
              ) : paginatedAccounts.length === 0 ? (
                <tr>
                  <td colSpan={9} className="fee-table-empty">
                    {accounts.length === 0
                      ? 'No student fee accounts have been created yet.'
                      : 'No student balances match the selected filters.'}
                  </td>
                </tr>
              ) : (
                paginatedAccounts.map((account, index) => {
                  const status = deriveBalanceStatus(account);
                  return (
                    <tr key={account.id}>
                      <td>{(currentPage - 1) * pageSize + index + 1}</td>
                      <td>
                        <div className="balances-student-cell">
                          <span className="balances-avatar" aria-hidden="true">
                            {studentInitials(account)}
                          </span>
                          <strong>{studentName(account)}</strong>
                        </div>
                      </td>
                      <td>{account.student.program || 'Not specified'}</td>
                      <td>{account.feeStructure.academicPeriod?.name ?? '—'}</td>
                      <td className="receipts-amount-cell">{formatMk(account.amountDue)}</td>
                      <td className="receipts-amount-cell">{formatMk(account.amountPaid)}</td>
                      <td className="receipts-amount-cell">{formatMk(account.balance)}</td>
                      <td>
                        <span className={`balances-status-pill ${status.className}`}>
                          {status.key === 'OUTSTANDING' ? (
                            <AlertTriangle size={11} aria-hidden="true" />
                          ) : status.key === 'PAID' ? (
                            <CheckCircle2 size={11} aria-hidden="true" />
                          ) : (
                            <Clock size={11} aria-hidden="true" />
                          )}
                          {status.label}
                        </span>
                      </td>
                      <td>
                        <div className="payments-action-cell">
                          <button
                            type="button"
                            className="payments-kebab-btn"
                            aria-label={`Actions for ${studentName(account)}`}
                            aria-expanded={openMenuId === account.id}
                            onClick={(event) => {
                              event.stopPropagation();
                              setOpenMenuId((current) => (current === account.id ? null : account.id));
                            }}
                          >
                            <MoreVertical size={14} aria-hidden="true" />
                          </button>

                          {openMenuId === account.id && (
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
                                  setViewingAccount(account);
                                }}
                              >
                                <Eye size={13} aria-hidden="true" />
                                View Details
                              </button>

                              {Number(account.balance) > 0 && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    openPaymentModal(account);
                                  }}
                                >
                                  <Plus size={13} aria-hidden="true" />
                                  Record Payment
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
            Showing {startIndex}–{endIndex} of {filteredAccounts.length.toLocaleString('en-US')} students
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

      {viewingAccount && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Fee account balance details"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setViewingAccount(null);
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
                <p className="eyebrow" style={{ marginBottom: 4 }}>STUDENT FEE BALANCE</p>
                <h2 style={{ margin: 0, fontSize: '1.15rem', color: '#0c2348' }}>
                  {studentName(viewingAccount)}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close balance details"
                onClick={() => setViewingAccount(null)}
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
                <span>Student Number</span>
                <strong>{viewingAccount.student.studentNumber || 'Not assigned'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '1px solid #edf2f8' }}>
                <span>Programme</span>
                <strong>{viewingAccount.student.program || 'Not specified'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '1px solid #edf2f8' }}>
                <span>Fee Structure</span>
                <strong>{viewingAccount.feeStructure.name}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '1px solid #edf2f8' }}>
                <span>Academic Period</span>
                <strong>{viewingAccount.feeStructure.academicPeriod?.name ?? '—'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '1px solid #edf2f8' }}>
                <span>Total Due</span>
                <strong>{formatMk(viewingAccount.amountDue)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '1px solid #edf2f8' }}>
                <span>Paid</span>
                <strong>{formatMk(viewingAccount.amountPaid)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Outstanding Balance</span>
                <strong>{formatMk(viewingAccount.balance)}</strong>
              </div>
            </div>

            {Number(viewingAccount.balance) > 0 && (
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="fee-header-button fee-header-primary"
                  onClick={() => {
                    const target = viewingAccount;
                    setViewingAccount(null);
                    openPaymentModal(target);
                  }}
                >
                  <Plus size={14} aria-hidden="true" />
                  Record Payment
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {paymentAccount && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Record Payment"
          onClick={(event) => {
            if (event.target === event.currentTarget && !savingPayment) {
              setPaymentAccount(null);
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
            overflowY: 'auto',
          }}
        >
          <form
            className="flow-form"
            onSubmit={handleRecordPayment}
            style={{
              width: '100%',
              maxWidth: '34rem',
              maxHeight: '90vh',
              overflowY: 'auto',
              backgroundColor: '#ffffff',
              borderRadius: '1rem',
              border: '1px solid #e2e8f0',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
              padding: '1.5rem',
              margin: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '1rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
              <div>
                <p className="eyebrow" style={{ marginBottom: 4 }}>RECORD PAYMENT</p>
                <h2 style={{ margin: 0, fontSize: '1.15rem', color: '#0c2348' }}>
                  {studentName(paymentAccount)}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close payment modal"
                disabled={savingPayment}
                onClick={() => setPaymentAccount(null)}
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

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.75rem' }}>
              <label>
                Amount (MK)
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

              <label>
                Payment Method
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

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.75rem' }}>
              <label>
                Reference
                <input
                  type="text"
                  value={reference}
                  onChange={(event) => setReference(event.target.value)}
                  placeholder="Transaction ID or slip no."
                />
              </label>

              <label>
                Payment Date
                <input
                  type="datetime-local"
                  value={paidAt}
                  onChange={(event) => setPaidAt(event.target.value)}
                />
              </label>
            </div>

            <label>
              Notes (optional)
              <textarea
                rows={2}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Additional payment notes"
              />
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.25rem' }}>
              <button
                type="button"
                className="fee-header-button fee-header-secondary"
                disabled={savingPayment}
                onClick={() => setPaymentAccount(null)}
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
    </div>
  );
}
