'use client';

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CreditCard,
  FileCheck2,
  Download,
  Eye,
  FileCheck2,
  FilePlus,
  Layers,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import './fee-accounts.css';
import { openNotifications } from '@/components/portal/notification-center';
import { portalHref } from '@/lib/demo-data';
import {
  buildFeeStatementCsv,
  openPrintableFeeStatement,
  type StatementPeriodType,
} from '@/lib/fee-statement-print';
import { type PrintableReceiptInput } from '@/lib/receipt-print';
import { ReceiptPreviewModal } from '@/components/portal/receipt-preview-modal';
import {
  createFeeForStudents,
  createFeeStructure,
  deleteFeeStructure,
  approveFeePayment,
  generateFeeAccounts,
  listFeePayments,
  rejectFeePayment,
  listAcademicPeriods,
  listFeeAccounts,
  listFeeStructures,
  listPrograms,
  listStudents,
  recordFeePayment,
  updateFeeStructure,
  type AcademicPeriodRecord,
  type FeeAccountRecord,
  type FeeAccountStatus,
  type FeeCategory,
  type FeePaymentInput,
  type FeePaymentListRecord,
  type FeePaymentMethod,
  type FeePaymentRecord,
  type FeeStructureInput,
  type FeeStructureRecord,
  type FeeStructureStatus,
  type GenerateFeeAccountsResult,
  type ProgramRecord,
  type StudentRecord,
} from '@/lib/api';
import { listRequisitions } from '@/lib/requisitions-api';
import { openResource } from '@/lib/learning-api';

type AccountTrendRange = '6M' | '12M' | 'ALL';

