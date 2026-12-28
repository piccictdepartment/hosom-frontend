'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUp,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Download,
  Eye,
  FileText,
  Filter,
  Printer,
  RotateCcw,
  Save,
  Search,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import {
  listFeeAccounts,
  listFeePayments,
  type FeeAccountRecord,
  type FeePaymentListRecord,
} from '@/lib/api';
import {
  getFinanceReport,
  listFinanceReports,
  saveFinanceReport,
  type FinanceReportCategory,
  type FinanceReportData,
  type FinanceReportRecord,
} from '@/lib/finance-api';
import { openPrintableFinanceReport } from '@/lib/finance-report-print';
import {
  listRequisitionPayments,
  listRequisitions,
  type RequisitionCategory,
  type RequisitionPaymentRegisterRecord,
  type RequisitionRecord,
} from '@/lib/requisitions-api';

type ReportFilterCategory = 'ALL' | FinanceReportCategory | 'REIMBURSED_FUNDS';

interface ReportCatalogItem {
  id: string;
  name: string;
  description: string;
  category: FinanceReportCategory;
  filterKey?: 'REIMBURSED_FUNDS';
  badgeLabel: 'Collections' | 'Payments' | 'Requisitions' | 'Reimbursed' | 'Balances';
  badgeClass: 'is-collections' | 'is-payments' | 'is-summary' | 'is-balances';
  fileType: 'XLS' | 'PDF' | 'CHART';
  savedRecord?: FinanceReportRecord;
}