const money = (value: number | string) =>
  `MWK ${Number(value || 0).toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const date = (value: string | null | undefined) => {
  if (!value) return 'Not set';

  const parsed = new Date(value);

  return Number.isNaN(parsed.getTime())
    ? 'Not set'
    : parsed.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
};

const dateInputValue = (value: string | null | undefined) => {
  if (!value) return '';

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return '';

  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

const compactMoney = (value: number) => `MK ${new Intl.NumberFormat('en-MW', {
  notation: 'compact',
  maximumFractionDigits: 1,
}).format(value)}`;

const dateTimeInputValue = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60_000);

  return local.toISOString().slice(0, 16);
};

const paymentMethodLabels: Record<FeePaymentMethod, string> = {
  CASH: 'Cash',
  BANK_TRANSFER: 'Bank Transfer',
  AIRTEL_MONEY: 'Airtel Money',
  TNM_MPAMBA: 'TNM Mpamba',
  OTHER: 'Other',
};

const feeCategoryLabels: Record<FeeCategory, string> = {
  TUITION: 'Tuition',
  REGISTRATION: 'Registration',
  EXAMINATION: 'Examination',
  LIBRARY: 'Library',
  ACCOMMODATION: 'Accommodation',
  OTHER: 'Other',
};

function AccountStatus({ status }: { status: FeeAccountStatus }) {
  return (
    <span
      className={`flow-status ${
        status === 'PAID'
          ? 'is-done'
          : status === 'OVERDUE'
            ? 'is-overdue'
            : ''
      }`}
    >
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </span>
  );
}

function StructureStatus({ status }: { status: FeeStructureStatus }) {
  return (
    <span
      className={`flow-status ${
        status === 'ACTIVE' ? 'is-done' : ''
      }`}
    >
      {status === 'ACTIVE' ? 'Active' : 'Inactive'}
    </span>
  );
}

interface FeeStructureFormState {
  name: string;
  description: string;
  category: FeeCategory;
  amount: string;
  academicPeriodId: string;
  scope: 'ALL' | 'PROGRAMME' | 'STUDENT';
  programId: string;
  studentId: string;
  dueDate: string;
  status: FeeStructureStatus;
}

interface PaymentFormState {
  amount: string;
  method: FeePaymentMethod;
  reference: string;
  paidAt: string;
  notes: string;
}

const emptyStructureForm: FeeStructureFormState = {
  name: '',
  description: '',
  category: 'OTHER',
  amount: '',
  academicPeriodId: '',
  scope: 'ALL',
  programId: '',
  studentId: '',
  dueDate: '',
  status: 'ACTIVE',
};

const emptyPaymentForm = (): PaymentFormState => ({
  amount: '',
  method: 'CASH',
  reference: '',
  paidAt: dateTimeInputValue(),
  notes: '',
});

async function listActiveStudents(): Promise<StudentRecord[]> {
  const firstPage = await listStudents({
    status: 'ACTIVE',
    page: 1,
    limit: 100,
  });

  if (firstPage.pagination.totalPages <= 1) return firstPage.students;

  const remainingPages = await Promise.all(
    Array.from({ length: firstPage.pagination.totalPages - 1 }, (_, index) =>
      listStudents({
        status: 'ACTIVE',
        page: index + 2,
        limit: 100,
      }),
    ),
  );

  return [
    ...firstPage.students,
    ...remainingPages.flatMap((page) => page.students),
  ];
}

function studentName(student: {
  user?: {
    firstName: string;
    middleName: string | null;
    surname: string;
  };
}) {
  return [
    student.user?.firstName,
    student.user?.middleName,
    student.user?.surname,
  ]
    .filter(Boolean)
    .join(' ');
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function downloadFeeAccountsReport(accounts: FeeAccountRecord[]) {
  const rows: (string | number)[][] = [
    ['Student', 'Student number', 'Email', 'Programme', 'Academic year', 'Academic period', 'Fee structure', 'Category', 'Total fees (MWK)', 'Amount paid (MWK)', 'Balance (MWK)', 'Status', 'Due date', 'Payments recorded'],
    ...accounts.map((account) => [
      studentName(account.student),
      account.student.studentNumber || '',
      account.student.user.email,
      account.student.program || '',
      account.feeStructure.academicPeriod.academicYear,
      account.feeStructure.academicPeriod.name,
      account.feeStructure.name,
      feeCategoryLabels[account.feeStructure.category],
      Number(account.amountDue),
      Number(account.amountPaid),
      Number(account.balance),
      account.status,
      date(account.feeStructure.dueDate),
      account.payments.length,
    ]),
  ];
  const csv = rows.map((row) => row.map((value) => {
    const safeValue = String(value ?? '').replace(/^[=+\-@]/, "'$&");
    return `"${safeValue.replaceAll('"', '""')}"`;
  }).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `hosom-fee-accounts-${new Date().toISOString().slice(0, 10)}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function buildPrintableReceipt(account: FeeAccountRecord, payment: FeePaymentRecord): PrintableReceiptInput | null {
  const receipt = payment.receipt;

  if (!receipt) {
    window.alert('A receipt is not available for this payment.');
    return null;
  }

  const fullStudentName = [
    account.student.user.firstName,
    account.student.user.middleName,
    account.student.user.surname,
  ]
    .filter(Boolean)
    .join(' ');

  return {
    receiptNumber: receipt.receiptNumber,
    subtitle: 'Official Fee Payment Receipt',
    amountLabel: 'Amount Received',
    amountValue: money(payment.amount),
    status: payment.status,
    outstandingBalance: money(account.balance),
    rows: [
      { label: 'Student', value: fullStudentName },
      { label: 'Student number', value: account.student.studentNumber || 'Not assigned' },
      { label: 'Email', value: account.student.user.email },
      { label: 'Fee structure', value: account.feeStructure.name },
      { label: 'Category', value: feeCategoryLabels[receipt.category] },
      { label: 'Academic period', value: account.feeStructure.academicPeriod.name },
      { label: 'Payment date', value: date(payment.paidAt) },
      { label: 'Payment method', value: paymentMethodLabels[payment.method] },
      { label: 'Reference', value: payment.reference || 'Not provided' },
    ],
  };
}

type FeeTab = 'verify' | 'accounts' | 'structures' | 'students' | 'insights';

export function FeeAccountsWorkspace() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<FeeAccountRecord[]>([]);
  const [feeStructures, setFeeStructures] = useState<FeeStructureRecord[]>([]);
  const [academicPeriods, setAcademicPeriods] = useState<AcademicPeriodRecord[]>([]);
  const [programs, setPrograms] = useState<ProgramRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [showStatementModal, setShowStatementModal] = useState(false);
  const [statementPeriodType, setStatementPeriodType] = useState<StatementPeriodType>('MONTHLY');
  const [statementMonth, setStatementMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [statementYear, setStatementYear] = useState(() => String(new Date().getFullYear()));
  const [statementFrom, setStatementFrom] = useState(() => {
    const start = new Date();
    start.setDate(start.getDate() - 6);
    return start.toISOString().slice(0, 10);
  });
  const [statementTo, setStatementTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [statementAccountId, setStatementAccountId] = useState<'ALL' | string>('ALL');
  const [statementFormat, setStatementFormat] = useState<'PDF' | 'CSV'>('PDF');
  const [pendingRequisitions, setPendingRequisitions] = useState(0);

  const [loading, setLoading] = useState(true);
  const [savingStructure, setSavingStructure] = useState(false);
  const [savingBulkFee, setSavingBulkFee] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [savingPayment, setSavingPayment] = useState(false);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [programFilter, setProgramFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [structureFilter, setStructureFilter] = useState('ALL');
  const [academicYearFilter, setAcademicYearFilter] = useState('CURRENT');
  const [accountPage, setAccountPage] = useState(1);
  const [trendRange, setTrendRange] = useState<AccountTrendRange>('6M');
  const [structureStatusFilter, setStructureStatusFilter] = useState('ALL');
  const [structurePage, setStructurePage] = useState(1);
  const [studentRosterSearch, setStudentRosterSearch] = useState('');
  const [studentRosterProgram, setStudentRosterProgram] = useState('ALL');
  const [studentRosterPage, setStudentRosterPage] = useState(1);

  const [selectedStructureId, setSelectedStructureId] = useState('');
  const [editingStructureId, setEditingStructureId] = useState<string | null>(null);

  const [showStructureForm, setShowStructureForm] = useState(false);
  const [showGenerateForm, setShowGenerateForm] = useState(false);
  const [showBulkFeeModal, setShowBulkFeeModal] = useState(false);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [bulkFeeForm, setBulkFeeForm] = useState({
    name: '',
    description: '',
    category: 'OTHER' as FeeCategory,
    amount: '',
    academicPeriodId: '',
    dueDate: '',
    status: 'ACTIVE' as FeeStructureStatus,
  });
  const [tab, setTab] = useState<FeeTab>('accounts');
  const [pendingPayments, setPendingPayments] = useState<FeePaymentListRecord[]>([]);
  const [reviewing, setReviewing] = useState<FeePaymentListRecord | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewMode, setReviewMode] = useState<'approve' | 'reject'>('approve');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [verifyMessage, setVerifyMessage] = useState('');

  const [paymentAccount, setPaymentAccount] = useState<FeeAccountRecord | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<PrintableReceiptInput | null>(null);
  const [paymentForm, setPaymentForm] = useState<PaymentFormState>(emptyPaymentForm);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  const [structureForm, setStructureForm] =
    useState<FeeStructureFormState>(emptyStructureForm);

  const [generationResult, setGenerationResult] =
    useState<GenerateFeeAccountsResult | null>(null);

  const activeStructures = useMemo(
    () => feeStructures.filter((structure) => structure.status === 'ACTIVE'),
    [feeStructures],
  );

  const feeScopeLocked = Boolean(
    editingStructureId &&
      feeStructures.find((structure) => structure.id === editingStructureId)?._count
        ?.accounts,
  );

  const filteredStructures = useMemo(() => {
    if (structureStatusFilter === 'ALL') return feeStructures;

    return feeStructures.filter(
      (structure) => structure.status === structureStatusFilter,
    );
  }, [feeStructures, structureStatusFilter]);

  const structurePageSize = 5;
  const structureTotalPages = Math.max(
    1,
    Math.ceil(filteredStructures.length / structurePageSize),
  );
  const structureCurrentPage = Math.min(structurePage, structureTotalPages);
  const paginatedStructures = useMemo(() => {
    const start = (structureCurrentPage - 1) * structurePageSize;
    return filteredStructures.slice(start, start + structurePageSize);
  }, [filteredStructures, structureCurrentPage]);

  const filteredStudents = useMemo(() => {
    const term = studentRosterSearch.trim().toLowerCase();

    return students.filter((student) => {
      const name = studentName(student).toLowerCase();
      const matchesSearch =
        !term ||
        name.includes(term) ||
        (student.studentNumber ?? '').toLowerCase().includes(term) ||
        (student.program ?? '').toLowerCase().includes(term);
      const selectedProgram = programs.find(
        (program) => program.id === studentRosterProgram,
      );
      const matchesProgram =
        studentRosterProgram === 'ALL' ||
        student.program === selectedProgram?.name;

      return matchesSearch && matchesProgram;
    });
  }, [programs, studentRosterProgram, studentRosterSearch, students]);

  const studentRosterPageSize = 5;
  const studentRosterTotalPages = Math.max(
    1,
    Math.ceil(filteredStudents.length / studentRosterPageSize),
  );
  const studentRosterCurrentPage = Math.min(
    studentRosterPage,
    studentRosterTotalPages,
  );
  const paginatedStudents = useMemo(() => {
    const start = (studentRosterCurrentPage - 1) * studentRosterPageSize;
    return filteredStudents.slice(start, start + studentRosterPageSize);
  }, [filteredStudents, studentRosterCurrentPage]);

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [
        accountRecords,
        structures,
        periods,
        programRecords,
        activeStudents,
      ] = await Promise.all([
        listFeeAccounts(),
        listFeeStructures(),
        listAcademicPeriods(),
        listPrograms(),
        listActiveStudents(),
      ]);

      setAccounts(accountRecords);
      setFeeStructures(structures);
      setAcademicPeriods(periods);
      setPrograms(programRecords);
      setStudents(activeStudents);

      try {
        const pending = await listFeePayments({ status: 'PENDING' });
        pending.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        setPendingPayments(pending);
        if (pending.length) setTab((current) => (current === 'accounts' ? 'verify' : current));
      } catch (pendingError) {
        setError(
          pendingError instanceof Error
            ? `Unable to load payments awaiting verification: ${pendingError.message}`
            : 'Unable to load payments awaiting verification.',
        );
      }

      try {
        const requisitions = await listRequisitions({
          status: 'PENDING_FINANCE',
          page: 1,
          limit: 1,
        });
        setPendingRequisitions(requisitions.total);
      } catch (requisitionError) {
        setError(
          requisitionError instanceof Error
            ? `Unable to load pending requisition alerts: ${requisitionError.message}`
            : 'Unable to load pending requisition alerts.',
        );
      }

      setSelectedStructureId((current) => {
        if (
          current &&
          structures.some(
            (item) => item.id === current && item.status === 'ACTIVE',
          )
        ) {
          return current;
        }

        return (
          structures.find((item) => item.status === 'ACTIVE')?.id ?? ''
        );
      });

      setPaymentAccount((current) =>
        current
          ? accountRecords.find((account) => account.id === current.id) ?? null
          : null,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load Finance data. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  async function handleReviewPayment() {
    if (!reviewing) return;
    const note = reviewNote.trim();
    if (reviewMode === 'reject' && note.length < 3) {
      setReviewError('Give the student a reason (at least 3 characters).');
      return;
    }
    setReviewBusy(true);
    setReviewError('');
    try {
      const name = [reviewing.studentFeeAccount.student.user.firstName, reviewing.studentFeeAccount.student.user.surname].join(' ');
      if (reviewMode === 'approve') {
        const result = await approveFeePayment(reviewing.id, note || undefined);
        setVerifyMessage(`Approved ${money(reviewing.amount)} from ${name}. Receipt ${result.receipt?.receiptNumber ?? ''} issued.`);
      } else {
        await rejectFeePayment(reviewing.id, note);
        setVerifyMessage(`Rejected the ${money(reviewing.amount)} payment from ${name}. They've been told why.`);
      }
      setReviewing(null);
      await loadData();
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Could not save the decision. Try again.');
    } finally {
      setReviewBusy(false);
    }
  }

  useEffect(() => {
    let active = true;

    queueMicrotask(() => {
      if (active) void loadData();
    });

    return () => {
      active = false;
    };
  }, [loadData]);

  const academicYears = useMemo(
    () => [...new Set(academicPeriods.map((period) => period.academicYear))]
      .sort((left, right) => right.localeCompare(left)),
    [academicPeriods],
  );
  const currentAcademicYear = academicPeriods.find((period) => period.isCurrent)?.academicYear
    ?? academicYears[0]
    ?? '';
  const selectedAcademicYear = academicYearFilter === 'CURRENT'
    ? currentAcademicYear
    : academicYearFilter === 'ALL'
      ? ''
      : academicYearFilter;
  const dashboardAccounts = useMemo(
    () => selectedAcademicYear
      ? accounts.filter((account) => account.feeStructure.academicPeriod.academicYear === selectedAcademicYear)
      : accounts,
    [accounts, selectedAcademicYear],
  );
  const programOptions = useMemo(
    () => [...new Set(accounts.map((account) => account.student.program).filter((program): program is string => Boolean(program)))]
      .sort((left, right) => left.localeCompare(right)),
    [accounts],
  );

  const filteredAccounts = useMemo(() => {
    const term = search.trim().toLowerCase();

    return dashboardAccounts.filter((account) => {
      const studentName = [
        account.student.user.firstName,
        account.student.user.middleName,
        account.student.user.surname,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      const matchesSearch =
        !term ||
        studentName.includes(term) ||
        (account.student.studentNumber ?? '').toLowerCase().includes(term) ||
        account.student.user.email.toLowerCase().includes(term) ||
        account.feeStructure.name.toLowerCase().includes(term) ||
        account.feeStructure.academicPeriod.name.toLowerCase().includes(term) ||
        (account.student.program ?? '').toLowerCase().includes(term);

      const matchesStatus =
        statusFilter === 'ALL' || account.status === statusFilter;
      const matchesProgram =
        programFilter === 'ALL' || account.student.program === programFilter;

      const matchesStructure =
        structureFilter === 'ALL' ||
        account.feeStructureId === structureFilter;

      return matchesSearch && matchesStatus && matchesStructure && matchesProgram;
    });
  }, [dashboardAccounts, programFilter, search, statusFilter, structureFilter]);

  const totals = useMemo(() => {
    return dashboardAccounts.reduce(
      (result, account) => {
        result.amountDue += Number(account.amountDue);
        result.amountPaid += Number(account.amountPaid);
        result.balance += Number(account.balance);

        return result;
      },
      {
        amountDue: 0,
        amountPaid: 0,
        balance: 0,
      },
    );
  }, [dashboardAccounts]);

  const trendData = useMemo(() => {
    const confirmedPayments = dashboardAccounts.flatMap((account) => account.payments
      .filter((payment) => payment.status === 'CONFIRMED')
      .map((payment) => ({ amount: Number(payment.amount), paidAt: payment.paidAt })));
    const now = new Date();
    const monthCount = trendRange === '6M' ? 6 : trendRange === '12M' ? 12 : undefined;
    const earliestPayment = confirmedPayments.reduce((earliest, payment) => {
      const timestamp = new Date(payment.paidAt).getTime();
      return Number.isFinite(timestamp) ? Math.min(earliest, timestamp) : earliest;
    }, Number.POSITIVE_INFINITY);
    const start = monthCount
      ? new Date(now.getFullYear(), now.getMonth() - monthCount + 1, 1)
      : Number.isFinite(earliestPayment)
        ? new Date(new Date(earliestPayment).getFullYear(), new Date(earliestPayment).getMonth(), 1)
        : new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const monthlyAmounts = new Map<string, number>();
    confirmedPayments.forEach((payment) => {
      const paidAt = new Date(payment.paidAt);
      if (!Number.isFinite(paidAt.getTime())) return;
      const key = `${paidAt.getFullYear()}-${String(paidAt.getMonth() + 1).padStart(2, '0')}`;
      monthlyAmounts.set(key, (monthlyAmounts.get(key) ?? 0) + payment.amount);
    });
    const months: { key: string; label: string; amount: number }[] = [];
    for (let cursor = new Date(start); cursor <= new Date(now.getFullYear(), now.getMonth(), 1); cursor.setMonth(cursor.getMonth() + 1)) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
      months.push({
        key,
        label: cursor.toLocaleDateString('en-GB', { month: 'short' }),
        amount: monthlyAmounts.get(key) ?? 0,
      });
    }
    return months;
  }, [dashboardAccounts, trendRange]);
  const chartMaximum = Math.max(...trendData.map((month) => month.amount), 1);
  const chartPoints = trendData.map((month, index) => {
    const x = trendData.length === 1 ? 323 : 66 + index * (514 / (trendData.length - 1));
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
  const accountPageSize = 5;
  const totalAccountPages = Math.max(1, Math.ceil(filteredAccounts.length / accountPageSize));
  const currentAccountPage = Math.min(accountPage, totalAccountPages);
  const pageAccounts = filteredAccounts.slice(
    (currentAccountPage - 1) * accountPageSize,
    currentAccountPage * accountPageSize,
  );
  const recentPayment = useMemo(
    () => dashboardAccounts.flatMap((account) => account.payments
      .filter((payment) => payment.status === 'CONFIRMED')
      .map((payment) => ({ account, payment })))
      .sort((left, right) => new Date(right.payment.paidAt).getTime() - new Date(left.payment.paidAt).getTime())[0],
    [dashboardAccounts],
  );
  const overdueAccounts = dashboardAccounts.filter((account) => account.status === 'OVERDUE').length;
  const accountsWithBalance = dashboardAccounts.filter((account) => Number(account.balance) > 0).length;

  function openCreateStructureForm() {
    setEditingStructureId(null);
    setStructureForm({
      ...emptyStructureForm,
      academicPeriodId:
        academicPeriods.find((period) => period.isCurrent)?.id ??
        academicPeriods[0]?.id ??
        '',
    });
    setShowStructureForm(true);
    setShowGenerateForm(false);
    setPaymentAccount(null);
    setError('');
    setNotice('');
  }

  function startIndividualFee(studentId: string) {
    setEditingStructureId(null);
    setStructureForm({
      ...emptyStructureForm,
      academicPeriodId:
        academicPeriods.find((period) => period.isCurrent)?.id ??
        academicPeriods[0]?.id ??
        '',
      scope: 'STUDENT',
      studentId,
    });
    setShowStructureForm(true);
    setShowGenerateForm(false);
    setPaymentAccount(null);
    setError('');
    setNotice('');
  }

  /** Opens the fee form already set to charge one student (from the student roster). */
  function startIndividualFee(studentId: string) {
    openCreateStructureForm();
    setStructureForm((current) => ({ ...current, scope: 'STUDENT', programId: '', studentId }));
  }

  async function handleDeleteStructure(structure: FeeStructureRecord) {
    if (
      !window.confirm(
        `Delete fee structure "${structure.name}"? This cannot be undone.`,
      )
    ) {
      return;
    }

    setNotice('');

    try {
      await deleteFeeStructure(structure.id);
      setNotice(`Fee structure "${structure.name}" has been deleted.`);
      await loadData();
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : 'Failed to delete fee structure.',
      );
    }
  }

  function openEditStructureForm(structure: FeeStructureRecord) {
    setEditingStructureId(structure.id);

    setStructureForm({
      name: structure.name,
      description: structure.description ?? '',
      category: structure.category,
      amount: String(structure.amount),
      academicPeriodId: structure.academicPeriodId,
      scope: structure.studentId
        ? 'STUDENT'
        : structure.programId
          ? 'PROGRAMME'
          : 'ALL',
      programId: structure.programId ?? '',
      studentId: structure.studentId ?? '',
      dueDate: dateInputValue(structure.dueDate),
      status: structure.status,
    });

    setShowStructureForm(true);
    setShowGenerateForm(false);
    setPaymentAccount(null);
    setError('');
    setNotice('');
  }

  function closeGenerateForm() {
    setShowGenerateForm(false);
  }

  function closeStructureForm() {
    setShowStructureForm(false);
    setEditingStructureId(null);
    setStructureForm(emptyStructureForm);
  }

  function closeGenerateForm() {
    setShowGenerateForm(false);
    setGenerationResult(null);
  }

  function toggleStudentSelection(studentId: string) {
    setSelectedStudentIds((current) =>
      current.includes(studentId)
        ? current.filter((id) => id !== studentId)
        : [...current, studentId],
    );
  }

  function togglePageStudentSelection() {
    const pageIds = paginatedStudents.map((student) => student.id);
    const allPageSelected =
      pageIds.length > 0 &&
      pageIds.every((id) => selectedStudentIds.includes(id));

    setSelectedStudentIds((current) =>
      allPageSelected
        ? current.filter((id) => !pageIds.includes(id))
        : [...new Set([...current, ...pageIds])],
    );
  }

  function openBulkFeeModal() {
    if (!selectedStudentIds.length) return;

    setBulkFeeForm({
      name: '',
      description: '',
      category: 'OTHER',
      amount: '',
      academicPeriodId:
        academicPeriods.find((period) => period.isCurrent)?.id ??
        academicPeriods[0]?.id ??
        '',
      dueDate: '',
      status: 'ACTIVE',
    });
    setShowBulkFeeModal(true);
    setShowStructureForm(false);
    setShowGenerateForm(false);
    setPaymentAccount(null);
    setError('');
    setNotice('');
  }

  function closeBulkFeeModal() {
    setShowBulkFeeModal(false);
  }

  async function handleSaveBulkFee(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const amount = Number(bulkFeeForm.amount);

    if (!selectedStudentIds.length) {
      setError('Select at least one active student.');
      return;
    }

    if (!bulkFeeForm.name.trim()) {
      setError('Enter a fee structure name.');
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid fee amount greater than zero.');
      return;
    }

    if (!bulkFeeForm.academicPeriodId) {
      setError('Select an academic period.');
      return;
    }

    setSavingBulkFee(true);
    setError('');
    setNotice('');

    try {
      const result = await createFeeForStudents({
        name: bulkFeeForm.name.trim(),
        description: bulkFeeForm.description.trim() || null,
        category: bulkFeeForm.category,
        amount,
        academicPeriodId: bulkFeeForm.academicPeriodId,
        dueDate: bulkFeeForm.dueDate || null,
        status: bulkFeeForm.status,
        studentIds: selectedStudentIds,
      });

      setShowBulkFeeModal(false);
      setSelectedStudentIds([]);
      setNotice(
        result.createdAccounts > 0
          ? `Created "${result.feeStructure.name}" and generated ${result.createdAccounts} student fee account(s).`
          : `Created fee structure "${result.feeStructure.name}" for ${result.studentCount} selected student(s).`,
      );
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to create fee for selected students.',
      );
    } finally {
      setSavingBulkFee(false);
    }
  }

  async function handleSaveStructure(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const amount = Number(structureForm.amount);

    if (!structureForm.name.trim()) {
      setError('Enter a fee structure name.');
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid fee amount greater than zero.');
      return;
    }

    if (!structureForm.academicPeriodId) {
      setError('Select an academic period.');
      return;
    }

    if (structureForm.scope === 'PROGRAMME' && !structureForm.programId) {
      setError('Select a programme for this fee structure.');
      return;
    }

    if (structureForm.scope === 'STUDENT' && !structureForm.studentId) {
      setError('Select an active student for this fee structure.');
      return;
    }

    const input: FeeStructureInput = {
      name: structureForm.name.trim(),
      description: structureForm.description.trim() || null,
      category: structureForm.category,
      amount,
      academicPeriodId: structureForm.academicPeriodId,
      programId:
        structureForm.scope === 'PROGRAMME' ? structureForm.programId : null,
      studentId:
        structureForm.scope === 'STUDENT' ? structureForm.studentId : null,
      dueDate: structureForm.dueDate
        ? new Date(`${structureForm.dueDate}T23:59:59`).toISOString()
        : null,
      status: structureForm.status,
    };

    setSavingStructure(true);
    setError('');
    setNotice('');

    try {
      if (editingStructureId) {
        await updateFeeStructure(editingStructureId, input);
        setNotice('Fee structure updated successfully.');
      } else {
        await createFeeStructure(input);
        setNotice('Fee structure created successfully.');
      }

      closeStructureForm();
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save the fee structure.',
      );
    } finally {
      setSavingStructure(false);
    }
  }

  async function handleToggleStructureStatus(structure: FeeStructureRecord) {
    const nextStatus: FeeStructureStatus =
      structure.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';

    const confirmed = window.confirm(
      nextStatus === 'INACTIVE'
        ? `Deactivate "${structure.name}"? It will no longer be available for generating new student fee accounts.`
        : `Activate "${structure.name}"? It will become available for generating student fee accounts.`,
    );

    if (!confirmed) return;

    setError('');
    setNotice('');

    try {
      await updateFeeStructure(structure.id, {
        status: nextStatus,
      });

      setNotice(
        nextStatus === 'ACTIVE'
          ? 'Fee structure activated successfully.'
          : 'Fee structure deactivated successfully.',
      );

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to update fee structure status.',
      );
    }
  }

  async function handleGenerateAccounts() {
    if (!selectedStructureId) {
      setError('Select an active fee structure first.');
      return;
    }

    setGenerating(true);
    setError('');
    setNotice('');
    setGenerationResult(null);

    try {
      const result = await generateFeeAccounts(selectedStructureId);

      setGenerationResult(result);
      if (result.eligibleStudents === 0) {
        setError(`${result.message} Students must be enrolled in this fee's academic period (and programme) first.`);
      } else {
        setNotice(
          `${result.created} new account${result.created === 1 ? '' : 's'} created` +
            (result.skipped ? `, ${result.skipped} student${result.skipped === 1 ? '' : 's'} already had one.` : '.'),
        );
        setTab('accounts');
      }
      setShowGenerateForm(false);

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to generate student fee accounts.',
      );
    } finally {
      setGenerating(false);
    }
  }

  function openNewFeeAccountAction() {
    if (!activeStructures.length) {
      openCreateStructureForm();
      return;
    }

    setShowGenerateForm(true);
    setShowStructureForm(false);
    setPaymentAccount(null);
    setError('');
    setNotice('');
    setGenerationResult(null);
  }

  /** Opens "Generate accounts" with this fee already chosen. */
  function openGenerateFor(structureId: string) {
    setSelectedStructureId(structureId);
    setShowGenerateForm(true);
    setShowStructureForm(false);
    setPaymentAccount(null);
    setError('');
    setNotice('');
    setGenerationResult(null);
  }

  /** Opens "Generate accounts" with this fee already chosen. */
  function openGenerateFor(structureId: string) {
    setSelectedStructureId(structureId);
    setShowGenerateForm(true);
    setShowStructureForm(false);
    setPaymentAccount(null);
    setError('');
    setNotice('');
    setGenerationResult(null);
  }

  function viewAllAccounts() {
    setTab('accounts');
    setSearch('');
    setSearchInput('');
    setProgramFilter('ALL');
    setStatusFilter('ALL');
    setStructureFilter('ALL');
    setAcademicYearFilter('ALL');
    setAccountPage(1);
    window.requestAnimationFrame(() => {
      document
        .getElementById('student-fee-accounts')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function goToFinanceSection(section: string) {
    router.push(portalHref('finance', section));
  }

  function openPaymentForm(account: FeeAccountRecord) {
    setPaymentAccount(account);
    setPaymentForm({
      ...emptyPaymentForm(),
      amount: Number(account.balance).toFixed(2),
    });
    setShowStructureForm(false);
    setShowGenerateForm(false);
    setError('');
    setNotice('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function closePaymentForm() {
    setPaymentAccount(null);
    setPaymentForm(emptyPaymentForm());
  }

  async function handleRecordPayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!paymentAccount) return;

    const amount = Number(paymentForm.amount);
    const outstandingBalance = Number(paymentAccount.balance);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid payment amount greater than zero.');
      return;
    }

    if (amount > outstandingBalance) {
      setError(
        `The payment cannot exceed the outstanding balance of ${money(outstandingBalance)}.`,
      );
      return;
    }

    if (!paymentForm.paidAt) {
      setError('Select the payment date.');
      return;
    }

    const parsedPaidAt = new Date(paymentForm.paidAt);

    if (Number.isNaN(parsedPaidAt.getTime())) {
      setError('Enter a valid payment date and time.');
      return;
    }

    const input: FeePaymentInput = {
      amount,
      method: paymentForm.method,
      reference: paymentForm.reference.trim() || null,
      paidAt: parsedPaidAt.toISOString(),
      notes: paymentForm.notes.trim() || null,
    };

    const accountId = paymentAccount.id;

    setSavingPayment(true);
    setError('');
    setNotice('');

    try {
      await recordFeePayment(accountId, input);

      closePaymentForm();

      setNotice(
        'Payment recorded successfully. The receipt is available in the account payment history.',
      );

      await loadData();
      setExpandedHistoryId(accountId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to record the payment.',
      );
    } finally {
      setSavingPayment(false);
    }
  }

  return (
    <div className="workflow-page fee-accounts-dashboard">
      <header className="fee-accounts-header">
        <div className="fee-accounts-title">
          <span className="fee-accounts-title-icon"><Users aria-hidden="true" /></span>
          <div>
            <p className="eyebrow">FINANCE · STUDENT ACCOUNTS</p>
            <h1>Fee Accounts</h1>
            {/* <p>Manage fee structures, student accounts, payments due and outstanding balances.</p> */}
          </div>
        </div>
        <div className="fee-accounts-header-actions">
          <label className="fee-year-filter">
            <span>Academic year</span>
            <select
              aria-label="Filter by academic year"
              value={selectedAcademicYear || 'ALL'}
              onChange={(event) => {
                setAcademicYearFilter(event.target.value);
                setAccountPage(1);
              }}
            >
              <option value="ALL">All academic years</option>
              {academicYears.map((year) => <option value={year} key={year}>{year}</option>)}
            </select>
          </label>
          <button
            type="button"
            className="fee-header-button fee-header-secondary"
            onClick={() => downloadFeeAccountsReport(dashboardAccounts)}
            disabled={loading || dashboardAccounts.length === 0}
          >
            <Download size={15} aria-hidden="true" /> Export Report
          </button>
          <button
            type="button"
            className="fee-header-button fee-header-secondary"
            onClick={openCreateStructureForm}
            disabled={loading || academicPeriods.length === 0}
          >
            <Plus size={15} aria-hidden="true" /> Create Fee Structure
          </button>
          <button
            type="button"
            className="fee-header-button fee-header-primary"
            onClick={openNewFeeAccountAction}
            disabled={loading || academicPeriods.length === 0}
          >
            <Plus size={16} aria-hidden="true" /> Generate Accounts
          </button>
        </div>
      </header>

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

      {academicPeriods.length === 0 && !loading && (
        <p className="flow-hint" role="status">
          No academic periods are available. An academic period must exist
          before you can create a fee structure.
        </p>
      )}

      <section className="fee-account-metrics" aria-label="Fee account summary">
        <article className="fee-account-metric fee-metric-blue">
          <span><Users aria-hidden="true" /></span>
          <div><small>Total Fee Accounts</small><strong>{loading ? '…' : dashboardAccounts.length.toLocaleString('en-GB')}</strong><em>Accounts in selected year</em></div>
        </article>
        <article className="fee-account-metric fee-metric-green">
          <span><Wallet aria-hidden="true" /></span>
          <div><small>Total Amount Due</small><strong>{loading ? '…' : money(totals.amountDue)}</strong><em>Across selected accounts</em></div>
        </article>
        <article className="fee-account-metric fee-metric-orange">
          <span><CheckCircle2 aria-hidden="true" /></span>
          <div><small>Total Amount Paid</small><strong>{loading ? '…' : money(totals.amountPaid)}</strong><em>Recorded payments</em></div>
        </article>
        <article className="fee-account-metric fee-metric-purple">
          <span><AlertTriangle aria-hidden="true" /></span>
          <div><small>Outstanding Balance</small><strong>{loading ? '…' : money(totals.balance)}</strong><em>Due from students</em></div>
        </article>
      </section>

      <nav className="fa-steps" aria-label="Fee workflow">
        <button type="button" className={activeStructures.length ? 'done' : 'next'} onClick={() => (feeStructures.length ? setTab('structures') : openCreateStructureForm())}>
          <span className="fa-step-num">{activeStructures.length ? <CheckCircle2 size={16} aria-hidden="true" /> : 1}</span>
          <span><strong>Define fees</strong><small>{activeStructures.length ? `${activeStructures.length} active fee${activeStructures.length === 1 ? '' : 's'}` : 'Set amounts, period and who pays'}</small></span>
        </button>
        <span className="fa-step-arrow" aria-hidden="true"><ChevronRight size={16} /></span>
        <button type="button" className={accounts.length ? 'done' : activeStructures.length ? 'next' : ''} onClick={openNewFeeAccountAction} disabled={loading || academicPeriods.length === 0}>
          <span className="fa-step-num">{accounts.length ? <CheckCircle2 size={16} aria-hidden="true" /> : 2}</span>
          <span><strong>Generate accounts</strong><small>{accounts.length ? `${accounts.length} student account${accounts.length === 1 ? '' : 's'}` : 'Bill enrolled students'}</small></span>
        </button>
        <span className="fa-step-arrow" aria-hidden="true"><ChevronRight size={16} /></span>
        <button type="button" className={pendingPayments.length || accountsWithBalance ? 'next' : accounts.length ? 'done' : ''} onClick={() => (pendingPayments.length ? setTab('verify') : viewAllAccounts())}>
          <span className="fa-step-num">{accounts.length && !accountsWithBalance ? <CheckCircle2 size={16} aria-hidden="true" /> : 3}</span>
          <span><strong>Collect payments</strong><small>{pendingPayments.length ? `${pendingPayments.length} payment${pendingPayments.length === 1 ? '' : 's'} to verify` : accounts.length ? `${accountsWithBalance} with a balance · ${overdueAccounts} overdue` : 'Record payments, issue receipts'}</small></span>
        </button>
      </nav>

      <div className="fa-tabs" role="tablist" aria-label="Fee account views">
        {([
          ['verify', 'Verify payments', pendingPayments.length],
          ['accounts', 'Student accounts', dashboardAccounts.length],
          ['structures', 'Fee structures', feeStructures.length],
          ['students', 'Students', students.length],
          ['insights', 'Collections & alerts', null],
        ] as [FeeTab, string, number | null][]).map(([key, label, count]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>
            {label}
            {count !== null && <span className={`fa-tab-count${key === 'verify' && count > 0 ? ' alert' : ''}`}>{count}</span>}
          </button>
        ))}
      </div>

      {showStructureForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingStructureId ? 'Edit Fee Structure' : 'Create Fee Structure'}
          onClick={(event) => {
            if (event.target === event.currentTarget && !savingStructure) {
              closeStructureForm();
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
            id="fee-structure-form"
            className="flow-form"
            onSubmit={handleSaveStructure}
            style={{
              width: '100%',
              maxWidth: '42rem',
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
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '1rem',
                paddingBottom: '1rem',
                borderBottom: '1px solid #e2e8f0',
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    color: '#64748b',
                    marginBottom: '0.25rem',
                  }}
                >
                  Fee Structure
                </div>
                <h3 style={{ margin: 0 }}>
                  {editingStructureId ? 'Edit Fee Structure' : 'Create Fee Structure'}
                </h3>
              </div>

              <button
                type="button"
                onClick={closeStructureForm}
                disabled={savingStructure}
                aria-label="Close fee structure modal"
                style={{
                  width: '2rem',
                  height: '2rem',
                  borderRadius: '9999px',
                  border: '1px solid #e2e8f0',
                  backgroundColor: '#f8fafc',
                  color: '#475569',
                  fontSize: '1.1rem',
                  lineHeight: 1,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                ×
              </button>
            </div>

            {error && (
              <p className="flow-hint" role="alert" style={{ margin: 0 }}>
                {error}
              </p>
            )}

            <p style={{ margin: 0 }}>
              Define the fee amount and the academic period to which this fee
              applies. Individual student charges are billed in addition to any
              programme fee.
            </p>

            <div className="flow-fields">
              <label className="flow-field">
                Fee structure name *
                <input
                  type="text"
                  value={structureForm.name}
                  onChange={(event) =>
                    setStructureForm((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  placeholder="e.g. Semester 1 Tuition Fee"
                  maxLength={150}
                  required
                />
              </label>

              <label className="flow-field">
                Fee category *
                <select
                  value={structureForm.category}
                  onChange={(event) =>
                    setStructureForm((current) => ({
                      ...current,
                      category: event.target.value as FeeCategory,
                    }))
                  }
                  required
                >
                  {Object.entries(feeCategoryLabels).map(([value, label]) => (
                    <option value={value} key={value}>{label}</option>
                  ))}
                </select>
                <small>Issued receipts inherit and keep this category.</small>
              </label>

              <label className="flow-field">
                Fee amount (MWK) *
                <input
                  type="number"
                  value={structureForm.amount}
                  onChange={(event) =>
                    setStructureForm((current) => ({
                      ...current,
                      amount: event.target.value,
                    }))
                  }
                  placeholder="Enter fee amount"
                  min="0.01"
                  step="0.01"
                  required
                />
              </label>

              <label className="flow-field">
                Academic period *
                <select
                  value={structureForm.academicPeriodId}
                  onChange={(event) =>
                    setStructureForm((current) => ({
                      ...current,
                      academicPeriodId: event.target.value,
                    }))
                  }
                  placeholder="Enter fee amount"
                  min="0.01"
                  step="0.01"
                  required
                >
                  <option value="">Select academic period</option>

                  {academicPeriods.map((period) => (
                    <option key={period.id} value={period.id}>
                      {period.name} · {period.academicYear} · {period.semester}
                      {period.isCurrent ? ' (Current)' : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flow-field">
                Fee applies to *
                <select
                  value={structureForm.scope}
                  disabled={feeScopeLocked}
                  onChange={(event) =>
                    setStructureForm((current) => ({
                      ...current,
                      scope: event.target.value as FeeStructureFormState['scope'],
                      programId: '',
                      studentId: '',
                    }))
                  }
                  required
                >
                  <option value="ALL">All active students</option>
                  <option value="PROGRAMME">A programme</option>
                  <option value="STUDENT">One student</option>
                </select>
                {feeScopeLocked && (
                  <small>
                    Recipients cannot be changed after fee accounts have been
                    generated. Create a new fee structure to change the scope.
                  </small>
                )}
              </label>

              {structureForm.scope === 'PROGRAMME' && (
                <label className="flow-field">
                  Programme *
                  <select
                    value={structureForm.programId}
                    disabled={feeScopeLocked}
                    onChange={(event) =>
                      setStructureForm((current) => ({
                        ...current,
                        programId: event.target.value,
                      }))
                    }
                    required
                  >
                    <option value="">Select programme</option>

                    {programs
                      .filter((program) => program.isActive)
                      .map((program) => (
                        <option key={program.id} value={program.id}>
                          {program.code} · {program.name}
                        </option>
                      ))}
                  </select>
                </label>
              )}

              {structureForm.scope === 'STUDENT' && (
                <label className="flow-field">
                  Active student *
                  <select
                    value={structureForm.studentId}
                    onChange={(event) =>
                      setStructureForm((current) => ({
                        ...current,
                        studentId: event.target.value,
                      }))
                    }
                    required
                    disabled={
                      feeScopeLocked ||
                      (!students.length && !structureForm.studentId)
                    }
                  >
                    <option value="">Select enrolled student</option>
                    {(() => {
                      const selectedStructure = feeStructures.find(
                        (structure) => structure.id === editingStructureId,
                      );
                      const selectedStudent = selectedStructure?.student;

                      if (
                        !selectedStudent ||
                        students.some((student) => student.id === selectedStudent.id)
                      ) {
                        return null;
                      }

                      return (
                        <option value={selectedStudent.id}>
                          {studentName(selectedStudent) || 'Name unavailable'} ·{' '}
                          {selectedStudent.studentNumber || 'No student number'} ·
                          {' '}
                          {selectedStudent.status === 'ACTIVE'
                            ? 'Unavailable'
                            : 'Inactive'}
                        </option>
                      );
                    })()}
                    {students.map((student) => (
                      <option key={student.id} value={student.id}>
                        {studentName(student) || 'Name unavailable'} ·{' '}
                        {student.studentNumber || 'No student number'} ·{' '}
                        {student.program || 'Programme not specified'}
                      </option>
                    ))}
                  </select>
                  {!students.length && !structureForm.studentId && (
                    <small>No active enrolled students are available.</small>
                  )}
                </label>
              )}

              <label className="flow-field">
                Payment due date
                <input
                  type="date"
                  value={structureForm.dueDate}
                  onChange={(event) =>
                    setStructureForm((current) => ({
                      ...current,
                      dueDate: event.target.value,
                    }))
                  }
                />
              </label>

              <label className="flow-field">
                Status
                <select
                  value={structureForm.status}
                  onChange={(event) =>
                    setStructureForm((current) => ({
                      ...current,
                      status: event.target.value as FeeStructureStatus,
                    }))
                  }
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </label>

              <label className="flow-field">
                Description
                <textarea
                  value={structureForm.description}
                  onChange={(event) =>
                    setStructureForm((current) => ({
                      ...current,
                      description: event.target.value,
                    }))
                  }
                  placeholder="Optional fee description"
                  rows={3}
                  maxLength={500}
                />
              </label>
            </div>

            <div className="flow-actions">
              <button
                type="submit"
                className="flow-button"
                disabled={savingStructure}
              >
                {savingStructure
                  ? 'Saving…'
                  : editingStructureId
                    ? 'Save Changes'
                    : 'Create Fee Structure'}
              </button>

              <label className="flow-field">
                Payment due date
                <input
                  type="date"
                  value={structureForm.dueDate}
                  onChange={(event) =>
                    setStructureForm((current) => ({
                      ...current,
                      dueDate: event.target.value,
                    }))
                  }
                />
              </label>

            <div className="flow-actions">
              <button
                type="submit"
                className="flow-button"
                disabled={savingStructure}
              >
                {savingStructure
                  ? 'Saving…'
                  : editingStructureId
                    ? 'Save Changes'
                    : 'Create Fee Structure'}
              </button>

              <button
                type="button"
                className="flow-outline"
                onClick={closeStructureForm}
                disabled={savingStructure}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {showGenerateForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="New Fee Account"
          onClick={(event) => {
            if (event.target === event.currentTarget && !generating) {
              closeGenerateForm();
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
            id="fee-generation-form"
            className="flow-form"
            onSubmit={(event) => {
              event.preventDefault();
              void handleGenerateAccounts();
            }}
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
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '1rem',
                paddingBottom: '1rem',
                borderBottom: '1px solid #e2e8f0',
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    color: '#64748b',
                    marginBottom: '0.25rem',
                  }}
                >
                  Fee Accounts
                </div>
                <h3 style={{ margin: 0 }}>Generate student fee accounts</h3>
              </div>

              <button
                type="button"
                onClick={closeGenerateForm}
                disabled={generating}
                aria-label="Close fee account modal"
                style={{
                  width: '2rem',
                  height: '2rem',
                  borderRadius: '9999px',
                  border: '1px solid #e2e8f0',
                  backgroundColor: '#f8fafc',
                  color: '#475569',
                  fontSize: '1.1rem',
                  lineHeight: 1,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                ×
              </button>
            </div>

            {error && (
              <p className="flow-hint" role="alert" style={{ margin: 0 }}>
                {error}
              </p>
            )}

            <p style={{ margin: 0 }}>
              Generate separate fee accounts for active students within the
              selected fee scope. Individual fees are additional to programme
              fees, and existing accounts are not duplicated.
            </p>

            <div className="flow-fields">
              <label className="flow-field">
                Active fee structure
                <select
                  value={selectedStructureId}
                  onChange={(event) => setSelectedStructureId(event.target.value)}
                  required
                  disabled={!activeStructures.length || generating}
                >
                  <option value="">Select an active fee structure</option>

                  {activeStructures.map((structure) => (
                    <option key={structure.id} value={structure.id}>
                      {structure.name} · {structure.academicPeriod.name} ·{' '}
                      {money(Number(structure.amount))}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {activeStructures.length === 0 && (
              <p className="flow-hint">
                No active fee structures are available. Create or activate a fee
                structure first.
              </p>
            )}

            <div className="flow-actions">
              <button
                type="submit"
                className="flow-button"
                disabled={!selectedStructureId || generating}
              >
                {generating ? 'Generating accounts…' : 'Generate Accounts'}
              </button>

              <button
                type="button"
                className="flow-outline"
                onClick={closeGenerateForm}
                disabled={generating}
              >
                Cancel
              </button>
            </div>

            {generationResult && (
              <div className="flow-hint" role="status">
                <strong>Generation summary</strong>
                <p>Eligible students: {generationResult.eligibleStudents}</p>
                <p>Accounts created: {generationResult.created}</p>
                <p>Existing accounts skipped: {generationResult.skipped}</p>
              </div>
            )}
          </form>
        </div>
      )}

      {showBulkFeeModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create Fee for Selected Students"
          onClick={(event) => {
            if (event.target === event.currentTarget && !savingBulkFee) {
              closeBulkFeeModal();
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
            id="bulk-student-fee-form"
            className="flow-form"
            onSubmit={handleSaveBulkFee}
            style={{
              width: '100%',
              maxWidth: '40rem',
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
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '1rem',
                paddingBottom: '1rem',
                borderBottom: '1px solid #e2e8f0',
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    color: '#64748b',
                    marginBottom: '0.25rem',
                  }}
                >
                  Bulk Student Fee
                </div>
                <h3 style={{ margin: 0 }}>
                  Create Fee for {selectedStudentIds.length} Selected Student
                  {selectedStudentIds.length === 1 ? '' : 's'}
                </h3>
              </div>

              <button
                type="button"
                onClick={closeBulkFeeModal}
                disabled={savingBulkFee}
                aria-label="Close bulk fee modal"
                style={{
                  width: '2rem',
                  height: '2rem',
                  borderRadius: '9999px',
                  border: '1px solid #e2e8f0',
                  backgroundColor: '#f8fafc',
                  color: '#475569',
                  fontSize: '1.1rem',
                  lineHeight: 1,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                ×
              </button>
            </div>

            {error && (
              <p className="flow-hint" role="alert" style={{ margin: 0 }}>
                {error}
              </p>
            )}

            <p style={{ margin: 0 }}>
              Create a fee structure and immediately generate fee accounts for
              all {selectedStudentIds.length} selected active student
              {selectedStudentIds.length === 1 ? '' : 's'}.
            </p>

            <div className="flow-fields">
              <label className="flow-field">
                Fee structure name *
                <input
                  type="text"
                  value={bulkFeeForm.name}
                  onChange={(event) =>
                    setBulkFeeForm((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  placeholder="e.g. Lab & Practical Fee"
                  maxLength={150}
                  required
                />
              </label>

              <label className="flow-field">
                Fee category *
                <select
                  value={bulkFeeForm.category}
                  onChange={(event) =>
                    setBulkFeeForm((current) => ({
                      ...current,
                      category: event.target.value as FeeCategory,
                    }))
                  }
                  required
                >
                  {Object.entries(feeCategoryLabels).map(([value, label]) => (
                    <option value={value} key={value}>{label}</option>
                  ))}
                </select>
              </label>

              <label className="flow-field">
                Fee amount (MWK) *
                <input
                  type="number"
                  value={bulkFeeForm.amount}
                  onChange={(event) =>
                    setBulkFeeForm((current) => ({
                      ...current,
                      amount: event.target.value,
                    }))
                  }
                  placeholder="Enter fee amount"
                  min="0.01"
                  step="0.01"
                  required
                />
              </label>

              <label className="flow-field">
                Academic period *
                <select
                  value={bulkFeeForm.academicPeriodId}
                  onChange={(event) =>
                    setBulkFeeForm((current) => ({
                      ...current,
                      academicPeriodId: event.target.value,
                    }))
                  }
                  required
                >
                  <option value="">Select academic period</option>
                  {academicPeriods.map((period) => (
                    <option key={period.id} value={period.id}>
                      {period.name} · {period.academicYear} · {period.semester}
                      {period.isCurrent ? ' (Current)' : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flow-field">
                Payment due date
                <input
                  type="date"
                  value={bulkFeeForm.dueDate}
                  onChange={(event) =>
                    setBulkFeeForm((current) => ({
                      ...current,
                      dueDate: event.target.value,
                    }))
                  }
                />
              </label>

              <label className="flow-field">
                Status
                <select
                  value={bulkFeeForm.status}
                  onChange={(event) =>
                    setBulkFeeForm((current) => ({
                      ...current,
                      status: event.target.value as FeeStructureStatus,
                    }))
                  }
                >
                  <option value="ACTIVE">Active (generate accounts now)</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </label>

              <label className="flow-field">
                Description
                <textarea
                  value={bulkFeeForm.description}
                  onChange={(event) =>
                    setBulkFeeForm((current) => ({
                      ...current,
                      description: event.target.value,
                    }))
                  }
                  placeholder="Optional fee description"
                  rows={3}
                  maxLength={500}
                />
              </label>
            </div>

            <div className="flow-actions">
              <button
                type="submit"
                className="flow-button"
                disabled={savingBulkFee}
              >
                {savingBulkFee
                  ? 'Creating…'
                  : `Create Fee for ${selectedStudentIds.length} Student${selectedStudentIds.length === 1 ? '' : 's'}`}
              </button>

              <button
                type="button"
                className="flow-outline"
                onClick={closeBulkFeeModal}
                disabled={savingBulkFee}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {paymentAccount && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Record Student Payment"
          onClick={(event) => {
            if (event.target === event.currentTarget && !savingPayment) {
              closePaymentForm();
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
              maxWidth: '38rem',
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
              gap: '1.25rem',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '1rem',
                paddingBottom: '1rem',
                borderBottom: '1px solid #e2e8f0',
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    color: '#64748b',
                    marginBottom: '0.25rem',
                  }}
                >
                  Fee Collection
                </div>
                <h3
                  style={{
                    margin: 0,
                    fontSize: '1.2rem',
                    fontWeight: 700,
                    color: '#0f172a',
                  }}
                >
                  Record Student Payment
                </h3>
                <p
                  style={{
                    margin: '0.35rem 0 0',
                    fontSize: '0.9rem',
                    fontWeight: 600,
                    color: '#334155',
                  }}
                >
                  {paymentAccount.student.user.firstName}{' '}
                  {paymentAccount.student.user.middleName
                    ? `${paymentAccount.student.user.middleName} `
                    : ''}
                  {paymentAccount.student.user.surname}
                </p>
                <p
                  style={{
                    margin: '0.15rem 0 0',
                    fontSize: '0.8rem',
                    color: '#64748b',
                  }}
                >
                  Student number:{' '}
                  {paymentAccount.student.studentNumber || 'Not assigned'}
                </p>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                }}
              >
                <AccountStatus status={paymentAccount.status} />
                <button
                  type="button"
                  onClick={closePaymentForm}
                  disabled={savingPayment}
                  aria-label="Close payment modal"
                  style={{
                    width: '2rem',
                    height: '2rem',
                    borderRadius: '9999px',
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#f8fafc',
                    color: '#475569',
                    fontSize: '1.1rem',
                    lineHeight: 1,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  ×
                </button>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: '0.75rem',
              }}
            >
              <div
                style={{
                  padding: '0.75rem 0.9rem',
                  borderRadius: '0.625rem',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                }}
              >
                <span
                  style={{
                    display: 'block',
                    fontSize: '0.72rem',
                    color: '#64748b',
                    marginBottom: '0.25rem',
                  }}
                >
                  Amount due
                </span>
                <strong style={{ fontSize: '0.95rem', color: '#0f172a' }}>
                  {money(paymentAccount.amountDue)}
                </strong>
              </div>

              <div
                style={{
                  padding: '0.75rem 0.9rem',
                  borderRadius: '0.625rem',
                  backgroundColor: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                }}
              >
                <span
                  style={{
                    display: 'block',
                    fontSize: '0.72rem',
                    color: '#15803d',
                    marginBottom: '0.25rem',
                  }}
                >
                  Already paid
                </span>
                <strong style={{ fontSize: '0.95rem', color: '#166534' }}>
                  {money(paymentAccount.amountPaid)}
                </strong>
              </div>

              <div
                style={{
                  padding: '0.75rem 0.9rem',
                  borderRadius: '0.625rem',
                  backgroundColor: '#fffbeb',
                  border: '1px solid #fde68a',
                }}
              >
                <span
                  style={{
                    display: 'block',
                    fontSize: '0.72rem',
                    color: '#b45309',
                    marginBottom: '0.25rem',
                  }}
                >
                  Outstanding
                </span>
                <strong style={{ fontSize: '0.95rem', color: '#92400e' }}>
                  {money(paymentAccount.balance)}
                </strong>
              </div>
            </div>

          {Number(paymentAccount.balance) <= 0 ? (
            <p className="flow-success">
              This fee account has no outstanding balance. No further payment
              can be recorded.
            </p>
          ) : paymentAccount.status === 'CLOSED' ? (
            <p className="flow-hint">
              This fee account is closed. Payments cannot be recorded against it.
            </p>
          ) : (
            <>
              <div className="flow-fields">
                <label className="flow-field">
                  Payment amount (MWK) *
                  <input
                    type="number"
                    value={paymentForm.amount}
                    onChange={(event) =>
                      setPaymentForm((current) => ({
                        ...current,
                        amount: event.target.value,
                      }))
                    }
                    min="0.01"
                    max={Number(paymentAccount.balance)}
                    step="0.01"
                    required
                  />
                </label>

                <label className="flow-field">
                  Payment method *
                  <select
                    value={paymentForm.method}
                    onChange={(event) =>
                      setPaymentForm((current) => ({
                        ...current,
                        method: event.target.value as FeePaymentMethod,
                      }))
                    }
                    required
                  >
                    <option value="CASH">Cash</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="AIRTEL_MONEY">Airtel Money</option>
                    <option value="TNM_MPAMBA">TNM Mpamba</option>
                    <option value="OTHER">Other</option>
                  </select>
                </label>

                <label className="flow-field">
                  Payment date and time *
                  <input
                    type="datetime-local"
                    value={paymentForm.paidAt}
                    onChange={(event) =>
                      setPaymentForm((current) => ({
                        ...current,
                        paidAt: event.target.value,
                      }))
                    }
                    required
                  />
                </label>

                <label className="flow-field">
                  Payment reference
                  <input
                    type="text"
                    value={paymentForm.reference}
                    onChange={(event) =>
                      setPaymentForm((current) => ({
                        ...current,
                        reference: event.target.value,
                      }))
                    }
                    placeholder="Transaction ID or reference"
                    maxLength={100}
                  />
                </label>

                <label className="flow-field">
                  Notes
                  <textarea
                    value={paymentForm.notes}
                    onChange={(event) =>
                      setPaymentForm((current) => ({
                        ...current,
                        notes: event.target.value,
                      }))
                    }
                    placeholder="Optional payment notes"
                    rows={3}
                    maxLength={500}
                  />
                </label>
              </div>

              <p className="flow-hint">
                The payment amount cannot exceed the outstanding balance.
                A receipt will be generated automatically after a successful
                payment.
              </p>

              <div className="flow-actions">
                <button
                  type="submit"
                  className="flow-button"
                  disabled={savingPayment}
                >
                  {savingPayment ? 'Recording payment…' : 'Record Payment'}
                </button>

                <button
                  type="button"
                  className="flow-outline"
                  onClick={closePaymentForm}
                  disabled={savingPayment}
                >
                  Cancel
                </button>
              </div>
            </>
          )}
          </form>
        </div>
      )}

      {tab === 'accounts' && (
        <section className="fa-panel">
          <article className="fee-account-panel fee-account-register" id="student-fee-accounts">
            <div className="fee-account-panel-heading fee-register-heading">
              <div><h2><Users aria-hidden="true" /> Student Fee Accounts</h2><p>{filteredAccounts.length.toLocaleString('en-GB')} accounts match the selected filters</p></div>
              <button type="button" className="fee-refresh-button" onClick={() => { setLoading(true); void loadData(); }} disabled={loading}>
                <RefreshCw size={14} aria-hidden="true" /> {loading ? 'Refreshing…' : 'Refresh'}
              </button>
            </div>

            <div className="fee-account-filters">
              <label className="fee-search-box">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search fee accounts"
                  placeholder="Search by student name, ID, email or fee..."
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                />
              </label>
              <label>
                <span className="sr-only">Programme</span>
                <select aria-label="Filter by programme" value={programFilter} onChange={(event) => { setProgramFilter(event.target.value); setAccountPage(1); }}>
                  <option value="ALL">All Programmes</option>
                  {programOptions.map((program) => <option value={program} key={program}>{program}</option>)}
                </select>
              </label>
              <label>
                <span className="sr-only">Account status</span>
                <select aria-label="Filter by account status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setAccountPage(1); }}>
                  <option value="ALL">All Statuses</option>
                  <option value="OPEN">Open</option>
                  <option value="PAID">Paid</option>
                  <option value="OVERDUE">Overdue</option>
                  <option value="CLOSED">Closed</option>
                </select>
              </label>
              <label>
                <span className="sr-only">Fee structure</span>
                <select aria-label="Filter by fee structure" value={structureFilter} onChange={(event) => { setStructureFilter(event.target.value); setAccountPage(1); }}>
                  <option value="ALL">All Fee Structures</option>
                  {feeStructures.map((structure) => <option key={structure.id} value={structure.id}>{structure.name}</option>)}
                </select>
              </label>
              <button type="button" className="fee-search-button" onClick={() => { setSearch(searchInput); setAccountPage(1); }}>Search</button>
            </div>

          <div className="fee-account-table-wrap">
            <table className="fee-account-table fa-table">
              <thead>
                <tr><th>Student</th><th>Programme</th><th>Fee accounts</th><th>Billed</th><th>Balance</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={6} className="fee-table-empty">Loading students…</td></tr>
                ) : filteredStudents.length === 0 ? (
                  <tr><td colSpan={6} className="fee-table-empty">{students.length === 0 ? 'No active enrolled students yet.' : 'No students match the search and programme.'}</td></tr>
                ) : filteredStudents.map((student) => {
                  const own = accounts.filter((account) => account.studentId === student.id);
                  const billed = own.reduce((sum, account) => sum + Number(account.amountDue), 0);
                  const balance = own.reduce((sum, account) => sum + Number(account.balance), 0);
                  const overdue = own.some((account) => account.status === 'OVERDUE' && Number(account.balance) > 0);
                  return (
                    <Fragment key={account.id}>
                      <tr>
                        <td>{(currentAccountPage - 1) * accountPageSize + index + 1}</td>
                        <td><strong>{name || 'Name unavailable'}</strong><small>{account.student.studentNumber || 'No student number'}</small></td>
                        <td>{account.student.program || 'Not specified'}</td>
                        <td>{money(account.amountDue)}</td>
                        <td>{money(account.amountPaid)}</td>
                        <td className={Number(account.balance) > 0 ? 'fee-balance-due' : 'fee-balance-paid'}>{money(account.balance)}</td>
                        <td><AccountStatus status={account.status} /></td>
                        <td>
                          <div className="fee-row-actions">
                            <button type="button" onClick={() => setExpandedHistoryId((current) => current === account.id ? null : account.id)}>
                              {isHistoryExpanded ? 'Hide' : 'View'}
                            </button>
                            <button type="button" onClick={() => openPaymentForm(account)} disabled={account.status === 'CLOSED' || Number(account.balance) <= 0}>Pay</button>
                            </div>
                          </td>
                        </tr>
                        {isHistoryExpanded && (
                          <tr className="fee-account-detail-row">
                            <td colSpan={8}>
                              <div className="fee-account-detail">
                                <div className="fee-account-detail-summary">
                                  <span><small>Fee structure</small><strong>{account.feeStructure.name}</strong></span>
                                  <span><small>Category</small><strong>{feeCategoryLabels[account.feeStructure.category]}</strong></span>
                                  <span><small>Academic period</small><strong>{account.feeStructure.academicPeriod.name} · {account.feeStructure.academicPeriod.academicYear}</strong></span>
                                  <span><small>Due date</small><strong>{date(account.feeStructure.dueDate)}</strong></span>
                                </div>
                                <h3>Payment History</h3>
                                {account.payments.length === 0 ? <p>No payments have been recorded for this account.</p> : (
                                  <div className="fee-payment-history-list">
                                    {account.payments.map((payment) => (
                                      <div className="fee-payment-history-row" key={payment.id}>
                                        <span><strong>{money(payment.amount)}</strong><small>{date(payment.paidAt)} · {paymentMethodLabels[payment.method]}</small></span>
                                        <span>{payment.reference || payment.receipt?.receiptNumber || 'No reference'}</span>
                                        <span className={`fee-payment-history-status status-${payment.status.toLowerCase()}`}>{payment.status.charAt(0) + payment.status.slice(1).toLowerCase()}</span>
                                        {payment.receipt && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const printable = buildPrintableReceipt(account, payment);
                                              if (printable) setPreviewReceipt(printable);
                                            }}
                                          >
                                            View / Print Receipt
                                          </button>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="fee-account-table-footer">
              <span>Showing {filteredAccounts.length ? (currentAccountPage - 1) * accountPageSize + 1 : 0}–{Math.min(currentAccountPage * accountPageSize, filteredAccounts.length)} of {filteredAccounts.length.toLocaleString('en-GB')} accounts</span>
              <div className="fee-account-pagination">
                <button type="button" aria-label="Previous page" disabled={currentAccountPage <= 1} onClick={() => setAccountPage((page) => Math.max(1, page - 1))}><ChevronLeft size={15} aria-hidden="true" /></button>
                <span>Page {currentAccountPage} of {totalAccountPages}</span>
                <button type="button" aria-label="Next page" disabled={currentAccountPage >= totalAccountPages} onClick={() => setAccountPage((page) => Math.min(totalAccountPages, page + 1))}><ChevronRight size={15} aria-hidden="true" /></button>
              </div>
            </div>
          </article>
        </section>
      )}

      {tab === 'verify' && (
        <section className="fee-account-panel fa-panel" id="verify-payments">
          <div className="fee-account-panel-heading">
            <div>
              <h2><FileCheck2 aria-hidden="true" /> Verify student payments</h2>
              <p>Payments students made by bank, Airtel Money or TNM Mpamba. Check the proof against your statement, then approve to credit the account and issue a receipt, or reject with a reason.</p>
            </div>
          </div>
          {verifyMessage && <p className="fa-verify-message" role="status">{verifyMessage}</p>}
          <div className="fee-account-table-wrap">
            <table className="fee-account-table fa-table">
              <thead>
                <tr><th>Submitted</th><th>Student</th><th>Fee</th><th>Payment</th><th>Amount</th><th>Proof</th><th>Action</th></tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={7} className="fee-table-empty">Loading payments…</td></tr>
                ) : pendingPayments.length === 0 ? (
                  <tr><td colSpan={7} className="fee-table-empty">No payments waiting. When a student submits a payment with proof it appears here.</td></tr>
                ) : pendingPayments.map((payment) => {
                  const { student, feeStructure, balance } = payment.studentFeeAccount;
                  return (
                    <tr key={payment.id}>
                      <td><strong>{date(payment.createdAt)}</strong><small>Paid {date(payment.paidAt)}</small></td>
                      <td>
                        <strong>{[student.user.firstName, student.user.surname].join(' ')}</strong>
                        <small>{student.studentNumber ?? 'No student number'}{student.program ? ` · ${student.program}` : ''}</small>
                      </td>
                      <td><strong>{feeStructure.name}</strong><small>Balance {money(balance)}</small></td>
                      <td>
                        <span className={`fa-method fa-method-${payment.method.toLowerCase()}`}>{paymentMethodLabels[payment.method]}</span>
                        <small><code className="fa-ref">{payment.reference ?? '—'}</code></small>
                      </td>
                      <td><strong>{money(payment.amount)}</strong></td>
                      <td>
                        {payment.proofUrl ? (
                          <button type="button" className="fa-link" onClick={() => void openResource(payment.proofUrl!, { fileName: payment.proofName ?? undefined })}>
                            View proof
                          </button>
                        ) : '—'}
                      </td>
                      <td>
                        <button type="button" className="fee-header-button fee-header-primary fa-review-button" onClick={() => { setReviewing(payment); setReviewMode('approve'); setReviewNote(''); setReviewError(''); }}>
                          Review
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {reviewing && (
        <div
          className="fa-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Review payment"
          onClick={(event) => {
            if (event.target === event.currentTarget && !reviewBusy) setReviewing(null);
          }}
        >
          <form
            className="flow-form fa-modal-card fa-review-card"
            onSubmit={(event) => {
              event.preventDefault();
              void handleReviewPayment();
            }}
          >
            <h3>Review payment</h3>
            <p>
              {[reviewing.studentFeeAccount.student.user.firstName, reviewing.studentFeeAccount.student.user.surname].join(' ')} ·{' '}
              {reviewing.studentFeeAccount.feeStructure.name}
            </p>
            <dl className="fa-review-facts">
              <div><dt>Amount</dt><dd><strong>{money(reviewing.amount)}</strong></dd></div>
              <div><dt>Mode of payment</dt><dd>{paymentMethodLabels[reviewing.method]}</dd></div>
              <div><dt>Reference</dt><dd><code className="fa-ref">{reviewing.reference ?? '—'}</code></dd></div>
              <div><dt>Date paid</dt><dd>{date(reviewing.paidAt)}</dd></div>
              <div><dt>Current balance</dt><dd>{money(reviewing.studentFeeAccount.balance)}</dd></div>
              <div><dt>Balance after approval</dt><dd>{money(Math.max(0, Number(reviewing.studentFeeAccount.balance) - Number(reviewing.amount)))}</dd></div>
            </dl>
            {reviewing.notes && <p className="fa-review-notes"><strong>Student note:</strong> {reviewing.notes}</p>}
            {reviewing.proofUrl && (
              <button type="button" className="fa-proof-open" onClick={() => void openResource(reviewing.proofUrl!, { fileName: reviewing.proofName ?? undefined })}>
                <FileCheck2 size={16} aria-hidden="true" /> Open proof of payment{reviewing.proofName ? ` · ${reviewing.proofName}` : ''}
              </button>
            )}
            <div className="fa-review-choice" role="radiogroup" aria-label="Decision">
              <label className={reviewMode === 'approve' ? 'active approve' : ''}>
                <input type="radio" name="review-mode" checked={reviewMode === 'approve'} onChange={() => { setReviewMode('approve'); setReviewError(''); }} />
                <CheckCircle2 size={16} aria-hidden="true" /> Approve
                <small>Money received. Credit the account and issue a receipt.</small>
              </label>
              <label className={reviewMode === 'reject' ? 'active reject' : ''}>
                <input type="radio" name="review-mode" checked={reviewMode === 'reject'} onChange={() => { setReviewMode('reject'); setReviewError(''); }} />
                <AlertTriangle size={16} aria-hidden="true" /> Reject
                <small>Not found, or the proof does not match. The student is told why.</small>
              </label>
            </div>
            <label className="flow-field">
              <span>{reviewMode === 'approve' ? 'Note for the student (optional)' : 'Reason for rejecting (required)'}</span>
              <textarea
                rows={3}
                maxLength={500}
                value={reviewNote}
                onChange={(event) => setReviewNote(event.target.value)}
                placeholder={reviewMode === 'approve' ? 'e.g. Confirmed on NBM statement' : 'e.g. Reference not found on our Airtel Money statement'}
              />
            </label>
            {reviewError && <p className="fa-review-error" role="alert">{reviewError}</p>}
            <div className="flow-actions">
              <button type="submit" className={`flow-button${reviewMode === 'reject' ? ' fa-danger' : ''}`} disabled={reviewBusy}>
                {reviewBusy ? 'Saving…' : reviewMode === 'approve' ? `Approve ${money(reviewing.amount)}` : 'Reject payment'}
              </button>
              <button type="button" className="flow-outline" onClick={() => setReviewing(null)} disabled={reviewBusy}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {tab === 'insights' && (
        <section className="fee-account-overview-grid fa-insights">
        <article className="fee-account-panel fee-account-trend">
          <div className="fee-account-panel-heading">
            <div><h2><BarChart3 aria-hidden="true" /> Fee Collection Trend</h2><p>Confirmed student payments by month</p></div>
            <div className="fee-account-trend-ranges" role="group" aria-label="Fee collection chart range">
              {(['6M', '12M', 'ALL'] as AccountTrendRange[]).map((range) => (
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
          {loading ? (
            <div className="fee-account-chart-empty">Loading payment history…</div>
          ) : trendData.some((month) => month.amount > 0) ? (
            <div className="fee-account-chart">
              <svg viewBox="0 0 600 220" role="img" aria-label={`Fee collection trend, ${trendRange.toLowerCase()} range`}>
                <defs><linearGradient id="fee-collection-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#2c75dc" stopOpacity=".22" /><stop offset="100%" stopColor="#2c75dc" stopOpacity="0" /></linearGradient></defs>
                {[0, 1, 2, 3, 4].map((tick) => {
                  const y = 40 + tick * 35.5;
                  return <g key={tick}><line x1="52" x2="572" y1={y} y2={y} /><text x="43" y={y + 4} textAnchor="end">{compactMoney(chartMaximum * (1 - tick / 4))}</text></g>;
                })}
                {chartPoints.length > 1 && <path className="fee-account-chart-area" d={chartArea} />}
                {chartPoints.length > 1 && <path className="fee-account-chart-line" d={chartLine} />}
                {chartPoints.map((point) => <g key={point.key}><circle cx={point.x} cy={point.y} r="4" /><text className="fee-account-chart-month" x={point.x} y="211" textAnchor="middle">{point.label}</text></g>)}
              </svg>
            </div>
          ) : (
            <div className="fee-account-chart-empty"><BarChart3 aria-hidden="true" /><p>No confirmed fee payments in this range yet.</p></div>
          )}
        </article>

        <article className="fee-account-panel fee-account-quick-actions">
          <div className="fee-account-panel-heading"><div><h2><ArrowUpRight aria-hidden="true" /> Quick Actions</h2><p>Common account management tasks</p></div></div>
          <div className="fee-quick-action-grid">
            <button type="button" onClick={openNewFeeAccountAction}><span className="quick-tone-blue"><Users aria-hidden="true" /></span><span>Add Fee<br />Account</span></button>
            <button type="button" onClick={() => goToFinanceSection('Payments')}><span className="quick-tone-green"><CreditCard aria-hidden="true" /></span><span>Record<br />Payment</span></button>
            <button type="button" onClick={() => setShowStatementModal(true)} disabled={!dashboardAccounts.length}><span className="quick-tone-purple"><FilePlus aria-hidden="true" /></span><span>Generate<br />Statement</span></button>
            <button type="button" onClick={viewAllAccounts}><span className="quick-tone-orange"><Eye aria-hidden="true" /></span><span>View All<br />Accounts</span></button>
          </div>
          {loading ? (
            <div className="fee-account-chart-empty">Loading payment history…</div>
          ) : trendData.some((month) => month.amount > 0) ? (
            <div className="fee-account-chart">
              <svg viewBox="0 0 600 220" role="img" aria-label={`Fee collection trend, ${trendRange.toLowerCase()} range`}>
                <defs><linearGradient id="fee-collection-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#2c75dc" stopOpacity=".22" /><stop offset="100%" stopColor="#2c75dc" stopOpacity="0" /></linearGradient></defs>
                {[0, 1, 2, 3, 4].map((tick) => {
                  const y = 40 + tick * 35.5;
                  return <g key={tick}><line x1="52" x2="572" y1={y} y2={y} /><text x="43" y={y + 4} textAnchor="end">{compactMoney(chartMaximum * (1 - tick / 4))}</text></g>;
                })}
                {chartPoints.length > 1 && <path className="fee-account-chart-area" d={chartArea} />}
                {chartPoints.length > 1 && <path className="fee-account-chart-line" d={chartLine} />}
                {chartPoints.map((point) => <g key={point.key}><circle cx={point.x} cy={point.y} r="4" /><text className="fee-account-chart-month" x={point.x} y="211" textAnchor="middle">{point.label}</text></g>)}
              </svg>
            </div>
          ) : (
            <div className="fee-account-chart-empty"><BarChart3 aria-hidden="true" /><p>No confirmed fee payments in this range yet.</p></div>
          )}
        </article>

        <aside className="fee-account-panel fee-account-alerts">
          <div className="fee-account-alerts-heading">
            <div><h2><AlertTriangle aria-hidden="true" /> Alerts &amp; Notifications</h2><span>{loading ? 'Loading live alerts…' : `${Number(accountsWithBalance > 0) + Number(Boolean(recentPayment)) + Number(pendingRequisitions > 0) + Number(activeStructures.length > 0)} current items`}</span></div>
            <button type="button" onClick={openNotifications}>View All <ArrowUpRight size={14} aria-hidden="true" /></button>
          </div>
          {loading ? (
            <div className="fee-alert-empty">Loading live Finance alerts…</div>
          ) : (
            <div className="fee-alert-list">
              {accountsWithBalance > 0 && (
                <button type="button" onClick={viewAllAccounts}>
                  <span className="fee-alert-symbol alert-danger"><AlertTriangle aria-hidden="true" /></span>
                  <span><strong>{accountsWithBalance} account{accountsWithBalance === 1 ? '' : 's'} have outstanding fees</strong><small>{overdueAccounts} overdue · {money(totals.balance)} total balance</small></span>
                  <span className="fee-alert-view">View</span>
                </button>
              )}
              {recentPayment && (
                <button
                  type="button"
                  onClick={() => {
                    setAcademicYearFilter(recentPayment.account.feeStructure.academicPeriod.academicYear);
                    setProgramFilter('ALL');
                    setStatusFilter('ALL');
                    setStructureFilter('ALL');
                    const searchTerm = recentPayment.account.student.studentNumber || studentName(recentPayment.account.student);
                    setSearch(searchTerm);
                    setSearchInput(searchTerm);
                    setAccountPage(1);
                    setExpandedHistoryId(recentPayment.account.id);
                    setTab('accounts');
                  }}
                >
                  <span className="fee-alert-symbol alert-info"><CreditCard aria-hidden="true" /></span>
                  <span><strong>Latest payment received ({money(recentPayment.payment.amount)})</strong><small>{studentName(recentPayment.account.student)} · {date(recentPayment.payment.paidAt)}</small></span>
                  <span className="fee-alert-view">View</span>
                </button>
              )}
              {pendingRequisitions > 0 && (
                <button type="button" onClick={() => goToFinanceSection('Requisition')}>
                  <span className="fee-alert-symbol alert-warning"><Clock3 aria-hidden="true" /></span>
                  <span><strong>{pendingRequisitions} requisition{pendingRequisitions === 1 ? '' : 's'} pending review</strong><small>Awaiting Finance action</small></span>
                  <span className="fee-alert-view">View</span>
                </button>
              )}
              {activeStructures.length > 0 && (
                <button type="button" onClick={() => setTab('structures')}>
                  <span className="fee-alert-symbol alert-success"><CheckCircle2 aria-hidden="true" /></span>
                  <span><strong>{activeStructures.length} active fee structure{activeStructures.length === 1 ? '' : 's'}</strong><small>Available for account generation</small></span>
                  <span className="fee-alert-view">View</span>
                </button>
              )}
              {!accountsWithBalance && !recentPayment && !pendingRequisitions && !activeStructures.length && (
                <div className="fee-alert-empty"><CheckCircle2 aria-hidden="true" /><span>No live Finance alerts yet.</span></div>
              )}
            </div>
          )}
          <p className="fee-alert-note"><CheckCircle2 size={15} aria-hidden="true" /> Account totals and alerts use live fee and requisition records.</p>
        </aside>
        </section>
      )}

      {tab === 'students' && (
      <article className="fee-account-panel fee-account-register" id="enrolled-students" style={{ marginBottom: '14px' }}>
        <div className="fee-account-panel-heading fee-register-heading">
          <div>
            <h2><Users aria-hidden="true" /> Active Enrolled Students</h2>
            <p>{filteredStudents.length.toLocaleString('en-GB')} active students match the selected filters</p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {selectedStudentIds.length > 0 && (
              <button
                type="button"
                className="fee-refresh-button"
                onClick={() => setSelectedStudentIds([])}
              >
                Clear ({selectedStudentIds.length})
              </button>
            )}
            <button
              type="button"
              className="fee-header-button fee-header-primary"
              onClick={openBulkFeeModal}
              disabled={selectedStudentIds.length === 0 || loading || academicPeriods.length === 0}
            >
              <Plus size={15} aria-hidden="true" /> Create Fee for Selected ({selectedStudentIds.length})
            </button>
          </div>
        </div>

        <div className="fee-account-filters student-roster-filters">
          <label className="fee-search-box">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search enrolled students"
              value={studentRosterSearch}
              onChange={(event) => {
                setStudentRosterSearch(event.target.value);
                setStudentRosterPage(1);
              }}
              placeholder="Search name, student number or programme..."
            />
          </label>

          <label>
            <span className="sr-only">Programme</span>
            <select
              aria-label="Filter enrolled students by programme"
              value={studentRosterProgram}
              onChange={(event) => {
                setStudentRosterProgram(event.target.value);
                setStudentRosterPage(1);
              }}
            >
              <option value="ALL">All Programmes</option>
              {programs
                .filter((program) => program.isActive)
                .map((program) => (
                  <option key={program.id} value={program.id}>
                    {program.name}
                  </option>
                ))}
            </select>
          </label>
        </div>

        {loading ? (
          <div className="fee-table-empty">Loading enrolled students…</div>
        ) : filteredStudents.length === 0 ? (
          <div className="fee-table-empty">
            {students.length === 0
              ? 'No active enrolled students are available yet.'
              : 'No enrolled students match the search and programme.'}
          </div>
        ) : (
          <>
            <div className="student-roster-table-wrap">
              <table className="student-roster-table">
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        aria-label="Select all students on this page"
                        checked={
                          paginatedStudents.length > 0 &&
                          paginatedStudents.every((student) =>
                            selectedStudentIds.includes(student.id),
                          )
                        }
                        onChange={togglePageStudentSelection}
                      />
                    </th>
                    <th>#</th>
                    <th>Student</th>
                    <th>Student number</th>
                    <th>Programme</th>
                    <th>Email</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedStudents.map((student, index) => (
                    <tr key={student.id}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Select ${studentName(student) || 'student'}`}
                          checked={selectedStudentIds.includes(student.id)}
                          onChange={() => toggleStudentSelection(student.id)}
                        />
                      </td>
                      <td>
                        {(studentRosterCurrentPage - 1) * studentRosterPageSize +
                          index +
                          1}
                      </td>
                      <td>{studentName(student) || 'Name unavailable'}</td>
                      <td>{student.studentNumber || 'Not assigned'}</td>
                      <td>{student.program || 'Programme not specified'}</td>
                      <td>{student.user?.email || 'No email address'}</td>
                      <td><span className="flow-status is-done">Active</span></td>
                      <td>
                        <button
                          type="button"
                          className="student-roster-action"
                          onClick={() => startIndividualFee(student.id)}
                          disabled={loading || academicPeriods.length === 0}
                        >
                          Create fee
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="student-roster-table-footer">
              <span>
                Showing {(studentRosterCurrentPage - 1) * studentRosterPageSize + 1}
                –
                {Math.min(
                  studentRosterCurrentPage * studentRosterPageSize,
                  filteredStudents.length,
                )}{' '}
                of {filteredStudents.length.toLocaleString('en-GB')} students
              </span>
              <div className="fee-account-pagination">
                <button
                  type="button"
                  onClick={() => setStudentRosterPage((page) => Math.max(1, page - 1))}
                  disabled={studentRosterCurrentPage <= 1}
                  aria-label="Previous student page"
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                </button>
                <span>Page {studentRosterCurrentPage} of {studentRosterTotalPages}</span>
                <button
                  type="button"
                  onClick={() =>
                    setStudentRosterPage((page) =>
                      Math.min(studentRosterTotalPages, page + 1),
                    )
                  }
                  disabled={studentRosterCurrentPage >= studentRosterTotalPages}
                  aria-label="Next student page"
                >
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        )}
      </article>
      )}

      {tab === 'structures' && (
      <section className="flow-form" id="fee-structures">
        <div className="flow-item-top">
          <div>
            <h3>Fee Structures</h3>
            {/* <p>
              Create and manage the fee structures used to generate student
              fee accounts.
            </p> */}
          </div>

          <button
            type="button"
            className="flow-outline"
            onClick={() => {
              setLoading(true);
              void loadData();
            }}
            disabled={loading}
          >
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>

        <div className="flow-fields">
          <label className="flow-field">
            Structure status
            <select
              value={structureStatusFilter}
              onChange={(event) => {
                setStructureStatusFilter(event.target.value);
                setStructurePage(1);
              }}
            >
              <option value="ALL">All structures</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </label>
        </div>

        {loading ? (
          <div className="flow-empty">Loading fee structures…</div>
        ) : filteredStructures.length === 0 ? (
          <div className="flow-empty">
            No fee structures found. Use Create Fee Structure to add one.
          </div>
        ) : (
          <>
          {false && <div className="flow-list">
            {filteredStructures.map((structure) => (
              <article
                className="flow-item flow-item-stacked"
                key={structure.id}
              >
                <div className="flow-item-top">
                  <div className="flow-item-main">
                    <span className="flow-reference">
                      {structure.academicPeriod.name}
                    </span>

                    <h3>{structure.name}</h3>

                    <p>
                      {structure.student
                        ? `Individual fee · ${studentName(structure.student)} · ${
                            structure.student.studentNumber || 'No student number'
                          }`
                        : structure.program?.name ?? 'All active students'}
                    </p>

                    {structure.description && (
                      <p>{structure.description}</p>
                    )}
                  </div>

                  <StructureStatus status={structure.status} />
                </div>

                <div className="flow-fields">
                  <div>
                    <span className="eyebrow">Fee amount</span>
                    <p>{money(Number(structure.amount))}</p>
                  </div>

                  <div>
                    <span className="eyebrow">Academic year</span>
                    <p>{structure.academicPeriod.academicYear}</p>
                  </div>

                  <div>
                    <span className="eyebrow">Semester</span>
                    <p>{structure.academicPeriod.semester}</p>
                  </div>

                  <div>
                    <span className="eyebrow">Due date</span>
                    <p>{date(structure.dueDate)}</p>
                  </div>

                  <div>
                    <span className="eyebrow">Student accounts</span>
                    <p>{structure._count?.accounts ?? 0}</p>
                  </div>
                </div>

                <div className="flow-actions">
                  <button
                    type="button"
                    className="flow-outline"
                    onClick={() => openEditStructureForm(structure)}
                  >
                    Edit
                  </button>

                  <button
                    type="button"
                    className="flow-outline"
                    onClick={() => void handleToggleStructureStatus(structure)}
                  >
                    {structure.status === 'ACTIVE'
                      ? 'Deactivate'
                      : 'Activate'}
                  </button>

                  <button
                    type="button"
                    className="flow-outline"
                    style={{ color: '#dc2626', borderColor: '#fecaca' }}
                    onClick={() => void handleDeleteStructure(structure)}
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
          }
          <div className="fee-structure-table-wrap">
            <table className="fee-structure-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Fee structure</th>
                  <th>Applies to</th>
                  <th>Academic period</th>
                  <th>Fee amount</th>
                  <th>Due date</th>
                  <th>Accounts</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedStructures.map((structure, index) => (
                  <tr key={structure.id}>
                    <td>{(structureCurrentPage - 1) * structurePageSize + index + 1}</td>
                    <td>
                      <strong>{structure.name}</strong>
                      {structure.description && <small>{structure.description}</small>}
                    </td>
                    <td>
                      {structure.student
                        ? `${studentName(structure.student)} · ${
                            structure.student.studentNumber || 'No student number'
                          }`
                        : structure.program?.name ?? 'All active students'}
                    </td>
                    <td>
                      {structure.academicPeriod.academicYear} ·{' '}
                      {structure.academicPeriod.semester}
                    </td>
                    <td>{money(Number(structure.amount))}</td>
                    <td>{date(structure.dueDate)}</td>
                    <td>{structure._count?.accounts ?? 0}</td>
                    <td><StructureStatus status={structure.status} /></td>
                    <td>
                      <div className="fee-structure-row-actions">
                        <button type="button" onClick={() => openEditStructureForm(structure)}>
                          Edit
                        </button>
                        <button type="button" onClick={() => void handleToggleStructureStatus(structure)}>
                          {structure.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                        </button>
                        <button type="button" onClick={() => void handleDeleteStructure(structure)}>
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="fee-structure-table-footer">
              <span>
                Showing {(structureCurrentPage - 1) * structurePageSize + 1}
                {' '}–{' '}
                {Math.min(structureCurrentPage * structurePageSize, filteredStructures.length)}{' '}
                of {filteredStructures.length} fee structures
              </span>
              <div className="fee-structure-pagination">
                <button
                  type="button"
                  onClick={() => setStructurePage((page) => Math.max(1, page - 1))}
                  disabled={structureCurrentPage === 1}
                  aria-label="Previous fee structure page"
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                </button>
                <span>{structureCurrentPage}</span>
                <button
                  type="button"
                  onClick={() => setStructurePage((page) => Math.min(structureTotalPages, page + 1))}
                  disabled={structureCurrentPage === structureTotalPages}
                  aria-label="Next fee structure page"
                >
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
          </>
        )}
      </section>
      )}

      {showStatementModal && (() => {
        const resolveStatementRange = (): { from?: string; to?: string; label: string } => {
          if (statementPeriodType === 'WEEKLY') {
            const end = statementTo || new Date().toISOString().slice(0, 10);
            const startDate = new Date(`${end}T00:00:00`);
            startDate.setDate(startDate.getDate() - 6);
            const start = startDate.toISOString().slice(0, 10);
            return { from: start, to: end, label: `Weekly (${start} to ${end})` };
          }
          if (statementPeriodType === 'MONTHLY') {
            const [yearStr, monthStr] = (statementMonth || new Date().toISOString().slice(0, 7)).split('-');
            const yearNum = Number(yearStr);
            const monthNum = Number(monthStr);
            const lastDay = new Date(yearNum, monthNum, 0).getDate();
            const from = `${yearStr}-${monthStr}-01`;
            const to = `${yearStr}-${monthStr}-${String(lastDay).padStart(2, '0')}`;
            const monthName = new Date(yearNum, monthNum - 1, 1).toLocaleDateString('en-US', {
              month: 'long',
              year: 'numeric',
            });
            return { from, to, label: `Monthly (${monthName})` };
          }
          if (statementPeriodType === 'YEARLY') {
            const yearStr = statementYear || String(new Date().getFullYear());
            return { from: `${yearStr}-01-01`, to: `${yearStr}-12-31`, label: `Yearly (${yearStr})` };
          }
          if (statementPeriodType === 'CUSTOM') {
            return {
              from: statementFrom || undefined,
              to: statementTo || undefined,
              label: `Custom Range (${statementFrom || 'Start'} to ${statementTo || 'Today'})`,
            };
          }
          return { label: 'All Time' };
        };

        const targetAccounts = statementAccountId === 'ALL'
          ? (filteredAccounts.length > 0 ? filteredAccounts : dashboardAccounts)
          : dashboardAccounts.filter((acc) => acc.id === statementAccountId);

        const handleSubmitStatement = (event: React.FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          const range = resolveStatementRange();
          const statementTitle = statementAccountId === 'ALL'
            ? 'Student Fee Account Statement'
            : `Fee Statement — ${studentName(targetAccounts[0]?.student ?? dashboardAccounts[0].student)}`;
          const statementInput = {
            title: statementTitle,
            periodLabel: range.label,
            periodFrom: range.from,
            periodTo: range.to,
            accounts: targetAccounts,
          };
          if (statementFormat === 'PDF') {
            openPrintableFeeStatement(statementInput);
          } else {
            const csv = buildFeeStatementCsv(statementInput);
            const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = `hosom-statement-${new Date().toISOString().slice(0, 10)}.csv`;
            anchor.click();
            URL.revokeObjectURL(url);
          }
          setShowStatementModal(false);
        };

        const currentYear = new Date().getFullYear();
        const yearChoices = Array.from({ length: 6 }, (_, idx) => String(currentYear - idx));

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Generate Fee Statement"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                setShowStatementModal(false);
              }
            }}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 55,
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
              onSubmit={handleSubmitStatement}
              style={{
                width: '100%',
                maxWidth: '38rem',
                backgroundColor: '#ffffff',
                borderRadius: '0.9rem',
                border: '1px solid #e2e8f0',
                boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
                padding: '1.5rem',
                margin: 0,
              }}
            >
              <div className="flow-form-head">
                <div>
                  <p className="eyebrow">FEE ACCOUNTS · STATEMENT</p>
                  <h2>Generate Statement</h2>
                  <p className="flow-form-subtitle">
                    Choose a weekly, monthly, yearly, or custom date range to generate a statement.
                  </p>
                </div>
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() => setShowStatementModal(false)}
                >
                  Close
                </button>
              </div>

              <div className="flow-fields">
                <label className="flow-field">
                  <span>Statement Period</span>
                  <select
                    value={statementPeriodType}
                    onChange={(event) => setStatementPeriodType(event.target.value as StatementPeriodType)}
                  >
                    <option value="WEEKLY">Weekly (7 days)</option>
                    <option value="MONTHLY">Monthly</option>
                    <option value="YEARLY">Yearly</option>
                    <option value="CUSTOM">Specific Days Range</option>
                    <option value="ALL">All Time</option>
                  </select>
                </label>

                {statementPeriodType === 'WEEKLY' && (
                  <label className="flow-field">
                    <span>Week Ending Date</span>
                    <input
                      type="date"
                      value={statementTo}
                      onChange={(event) => setStatementTo(event.target.value)}
                      required
                    />
                  </label>
                )}

                {statementPeriodType === 'MONTHLY' && (
                  <label className="flow-field">
                    <span>Select Month</span>
                    <input
                      type="month"
                      value={statementMonth}
                      onChange={(event) => setStatementMonth(event.target.value)}
                      required
                    />
                  </label>
                )}

                {statementPeriodType === 'YEARLY' && (
                  <label className="flow-field">
                    <span>Select Year</span>
                    <select
                      value={statementYear}
                      onChange={(event) => setStatementYear(event.target.value)}
                    >
                      {yearChoices.map((yr) => (
                        <option key={yr} value={yr}>{yr}</option>
                      ))}
                    </select>
                  </label>
                )}

                {statementPeriodType === 'CUSTOM' && (
                  <>
                    <label className="flow-field">
                      <span>Date From</span>
                      <input
                        type="date"
                        value={statementFrom}
                        onChange={(event) => setStatementFrom(event.target.value)}
                        required
                      />
                    </label>
                    <label className="flow-field">
                      <span>Date To</span>
                      <input
                        type="date"
                        value={statementTo}
                        onChange={(event) => setStatementTo(event.target.value)}
                        required
                      />
                    </label>
                  </>
                )}

                <label className="flow-field">
                  <span>Account Scope</span>
                  <select
                    value={statementAccountId}
                    onChange={(event) => setStatementAccountId(event.target.value)}
                  >
                    <option value="ALL">
                      All Filtered Accounts ({filteredAccounts.length || dashboardAccounts.length})
                    </option>
                    {dashboardAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {studentName(acc.student)} ({acc.student.studentNumber || 'No #'}) — {acc.feeStructure.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flow-field">
                  <span>Output Format</span>
                  <select
                    value={statementFormat}
                    onChange={(event) => setStatementFormat(event.target.value as 'PDF' | 'CSV')}
                  >
                    <option value="PDF">Formatted Statement (Print / Save PDF)</option>
                    <option value="CSV">CSV Spreadsheet</option>
                  </select>
                </label>
              </div>

              <div className="flow-form-actions">
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() => setShowStatementModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={targetAccounts.length === 0}
                >
                  Generate Statement
                </button>
              </div>
            </form>
          </div>
        );
      })()}

      <ReceiptPreviewModal receipt={previewReceipt} onClose={() => setPreviewReceipt(null)} />
    </div>
  );
}