const requisitionCategoryOptions: { value: RequisitionCategory; label: string }[] = [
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

const standardReports: ReportCatalogItem[] = [
  {
    id: 'std-collections',
    name: 'Collections by Fee Category',
    description: 'Detailed collections grouped by fee category.',
    category: 'COLLECTIONS',
    badgeLabel: 'Collections',
    badgeClass: 'is-collections',
    fileType: 'XLS',
  },
  {
    id: 'std-payments',
    name: 'Student Payments Report',
    description: 'Payment records for all students.',
    category: 'PAYMENT_METHODS',
    badgeLabel: 'Payments',
    badgeClass: 'is-payments',
    fileType: 'PDF',
  },
  {
    id: 'std-requisitions',
    name: 'Requisitions Report',
    description: 'Requisitions, approvals and reimbursement payments by category.',
    category: 'REQUISITIONS',
    badgeLabel: 'Requisitions',
    badgeClass: 'is-summary',
    fileType: 'PDF',
  },
  {
    id: 'std-reimbursed',
    name: 'Reimbursed Funds Report',
    description: 'Reimbursed funds, transfer references, and uploaded proof of payment receipts.',
    category: 'REQUISITIONS',
    filterKey: 'REIMBURSED_FUNDS',
    badgeLabel: 'Reimbursed',
    badgeClass: 'is-summary',
    fileType: 'PDF',
  },
  {
    id: 'std-balances',
    name: 'Outstanding Balances',
    description: 'Students with outstanding fees.',
    category: 'BALANCES',
    badgeLabel: 'Balances',
    badgeClass: 'is-balances',
    fileType: 'XLS',
  },
];

function formatMk(value: number) {
  return `MK ${Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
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

function formatTime(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function csvDownload(
  data: FinanceReportData,
  filenameBase: string,
  details?: {
    feePayments?: FeePaymentListRecord[];
    feeAccounts?: FeeAccountRecord[];
    requisitions?: RequisitionRecord[];
    reimbursementPayments?: RequisitionPaymentRegisterRecord[];
  },
) {
  const rows: string[][] = [
    ['Section', 'Label', 'Count', 'Amount', 'Balance', 'Requested', 'Paid'],
  ];
  Object.entries(data.summary).forEach(([key, value]) => {
    rows.push(['Summary', key, '', String(value), '', '', '']);
  });
  Object.entries(data.charts).forEach(([chartName, items]) => {
    items.forEach((item) => {
      rows.push([
        chartName,
        item.label,
        String(item.count ?? ''),
        String(item.amount ?? ''),
        String(item.balance ?? ''),
        String(item.requested ?? ''),
        String(item.paid ?? ''),
      ]);
    });
  });

  if (details?.feePayments?.length) {
    rows.push([]);
    rows.push(['Receipt / Ref', 'Student', 'Student #', 'Programme', 'Fee Item', 'Category', 'Method', 'Status', 'Date Paid', 'Amount']);
    details.feePayments.forEach((payment) => {
      const student = payment.studentFeeAccount?.student;
      const fee = payment.studentFeeAccount?.feeStructure;
      rows.push([
        payment.receipt?.receiptNumber || payment.reference || '',
        student?.user ? `${student.user.firstName} ${student.user.surname}` : '',
        student?.studentNumber || '',
        student?.program || '',
        fee?.name || '',
        fee?.category || '',
        payment.method,
        payment.status,
        payment.paidAt,
        String(payment.amount),
      ]);
    });
  }

  if (details?.feeAccounts?.length) {
    rows.push([]);
    rows.push(['Student', 'Student #', 'Programme', 'Fee Structure', 'Category', 'Status', 'Amount Due', 'Amount Paid', 'Balance']);
    details.feeAccounts.forEach((account) => {
      rows.push([
        `${account.student.user.firstName} ${account.student.user.surname}`,
        account.student.studentNumber || '',
        account.student.program || '',
        account.feeStructure.name,
        account.feeStructure.category,
        account.status,
        String(account.amountDue),
        String(account.amountPaid),
        String(account.balance),
      ]);
    });
  }

  if (details?.reimbursementPayments?.length) {
    rows.push([]);
    rows.push(['Reference', 'Requisition', 'Category', 'Beneficiary', 'Method', 'Transfer Ref', 'Date Paid', 'Amount', 'Proof of Payment']);
    details.reimbursementPayments.forEach((payment) => {
      rows.push([
        payment.requisition.requestNumber,
        payment.requisition.title,
        payment.requisition.category,
        payment.requisition.beneficiaryName || '',
        payment.method,
        payment.reference || '',
        payment.paidAt,
        String(payment.amount),
        payment.receiptOriginalName || '',
      ]);
    });
  }

  if (details?.requisitions?.length) {
    rows.push([]);
    rows.push(['Reference', 'Title', 'Category', 'Requested By', 'Beneficiary', 'Status', 'Requested', 'Paid', 'Receipts']);
    details.requisitions.forEach((req) => {
      rows.push([
        req.requestNumber,
        req.title,
        req.category,
        `${req.requestedBy.firstName} ${req.requestedBy.surname}`,
        req.beneficiaryName || '',
        req.status,
        req.requiresPayment ? String(req.amount) : '0',
        String(req.amountPaid),
        req.payments.map((p) => p.receiptOriginalName).filter(Boolean).join('; '),
      ]);
    });
  }

  const csvContent = rows
    .map((line) => line.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(','))
    .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filenameBase.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function formatSummaryLabel(key: string) {
  return key
    .replaceAll(/([A-Z])/g, ' $1')
    .replace(/^./, (letter) => letter.toUpperCase());
}

function isMoneyKey(key: string) {
  const lower = key.toLowerCase();
  return (
    lower.includes('amount') ||
    ['collected', 'due', 'paid', 'balance', 'requested', 'average'].some((word) =>
      lower.includes(word),
    )
  );
}

export function ReportsWorkspace() {
  const { user, token, demoMode } = useAuth();
  const [draftCategory, setDraftCategory] = useState<ReportFilterCategory>('ALL');
  const [draftRequisitionCategory, setDraftRequisitionCategory] = useState<'' | RequisitionCategory>('');
  const [draftFrom, setDraftFrom] = useState('');
  const [draftTo, setDraftTo] = useState('');

  const [appliedCategory, setAppliedCategory] = useState<ReportFilterCategory>('ALL');
  const [appliedRequisitionCategory, setAppliedRequisitionCategory] = useState<'' | RequisitionCategory>('');
  const [appliedFrom, setAppliedFrom] = useState('');
  const [appliedTo, setAppliedTo] = useState('');

  const [collectionsReport, setCollectionsReport] = useState<FinanceReportData | null>(null);
  const [savedReports, setSavedReports] = useState<FinanceReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [page, setPage] = useState(1);
  const pageSize = 4;

  const [previewItem, setPreviewItem] = useState<ReportCatalogItem | null>(null);
  const [previewData, setPreviewData] = useState<FinanceReportData | null>(null);
  const [previewRequisitions, setPreviewRequisitions] = useState<RequisitionRecord[]>([]);
  const [previewReimbursementPayments, setPreviewReimbursementPayments] = useState<RequisitionPaymentRegisterRecord[]>([]);
  const [previewFeePayments, setPreviewFeePayments] = useState<FeePaymentListRecord[]>([]);
  const [previewFeeAccounts, setPreviewFeeAccounts] = useState<FeeAccountRecord[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [savingSnapshot, setSavingSnapshot] = useState(false);
  const [downloadingId, setDownloadingId] = useState('');

  const loadOverview = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const [collections, saved] = await Promise.all([
        getFinanceReport('COLLECTIONS', {
          from: appliedFrom || undefined,
          to: appliedTo || undefined,
        }),
        listFinanceReports({ limit: 50 }),
      ]);
      setCollectionsReport(collections);
      setSavedReports(saved.items);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load financial reports.');
    } finally {
      setLoading(false);
    }
  }, [appliedFrom, appliedTo]);

  useEffect(() => {
    if (!token || demoMode) {
      setLoading(false);
      return;
    }
    const timer = window.setTimeout(() => void loadOverview(), 0);
    return () => window.clearTimeout(timer);
  }, [demoMode, loadOverview, token]);

  const allReportRows = useMemo<ReportCatalogItem[]>(() => {
    const savedRows: ReportCatalogItem[] = savedReports.map((record) => {
      const template = standardReports.find((item) => item.category === record.category) ?? standardReports[0];
      return {
        id: `saved-${record.id}`,
        name: record.title,
        description: `Saved snapshot · Generated by ${record.generatedBy.firstName} ${record.generatedBy.surname}`,
        category: record.category,
        badgeLabel: template.badgeLabel,
        badgeClass: template.badgeClass,
        fileType: template.fileType,
        savedRecord: record,
      };
    });
    return [...standardReports, ...savedRows];
  }, [savedReports]);

  const filteredReports = useMemo(() => {
    if (appliedCategory === 'ALL') return allReportRows;
    if (appliedCategory === 'REIMBURSED_FUNDS') {
      return allReportRows.filter(
        (item) => item.filterKey === 'REIMBURSED_FUNDS' || item.category === 'REQUISITIONS',
      );
    }
    return allReportRows.filter(
      (item) => item.category === appliedCategory && item.filterKey !== 'REIMBURSED_FUNDS',
    );
  }, [allReportRows, appliedCategory]);

  const totalPages = Math.max(1, Math.ceil(filteredReports.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginatedReports = filteredReports.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  const metrics = useMemo(() => {
    const summary = collectionsReport?.summary ?? {};
    const totalCollections =
      summary.collected ??
      summary.totalCollected ??
      summary.amountCollected ??
      summary.totalAmount ??
      Object.values(summary).find((val) => typeof val === 'number') ??
      0;

    const now = new Date();
    const thisMonthCount = savedReports.filter((item) => {
      const created = new Date(item.createdAt);
      return (
        !Number.isNaN(created.getTime()) &&
        created.getMonth() === now.getMonth() &&
        created.getFullYear() === now.getFullYear()
      );
    }).length;

    const lastGeneratedIso = savedReports[0]?.createdAt ?? collectionsReport?.generatedAt ?? '';

    return {
      totalCollections,
      totalReports: allReportRows.length,
      thisMonthCount,
      lastGeneratedIso,
    };
  }, [allReportRows.length, collectionsReport, savedReports]);

  async function fetchFilteredRequisitions(
    reqCategory: '' | RequisitionCategory,
    from: string,
    to: string,
  ): Promise<RequisitionRecord[]> {
    const result = await listRequisitions({ limit: 200 }).catch(() => null);
    if (!result) return [];
    const fromTime = from ? Date.parse(`${from}T00:00:00`) : null;
    const toTime = to ? Date.parse(`${to}T23:59:59`) : null;
    return result.items.filter((item) => {
      if (reqCategory && item.category !== reqCategory) return false;
      const created = Date.parse(item.createdAt);
      if (fromTime !== null && !Number.isNaN(created) && created < fromTime) return false;
      if (toTime !== null && !Number.isNaN(created) && created > toTime) return false;
      return true;
    });
  }

  async function fetchDetailRows(
    item: ReportCatalogItem,
    reqCategory: '' | RequisitionCategory,
    from: string,
    to: string,
  ): Promise<{
    requisitions: RequisitionRecord[];
    reimbursementPayments: RequisitionPaymentRegisterRecord[];
    feePayments: FeePaymentListRecord[];
    feeAccounts: FeeAccountRecord[];
  }> {
    const fromTime = from ? Date.parse(`${from}T00:00:00`) : null;
    const toTime = to ? Date.parse(`${to}T23:59:59`) : null;
    const inRange = (iso: string) => {
      const time = Date.parse(iso);
      if (Number.isNaN(time)) return true;
      if (fromTime !== null && time < fromTime) return false;
      if (toTime !== null && time > toTime) return false;
      return true;
    };

    if (item.category === 'REQUISITIONS') {
      const [allReqs, allPayments] = await Promise.all([
        fetchFilteredRequisitions(reqCategory, from, to),
        listRequisitionPayments({ category: reqCategory || undefined }).catch(() => []),
      ]);
      const filteredPayments = allPayments.filter((payment) => inRange(payment.paidAt));
      const requisitions = item.filterKey === 'REIMBURSED_FUNDS'
        ? allReqs.filter((req) => ['FINANCE_REVIEWED', 'PARTIALLY_PAID', 'PAID'].includes(req.status))
        : allReqs;
      return {
        requisitions,
        reimbursementPayments: filteredPayments,
        feePayments: [],
        feeAccounts: [],
      };
    }
    if (item.category === 'COLLECTIONS' || item.category === 'PAYMENT_METHODS') {
      const payments = await listFeePayments().catch(() => []);
      const filtered = payments.filter((payment) => inRange(payment.paidAt));
      return { requisitions: [], reimbursementPayments: [], feePayments: filtered, feeAccounts: [] };
    }
    if (item.category === 'BALANCES') {
      const accounts = await listFeeAccounts().catch(() => []);
      const filtered = accounts
        .filter((account) => Number(account.balance) > 0 && inRange(account.createdAt))
        .sort((left, right) => Number(right.balance) - Number(left.balance));
      return { requisitions: [], reimbursementPayments: [], feePayments: [], feeAccounts: filtered };
    }
    return { requisitions: [], reimbursementPayments: [], feePayments: [], feeAccounts: [] };
  }

  function buildReimbursedReportData(
    baseData: FinanceReportData,
    requisitions: RequisitionRecord[],
    payments: RequisitionPaymentRegisterRecord[],
  ): FinanceReportData {
    const totalRequested = requisitions.reduce(
      (sum, req) => sum + (req.requiresPayment ? Number(req.amount) : 0),
      0,
    );
    const totalReimbursed = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const awaitingProof = requisitions.filter((req) =>
      ['FINANCE_REVIEWED', 'PARTIALLY_PAID'].includes(req.status),
    ).length;

    const byCategory = requisitionCategoryOptions
      .map((cat) => {
        const catPayments = payments.filter((p) => p.requisition.category === cat.value);
        const catReqs = requisitions.filter((r) => r.category === cat.value);
        return {
          label: cat.label,
          count: catReqs.length,
          requested: catReqs.reduce((sum, r) => sum + (r.requiresPayment ? Number(r.amount) : 0), 0),
          paid: catPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0),
        };
      })
      .filter((row) => row.count > 0 || row.paid > 0);

    return {
      ...baseData,
      summary: {
        reimbursedRequests: requisitions.length,
        receiptsUploaded: payments.filter((p) => Boolean(p.receiptOriginalName)).length,
        awaitingProof,
        totalRequested,
        totalReimbursed,
      },
      charts: {
        reimbursementsByCategory: byCategory,
      },
    };
  }

  function printFormattedReport(
    item: ReportCatalogItem,
    data: FinanceReportData,
    details: {
      requisitions?: RequisitionRecord[];
      reimbursementPayments?: RequisitionPaymentRegisterRecord[];
      feePayments?: FeePaymentListRecord[];
      feeAccounts?: FeeAccountRecord[];
    },
    reqCategory?: '' | RequisitionCategory,
    from?: string,
    to?: string,
  ) {
    const reqCategoryLabel = reqCategory
      ? requisitionCategoryOptions.find((opt) => opt.value === reqCategory)?.label ?? reqCategory
      : undefined;
    openPrintableFinanceReport({
      title: item.name,
      category: item.category,
      categoryLabel: item.badgeLabel,
      generatedAt: data.generatedAt || new Date().toISOString(),
      generatedBy: user ? `${user.firstName} ${user.surname}` : undefined,
      periodFrom: from || data.period?.from,
      periodTo: to || data.period?.to,
      requisitionCategoryLabel: reqCategoryLabel,
      data,
      requisitions: details.requisitions,
      reimbursementPayments: details.reimbursementPayments,
      feePayments: details.feePayments,
      feeAccounts: details.feeAccounts,
    });
  }

  async function openPreview(item: ReportCatalogItem) {
    setError('');
    setNotice('');
    setPreviewItem(item);
    if (item.savedRecord) {
      setPreviewData(item.savedRecord.data);
      const details = await fetchDetailRows(item, appliedRequisitionCategory, appliedFrom, appliedTo);
      setPreviewRequisitions(details.requisitions);
      setPreviewReimbursementPayments(details.reimbursementPayments);
      setPreviewFeePayments(details.feePayments);
      setPreviewFeeAccounts(details.feeAccounts);
      return;
    }
    setPreviewLoading(true);
    setPreviewData(null);
    setPreviewRequisitions([]);
    setPreviewReimbursementPayments([]);
    setPreviewFeePayments([]);
    setPreviewFeeAccounts([]);
    try {
      const [data, details] = await Promise.all([
        getFinanceReport(item.category, {
          from: appliedFrom || undefined,
          to: appliedTo || undefined,
        }),
        fetchDetailRows(item, appliedRequisitionCategory, appliedFrom, appliedTo),
      ]);
      const finalData = item.filterKey === 'REIMBURSED_FUNDS'
        ? buildReimbursedReportData(data, details.requisitions, details.reimbursementPayments)
        : data;
      setPreviewData(finalData);
      setPreviewRequisitions(details.requisitions);
      setPreviewReimbursementPayments(details.reimbursementPayments);
      setPreviewFeePayments(details.feePayments);
      setPreviewFeeAccounts(details.feeAccounts);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to generate report preview.');
      setPreviewItem(null);
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleDownloadItem(item: ReportCatalogItem) {
    if (item.savedRecord) {
      const details = await fetchDetailRows(item, appliedRequisitionCategory, appliedFrom, appliedTo);
      if (item.fileType === 'PDF') {
        printFormattedReport(item, item.savedRecord.data, details, appliedRequisitionCategory, appliedFrom, appliedTo);
      } else {
        csvDownload(item.savedRecord.data, item.name, details);
      }
      return;
    }
    setDownloadingId(item.id);
    setError('');
    try {
      const [data, details] = await Promise.all([
        getFinanceReport(item.category, {
          from: appliedFrom || undefined,
          to: appliedTo || undefined,
        }),
        fetchDetailRows(item, appliedRequisitionCategory, appliedFrom, appliedTo),
      ]);
      const finalData = item.filterKey === 'REIMBURSED_FUNDS'
        ? buildReimbursedReportData(data, details.requisitions, details.reimbursementPayments)
        : data;
      if (item.fileType === 'PDF') {
        printFormattedReport(item, finalData, details, appliedRequisitionCategory, appliedFrom, appliedTo);
      } else {
        csvDownload(finalData, item.name, details);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to download report.');
    } finally {
      setDownloadingId('');
    }
  }

  async function handleExportAll() {
    setDownloadingId('ALL');
    setError('');
    try {
      const results = await Promise.all(
        standardReports.map(async (item) => {
          const [data, details] = await Promise.all([
            getFinanceReport(item.category, {
              from: appliedFrom || undefined,
              to: appliedTo || undefined,
            }),
            fetchDetailRows(item, appliedRequisitionCategory, appliedFrom, appliedTo),
          ]);
          const finalData = item.filterKey === 'REIMBURSED_FUNDS'
            ? buildReimbursedReportData(data, details.requisitions, details.reimbursementPayments)
            : data;
          return { item, data: finalData, details };
        }),
      );
      results.forEach(({ item, data, details }) => {
        csvDownload(data, item.name, details);
      });
      setNotice('Exported all financial reports.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to export reports.');
    } finally {
      setDownloadingId('');
    }
  }

  async function handleGenerateReport() {
    const isReqFilter = draftCategory === 'REQUISITIONS' || draftCategory === 'REIMBURSED_FUNDS';
    setAppliedCategory(draftCategory);
    setAppliedRequisitionCategory(isReqFilter ? draftRequisitionCategory : '');
    setAppliedFrom(draftFrom);
    setAppliedTo(draftTo);
    setPage(1);

    if (draftCategory !== 'ALL') {
      const target = draftCategory === 'REIMBURSED_FUNDS'
        ? standardReports.find((item) => item.filterKey === 'REIMBURSED_FUNDS')
        : standardReports.find((item) => item.category === draftCategory && item.filterKey !== 'REIMBURSED_FUNDS');
      if (target) {
        setPreviewItem(target);
        setPreviewLoading(true);
        setPreviewData(null);
        setPreviewRequisitions([]);
        setPreviewReimbursementPayments([]);
        setPreviewFeePayments([]);
        setPreviewFeeAccounts([]);
        try {
          const [data, details] = await Promise.all([
            getFinanceReport(target.category, {
              from: draftFrom || undefined,
              to: draftTo || undefined,
            }),
            fetchDetailRows(target, draftRequisitionCategory, draftFrom, draftTo),
          ]);
          const finalData = target.filterKey === 'REIMBURSED_FUNDS'
            ? buildReimbursedReportData(data, details.requisitions, details.reimbursementPayments)
            : data;
          setPreviewData(finalData);
          setPreviewRequisitions(details.requisitions);
          setPreviewReimbursementPayments(details.reimbursementPayments);
          setPreviewFeePayments(details.feePayments);
          setPreviewFeeAccounts(details.feeAccounts);
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : 'Unable to generate report.');
          setPreviewItem(null);
        } finally {
          setPreviewLoading(false);
        }
      }
    }
  }

  function handleReset() {
    setDraftCategory('ALL');
    setDraftRequisitionCategory('');
    setDraftFrom('');
    setDraftTo('');
    setAppliedCategory('ALL');
    setAppliedRequisitionCategory('');
    setAppliedFrom('');
    setAppliedTo('');
    setPage(1);
  }

  async function handleSaveSnapshot() {
    if (!previewItem || !previewData) return;
    setSavingSnapshot(true);
    setError('');
    try {
      await saveFinanceReport({
        title: `${previewItem.name} (${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })})`,
        category: previewItem.category,
        from: appliedFrom || undefined,
        to: appliedTo || undefined,
      });
      setNotice('Report snapshot saved to Available Reports.');
      await loadOverview();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save report snapshot.');
    } finally {
      setSavingSnapshot(false);
    }
  }

  const startIndex = filteredReports.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endIndex = Math.min(currentPage * pageSize, filteredReports.length);

  return (
    <div className="workflow-page fee-accounts-dashboard">
      <header className="fee-accounts-header reports-header-divider">
        <div className="fee-accounts-title">
          <span className="reports-title-icon">
            <BarChart3 aria-hidden="true" />
          </span>
          <div>
            <h1>Reports</h1>
            <p>View and generate comprehensive financial reports.</p>
          </div>
        </div>
      </header>

      {(demoMode || !token) && (
        <p className="flow-hint" role="status">
          Sign in to view live financial analytics and generate reports.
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

      <section className="fee-account-panel payments-filter-panel" aria-label="Report filters">
        <h2 className="payments-filter-heading">
          <Filter aria-hidden="true" />
          Report Filters
        </h2>

        <div className="reports-filter-grid">
          <label className="payments-filter-field">
            <span>Report Category</span>
            <div className="payments-select-wrap">
              <BarChart3 aria-hidden="true" />
              <select
                aria-label="Report category"
                value={draftCategory}
                onChange={(event) => {
                  const next = event.target.value as ReportFilterCategory;
                  setDraftCategory(next);
                  if (next !== 'REQUISITIONS' && next !== 'REIMBURSED_FUNDS') {
                    setDraftRequisitionCategory('');
                  }
                }}
              >
                <option value="ALL">All Categories</option>
                <option value="COLLECTIONS">Collections by Fee Category</option>
                <option value="PAYMENT_METHODS">Student Payments Report</option>
                <option value="REQUISITIONS">Requisitions Report</option>
                <option value="REIMBURSED_FUNDS">Reimbursed Funds Report</option>
                <option value="BALANCES">Outstanding Balances</option>
              </select>
            </div>
          </label>

          {(draftCategory === 'REQUISITIONS' || draftCategory === 'REIMBURSED_FUNDS') && (
            <label className="payments-filter-field">
              <span>Requisition Category</span>
              <div className="payments-select-wrap">
                <Filter aria-hidden="true" />
                <select
                  aria-label="Requisition category"
                  value={draftRequisitionCategory}
                  onChange={(event) => setDraftRequisitionCategory(event.target.value as '' | RequisitionCategory)}
                >
                  <option value="">All Requisition Categories</option>
                  {requisitionCategoryOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
            </label>
          )}

          <label className="payments-filter-field">
            <span>Date From</span>
            <div className="payments-select-wrap">
              <CalendarDays aria-hidden="true" />
              <input
                type="date"
                aria-label="Date from"
                className="reports-date-input"
                value={draftFrom}
                onChange={(event) => setDraftFrom(event.target.value)}
              />
            </div>
          </label>

          <label className="payments-filter-field">
            <span>Date To</span>
            <div className="payments-select-wrap">
              <CalendarDays aria-hidden="true" />
              <input
                type="date"
                aria-label="Date to"
                className="reports-date-input"
                value={draftTo}
                onChange={(event) => setDraftTo(event.target.value)}
              />
            </div>
          </label>

          <div className="payments-filter-actions">
            <button
              type="button"
              className="fee-header-button fee-header-primary"
              disabled={demoMode || !token || loading}
              onClick={() => void handleGenerateReport()}
            >
              <Search size={14} aria-hidden="true" />
              Generate Report
            </button>
            <button
              type="button"
              className="fee-header-button fee-header-secondary"
              onClick={handleReset}
            >
              <RotateCcw size={14} aria-hidden="true" />
              Reset
            </button>
          </div>
        </div>
      </section>

      <section className="fee-account-metrics" aria-label="Reports summary">
        <article className="fee-account-metric fee-metric-blue">
          <span>
            <Coins aria-hidden="true" />
          </span>
          <div>
            <small>Total Collections</small>
            <strong>{loading ? '…' : formatMk(metrics.totalCollections)}</strong>
            <em className="receipts-metric-trend is-positive">
              <ArrowUp size={10} aria-hidden="true" />
              Live collections total
            </em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-green">
          <span>
            <FileText aria-hidden="true" />
          </span>
          <div>
            <small>Total Reports</small>
            <strong>{loading ? '…' : metrics.totalReports.toLocaleString('en-US')}</strong>
            <em className="receipts-metric-trend is-positive">
              <ArrowUp size={10} aria-hidden="true" />
              +{metrics.thisMonthCount} this month
            </em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-purple">
          <span>
            <CalendarDays aria-hidden="true" />
          </span>
          <div>
            <small>Last Generated</small>
            <strong>{loading ? '…' : formatDate(metrics.lastGeneratedIso)}</strong>
            <em className="receipts-metric-trend">
              <Clock size={10} aria-hidden="true" />
              {loading ? '…' : formatTime(metrics.lastGeneratedIso)}
            </em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-teal">
          <span>
            <CheckCircle2 aria-hidden="true" />
          </span>
          <div>
            <small>Status</small>
            <strong>{demoMode || !token ? 'Offline' : 'System Healthy'}</strong>
            <em>{demoMode || !token ? 'Sign in required' : 'All systems operational'}</em>
          </div>
        </article>
      </section>

      <section className="fee-account-panel" aria-label="Available reports">
        <div className="fee-account-panel-heading">
          <div>
            <h2>
              <FileText aria-hidden="true" />
              Available Reports
            </h2>
          </div>

          <button
            type="button"
            className="fee-header-button fee-header-secondary"
            disabled={demoMode || !token || loading || downloadingId === 'ALL'}
            onClick={() => void handleExportAll()}
          >
            <Download size={14} aria-hidden="true" />
            {downloadingId === 'ALL' ? 'Exporting…' : 'Export All'}
          </button>
        </div>

        <div className="receipts-table-wrap">
          <table className="payments-table">
            <thead>
              <tr>
                <th>Report Name</th>
                <th>Description</th>
                <th>Category</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} className="fee-table-empty">
                    Loading reports…
                  </td>
                </tr>
              ) : paginatedReports.length === 0 ? (
                <tr>
                  <td colSpan={4} className="fee-table-empty">
                    No reports match the selected category.
                  </td>
                </tr>
              ) : (
                paginatedReports.map((item) => {
                  const fileClass =
                    item.fileType === 'XLS'
                      ? 'is-xls'
                      : item.fileType === 'PDF'
                        ? 'is-pdf'
                        : 'is-chart';

                  return (
                    <tr key={item.id}>
                      <td>
                        <div className="reports-name-cell">
                          <span className={`reports-file-badge ${fileClass}`} aria-hidden="true">
                            {item.fileType === 'CHART' ? <BarChart3 size={14} /> : item.fileType}
                          </span>
                          <strong style={{ color: '#142f4f' }}>{item.name}</strong>
                        </div>
                      </td>
                      <td>{item.description}</td>
                      <td>
                        <span className={`reports-category-pill ${item.badgeClass}`}>
                          {item.badgeLabel}
                        </span>
                      </td>
                      <td>
                        <div className="reports-row-actions">
                          <button
                            type="button"
                            className="reports-action-btn is-view"
                            disabled={demoMode || !token}
                            onClick={() => void openPreview(item)}
                          >
                            <Eye size={13} aria-hidden="true" />
                            View
                          </button>
                          <button
                            type="button"
                            className="reports-action-btn is-download"
                            disabled={demoMode || !token || downloadingId === item.id}
                            onClick={() => void handleDownloadItem(item)}
                          >
                            <Download size={13} aria-hidden="true" />
                            {downloadingId === item.id ? 'Preparing…' : 'Download'}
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

        <div className="payments-pagination-footer">
          <div className="payments-pagination-controls">
            <button
              type="button"
              className="payments-page-btn"
              aria-label="Previous page"
              disabled={currentPage <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              <ChevronLeft size={13} aria-hidden="true" />
            </button>

            {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((num) => (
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
              aria-label="Next page"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
            >
              <ChevronRight size={13} aria-hidden="true" />
            </button>

            <span style={{ marginLeft: 8 }}>
              Showing {startIndex} - {endIndex} of {filteredReports.length} reports
            </span>
          </div>
        </div>
      </section>

      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Report preview: ${previewItem.name}`}
          onClick={(event) => {
            if (event.target === event.currentTarget && !savingSnapshot) {
              setPreviewItem(null);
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
          <div
            style={{
              width: '100%',
              maxWidth: '44rem',
              maxHeight: '90vh',
              overflowY: 'auto',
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
                <p className="eyebrow" style={{ marginBottom: 4 }}>FINANCIAL REPORT</p>
                <h2 style={{ margin: 0, fontSize: '1.15rem', color: '#0c2348' }}>
                  {previewItem.name}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close report preview"
                onClick={() => setPreviewItem(null)}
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

            {previewLoading ? (
              <p className="fee-table-empty">Generating live report…</p>
            ) : previewData ? (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem' }}>
                  {Object.entries(previewData.summary).map(([key, value]) => (
                    <div
                      key={key}
                      style={{
                        padding: '0.85rem',
                        borderRadius: '0.75rem',
                        border: '1px solid #e2e8f0',
                        backgroundColor: '#f8fafd',
                      }}
                    >
                      <div style={{ fontSize: '0.75rem', color: '#637a96', fontWeight: 600 }}>
                        {formatSummaryLabel(key)}
                      </div>
                      <div style={{ marginTop: 4, fontSize: '1rem', fontWeight: 700, color: '#0c2348' }}>
                        {isMoneyKey(key) ? formatMk(value) : value.toLocaleString('en-US')}
                      </div>
                    </div>
                  ))}
                </div>

                {Object.entries(previewData.charts).map(([chartName, rows]) => (
                  <div key={chartName} style={{ display: 'grid', gap: '0.5rem' }}>
                    <h3 style={{ margin: 0, fontSize: '0.9rem', color: '#142f4f' }}>
                      {formatSummaryLabel(chartName)}
                    </h3>
                    <div className="receipts-table-wrap">
                      <table className="payments-table" style={{ minWidth: 0 }}>
                        <thead>
                          <tr>
                            <th>Label</th>
                            <th>Count</th>
                            <th>Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.length === 0 ? (
                            <tr>
                              <td colSpan={3} className="fee-table-empty">No breakdown data available.</td>
                            </tr>
                          ) : (
                            rows.map((row) => {
                              const amountVal = row.amount ?? row.balance ?? row.paid ?? row.requested;
                              return (
                                <tr key={row.label}>
                                  <td>{row.label}</td>
                                  <td>{row.count !== undefined ? row.count.toLocaleString('en-US') : '—'}</td>
                                  <td>{amountVal !== undefined ? formatMk(amountVal) : '—'}</td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}

                {(previewItem.category === 'COLLECTIONS' || previewItem.category === 'PAYMENT_METHODS') && previewFeePayments.length > 0 && (
                  <div style={{ display: 'grid', gap: '0.5rem' }}>
                    <h3 style={{ margin: 0, fontSize: '0.9rem', color: '#142f4f' }}>
                      {previewItem.category === 'COLLECTIONS'
                        ? `Detailed Student Collections (${previewFeePayments.length})`
                        : `Detailed Student Payments (${previewFeePayments.length})`}
                    </h3>
                    <div className="receipts-table-wrap">
                      <table className="payments-table" style={{ minWidth: 0 }}>
                        <thead>
                          <tr>
                            <th>Receipt / Ref</th>
                            <th>Student</th>
                            <th>Student #</th>
                            <th>Fee Item</th>
                            <th>Method</th>
                            <th>Date</th>
                            <th>Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {previewFeePayments.map((payment) => {
                            const student = payment.studentFeeAccount?.student;
                            const fee = payment.studentFeeAccount?.feeStructure;
                            return (
                              <tr key={payment.id}>
                                <td>{payment.receipt?.receiptNumber || payment.reference || '—'}</td>
                                <td>{student?.user ? `${student.user.firstName} ${student.user.surname}` : '—'}</td>
                                <td>{student?.studentNumber || '—'}</td>
                                <td>{fee ? fee.name : '—'}</td>
                                <td>{payment.method.replaceAll('_', ' ')}</td>
                                <td>{formatDate(payment.paidAt)}</td>
                                <td>{formatMk(Number(payment.amount))}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {previewItem.category === 'BALANCES' && previewFeeAccounts.length > 0 && (
                  <div style={{ display: 'grid', gap: '0.5rem' }}>
                    <h3 style={{ margin: 0, fontSize: '0.9rem', color: '#142f4f' }}>
                      Detailed Student Outstanding Balances ({previewFeeAccounts.length})
                    </h3>
                    <div className="receipts-table-wrap">
                      <table className="payments-table" style={{ minWidth: 0 }}>
                        <thead>
                          <tr>
                            <th>Student</th>
                            <th>Student #</th>
                            <th>Fee Structure</th>
                            <th>Due</th>
                            <th>Paid</th>
                            <th>Balance</th>
                          </tr>
                        </thead>
                        <tbody>
                          {previewFeeAccounts.map((account) => (
                            <tr key={account.id}>
                              <td>{account.student.user.firstName} {account.student.user.surname}</td>
                              <td>{account.student.studentNumber || '—'}</td>
                              <td>{account.feeStructure.name}</td>
                              <td>{formatMk(Number(account.amountDue))}</td>
                              <td>{formatMk(Number(account.amountPaid))}</td>
                              <td>{formatMk(Number(account.balance))}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {previewItem.category === 'REQUISITIONS' && previewReimbursementPayments.length > 0 && (
                  <div style={{ display: 'grid', gap: '0.5rem' }}>
                    <h3 style={{ margin: 0, fontSize: '0.9rem', color: '#142f4f' }}>
                      Detailed Reimbursed Funds &amp; Payment Receipts ({previewReimbursementPayments.length})
                    </h3>
                    <div className="receipts-table-wrap">
                      <table className="payments-table" style={{ minWidth: 0 }}>
                        <thead>
                          <tr>
                            <th>Reference</th>
                            <th>Requisition</th>
                            <th>Category</th>
                            <th>Beneficiary</th>
                            <th>Method</th>
                            <th>Date Paid</th>
                            <th>Amount</th>
                            <th>Receipt</th>
                          </tr>
                        </thead>
                        <tbody>
                          {previewReimbursementPayments.map((payment) => (
                            <tr key={payment.id}>
                              <td>{payment.requisition.requestNumber}</td>
                              <td>{payment.requisition.title}</td>
                              <td>{requisitionCategoryOptions.find((opt) => opt.value === payment.requisition.category)?.label ?? payment.requisition.category}</td>
                              <td>{payment.requisition.beneficiaryName || '—'}</td>
                              <td>{payment.method.replaceAll('_', ' ')}</td>
                              <td>{formatDate(payment.paidAt)}</td>
                              <td>{formatMk(Number(payment.amount))}</td>
                              <td>{payment.receiptOriginalName || 'No receipt'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {previewItem.category === 'REQUISITIONS' && previewRequisitions.length > 0 && (
                  <div style={{ display: 'grid', gap: '0.5rem' }}>
                    <h3 style={{ margin: 0, fontSize: '0.9rem', color: '#142f4f' }}>
                      Detailed Requisitions &amp; Reimbursements ({previewRequisitions.length})
                    </h3>
                    <div className="receipts-table-wrap">
                      <table className="payments-table" style={{ minWidth: 0 }}>
                        <thead>
                          <tr>
                            <th>Reference</th>
                            <th>Title</th>
                            <th>Category</th>
                            <th>Status</th>
                            <th>Requested</th>
                            <th>Paid</th>
                          </tr>
                        </thead>
                        <tbody>
                          {previewRequisitions.map((req) => (
                            <tr key={req.id}>
                              <td>{req.requestNumber}</td>
                              <td>{req.title}</td>
                              <td>{requisitionCategoryOptions.find((opt) => opt.value === req.category)?.label ?? req.category}</td>
                              <td>{req.status.replaceAll('_', ' ')}</td>
                              <td>{req.requiresPayment ? formatMk(Number(req.amount)) : '—'}</td>
                              <td>{formatMk(Number(req.amountPaid))}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {!previewItem.savedRecord && (
                    <button
                      type="button"
                      className="fee-header-button fee-header-secondary"
                      disabled={savingSnapshot}
                      onClick={() => void handleSaveSnapshot()}
                    >
                      <Save size={14} aria-hidden="true" />
                      {savingSnapshot ? 'Saving…' : 'Save Snapshot'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="fee-header-button fee-header-secondary"
                    onClick={() =>
                      printFormattedReport(
                        previewItem,
                        previewData,
                        {
                          requisitions: previewRequisitions,
                          reimbursementPayments: previewReimbursementPayments,
                          feePayments: previewFeePayments,
                          feeAccounts: previewFeeAccounts,
                        },
                        appliedRequisitionCategory,
                        appliedFrom,
                        appliedTo,
                      )
                    }
                  >
                    <Printer size={14} aria-hidden="true" />
                    Print / Save PDF
                  </button>
                  <button
                    type="button"
                    className="fee-header-button fee-header-primary"
                    onClick={() =>
                      csvDownload(previewData, previewItem.name, {
                        requisitions: previewRequisitions,
                        reimbursementPayments: previewReimbursementPayments,
                        feePayments: previewFeePayments,
                        feeAccounts: previewFeeAccounts,
                      })
                    }
                  >
                    <Download size={14} aria-hidden="true" />
                    Download CSV
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
