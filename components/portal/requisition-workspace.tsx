'use client';

import { WorkDialog } from './work-dialog';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  CircleDollarSign,
  ClipboardList,
  Clock3,
  Eye,
  FilePlus2,
  ListFilter,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { downloadArchiveDocument, type ArchiveItem } from '@/lib/archive-api';
import {
  createRequisition,
  listRequisitionPayments,
  listRequisitions,
  recordRequisitionPayment,
  reviewRequisition,
  reviewRequisitionForFinance,
  submitRequisition,
  uploadRequisitionDocuments,
  updateRequisition,
  type RequisitionCategory,
  type RequisitionInput,
  type RequisitionPaymentRegisterRecord,
  type RequisitionRecord,
  type RequisitionStatus,
} from '@/lib/requisitions-api';
import type { BackendRole } from '@/lib/api';

type Props = { role: string };
type FormValues = {
  title: string;
  description: string;
  category: RequisitionCategory;
  requiresPayment: boolean;
  amount: string;
  beneficiaryName: string;
  destinationProvider: string;
  destinationAccount: string;
};

const initialForm: FormValues = {
  title: '',
  description: '',
  category: 'GOODS',
  requiresPayment: true,
  amount: '',
  beneficiaryName: '',
  destinationProvider: '',
  destinationAccount: '',
};

const statusLabels: Record<RequisitionStatus, string> = {
  DRAFT: 'Draft',
  PENDING_DIRECTOR: 'Awaiting Director',
  DIRECTOR_RETURNED: 'Returned by Director',
  PENDING_FINANCE: 'Awaiting Finance',
  FINANCE_RETURNED: 'Returned by Finance',
  FINANCE_REVIEWED: 'Reimbursed · Awaiting proof',
  PARTIALLY_PAID: 'Partially paid',
  APPROVED: 'Approved',
  PAID: 'Paid',
  REJECTED: 'Rejected',
};

const categories: { value: RequisitionCategory; label: string }[] = [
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

function amount(value: number | string) {
  return new Intl.NumberFormat('en-MW', {
    style: 'currency',
    currency: 'MWK',
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function isEditableStatus(status: RequisitionStatus) {
  return ['DRAFT', 'DIRECTOR_RETURNED', 'FINANCE_RETURNED'].includes(status);
}

export function RequisitionWorkspace({ role }: Props) {
  const { user, token, demoMode } = useAuth();
  const backendRole = (user?.role ?? '') as BackendRole;
  const canCreate = ['secretariat', 'administration', 'system-admin'].includes(role);
  const isDirector = backendRole === 'DIRECTOR' || role === 'director';
  const isFinance = backendRole === 'FINANCE' || role === 'finance';
  const [items, setItems] = useState<RequisitionRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [registerTablePage, setRegisterTablePage] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<RequisitionRecord | null>(null);
  const [form, setForm] = useState<FormValues>(initialForm);
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [payingId, setPayingId] = useState('');
  const [selectedRequestId, setSelectedRequestId] = useState('');
  const [reimbursementPayments, setReimbursementPayments] = useState<RequisitionPaymentRegisterRecord[]>([]);
  const [receiptCategoryFilter, setReceiptCategoryFilter] = useState<RequisitionCategory | ''>('');

  useEffect(() => {
    if (!selectedRequestId) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && busyId !== selectedRequestId) {
        setSelectedRequestId('');
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [busyId, selectedRequestId]);

  const fetchAll = useCallback(async () => {
    const [result, paymentRecords] = await Promise.all([
      listRequisitions({
        status: (statusFilter || undefined) as RequisitionStatus | undefined,
        search: search.trim() || undefined,
        page,
        limit: 50,
      }),
      listRequisitionPayments().catch(() => null),
    ]);
    const derivedPayments: RequisitionPaymentRegisterRecord[] = paymentRecords ?? result.items.flatMap((item) =>
      item.payments.map((payment) => ({
        ...payment,
        requisition: {
          id: item.id,
          requestNumber: item.requestNumber,
          title: item.title,
          category: item.category,
          amount: item.amount,
          amountPaid: item.amountPaid,
          status: item.status,
          beneficiaryName: item.beneficiaryName,
          requestedBy: {
            firstName: item.requestedBy.firstName,
            surname: item.requestedBy.surname,
          },
        },
      })),
    );
    return { result, derivedPayments };
  }, [page, search, statusFilter]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { result, derivedPayments } = await fetchAll();
      setItems(result.items);
      setTotal(result.total);
      setReimbursementPayments(derivedPayments);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load requisitions.');
    } finally {
      setLoading(false);
    }
  }, [fetchAll]);

  useEffect(() => {
    if (!token || demoMode) return;
    let active = true;
    fetchAll().then(({ result, derivedPayments }) => {
      if (!active) return;
      setItems(result.items);
      setTotal(result.total);
      setReimbursementPayments(derivedPayments);
      setLoading(false);
    }).catch((reason: unknown) => {
      if (!active) return;
      setError(reason instanceof Error ? reason.message : 'Unable to load requisitions.');
      setLoading(false);
    });
    return () => { active = false; };
  }, [demoMode, fetchAll, token]);

  const canReview = useMemo(() => (item: RequisitionRecord) => (
    isDirector && item.status === 'PENDING_DIRECTOR'
  ), [isDirector]);

  const dashboard = useMemo(() => {
    const completed = items.filter((item) =>
      ['FINANCE_REVIEWED', 'PARTIALLY_PAID', 'APPROVED', 'PAID'].includes(item.status),
    ).length;
    const pending = items.filter((item) =>
      ['PENDING_DIRECTOR', 'PENDING_FINANCE'].includes(item.status),
    ).length;
    const rejected = items.filter((item) => item.status === 'REJECTED').length;
    const categoryCounts = categories
      .map((category) => ({
        ...category,
        count: items.filter((item) => item.category === category.value).length,
      }))
      .filter((category) => category.count > 0)
      .sort((left, right) => right.count - left.count)
      .slice(0, 3);

    return {
      completed,
      pending,
      rejected,
      categoryCounts,
      recent: [...items]
        .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))
        .slice(0, 5),
    };
  }, [items]);

  const registerPageSize = 5;
  const registerTablePages = Math.max(1, Math.ceil(items.length / registerPageSize));
  const registerCurrentPage = Math.min(registerTablePage, registerTablePages);
  const registerItems = useMemo(() => {
    const start = (registerCurrentPage - 1) * registerPageSize;
    return items.slice(start, start + registerPageSize);
  }, [items, registerCurrentPage]);

  function startEdit(item: RequisitionRecord) {
    setEditing(item);
    setForm({
      title: item.title,
      description: item.description,
      category: item.category,
      requiresPayment: item.requiresPayment,
      amount: String(item.amount),
      beneficiaryName: item.beneficiaryName ?? '',
      destinationProvider: item.destinationProvider ?? '',
      destinationAccount: item.destinationAccount ?? '',
    });
    setFiles([]);
    setSelectedRequestId('');
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditing(null);
    setForm(initialForm);
    setFiles([]);
  }

  function toInput(): RequisitionInput {
    return {
      title: form.title.trim(),
      description: form.description.trim(),
      category: form.category,
      requiresPayment: form.requiresPayment,
      amount: form.requiresPayment ? Number(form.amount) : 0,
      beneficiaryName: form.beneficiaryName.trim() || undefined,
      destinationProvider: form.destinationProvider.trim() || undefined,
      destinationAccount: form.destinationAccount.trim() || undefined,
      documents: files,
    };
  }

  async function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editing) {
        const { documents, ...fields } = toInput();
        await updateRequisition(editing.id, fields);
        if (documents?.length) await uploadRequisitionDocuments(editing.id, documents);
      } else {
        await createRequisition(toInput());
      }
      closeForm();
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save the requisition.');
    } finally {
      setSaving(false);
    }
  }

  async function runAction(id: string, action: () => Promise<unknown>): Promise<boolean> {
    setBusyId(id);
    setError('');
    try {
      await action();
      await load();
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The requisition action failed.');
      return false;
    } finally {
      setBusyId('');
    }
  }

  async function submitForApproval(item: RequisitionRecord) {
    await runAction(item.id, () => submitRequisition(item.id));
  }

  async function directorDecision(item: RequisitionRecord, action: 'APPROVE' | 'RETURN' | 'REJECT') {
    const note = notes[item.id]?.trim();
    if (action !== 'APPROVE' && !note) {
      setError('Add a note before returning or rejecting a requisition.');
      return;
    }
    await runAction(item.id, () => reviewRequisition(item.id, action, note));
    setNotes((current) => ({ ...current, [item.id]: '' }));
  }

  async function financeDecision(item: RequisitionRecord, action: 'APPROVE_PAYMENT' | 'RETURN') {
    const note = notes[item.id]?.trim();
    if (action === 'RETURN' && !note) {
      setError('Add a note before returning a requisition.');
      return;
    }
    const ok = await runAction(item.id, () => reviewRequisitionForFinance(item.id, action, note));
    if (!ok) return;
    setNotes((current) => ({ ...current, [item.id]: '' }));
    if (action === 'APPROVE_PAYMENT') {
      setPayingId(item.id);
    }
  }

  async function submitPayment(event: FormEvent<HTMLFormElement>, item: RequisitionRecord) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const receipt = formData.get('receipt');
    if (!(receipt instanceof File) || receipt.size === 0) {
      setError('Attach the bank or payment receipt to record a transfer.');
      return;
    }
    const saved = await runAction(item.id, () => recordRequisitionPayment(item.id, {
      amount: Number(formData.get('amount')),
      method: String(formData.get('method')) as 'BANK_TRANSFER' | 'CASH' | 'AIRTEL_MONEY' | 'TNM_MPAMBA' | 'OTHER',
      reference: String(formData.get('reference') || '').trim() || undefined,
      notes: String(formData.get('notes') || '').trim() || undefined,
      paidAt: String(formData.get('paidAt') || '') || undefined,
      receipt,
    }));
    if (saved) setPayingId('');
  }

  async function downloadPaymentReceipt(
    payment: {
      id: string;
      receiptOriginalName: string | null;
      receiptMimeType: string | null;
      receiptSizeBytes: number | null;
      paidAt: string;
      reference: string | null;
    },
    requisition: {
      id: string;
      title: string;
      requestNumber: string;
      status: RequisitionStatus;
      beneficiaryName: string | null;
    },
  ) {
    if (!payment.receiptOriginalName) return;
    setBusyId(`${requisition.id}-${payment.id}`);
    setError('');
    const archiveItem: ArchiveItem = {
      id: payment.id,
      source: 'receipt',
      category: 'PAYMENT_RECEIPT',
      title: requisition.title,
      originalName: payment.receiptOriginalName,
      mimeType: payment.receiptMimeType || 'application/octet-stream',
      sizeBytes: payment.receiptSizeBytes || 0,
      uploadedAt: payment.paidAt,
      reference: payment.reference || requisition.requestNumber,
      status: requisition.status,
      person: requisition.beneficiaryName,
      programme: null,
      intake: null,
      studentNumber: null,
    };
    try {
      await downloadArchiveDocument(archiveItem);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to download the payment receipt.');
    } finally {
      setBusyId('');
    }
  }

  const filteredReimbursementPayments = useMemo(() => (
    receiptCategoryFilter
      ? reimbursementPayments.filter((payment) => payment.requisition.category === receiptCategoryFilter)
      : reimbursementPayments
  ), [receiptCategoryFilter, reimbursementPayments]);

  const reimbursementReceiptGroups = useMemo(() => (
    categories
      .map((category) => {
        const rows = filteredReimbursementPayments
          .filter((payment) => payment.requisition.category === category.value)
          .sort((left, right) => Date.parse(right.paidAt) - Date.parse(left.paidAt));
        return {
          ...category,
          rows,
          subtotal: rows.reduce((sum, payment) => sum + Number(payment.amount), 0),
        };
      })
      .filter((group) => group.rows.length > 0)
  ), [filteredReimbursementPayments]);

  const filteredReimbursementsTotal = useMemo(
    () => filteredReimbursementPayments.reduce((sum, payment) => sum + Number(payment.amount), 0),
    [filteredReimbursementPayments],
  );

  if (demoMode || !token) {
    return (
      <main className="connected-workspace">
        <header className="connected-heading">
          <div><p className="eyebrow">FINANCE & OPERATIONS</p><h1>Requisitions</h1></div>
        </header>
        <div className="connected-notice">
          Sign in with a connected HOSOM account to view and manage live requisitions. No sample records are shown.
        </div>
      </main>
    );
  }

  return (
    <main className="connected-workspace">
      <header className="connected-heading">
        <div>
          <p className="eyebrow">FINANCE & OPERATIONS · CONNECTED WORKFLOW</p>
          <h1>Requisitions</h1>
          <p>Prepare requests, route them to the Director, then let Finance review and record completed payments.</p>
        </div>
        {canCreate && <button className="connected-primary" onClick={() => { setError(""); setEditing(null); setForm(initialForm); setShowForm(true); }}>New requisition</button>}
      </header>

      <div className="connected-workflow-note">
        Payment is recorded after Finance completes the transfer outside HOSOM. A transfer receipt is required; this workspace does not initiate bank payments.
      </div>

      {error && <div className="connected-error" role="alert">{error}</div>}

      <section className="requisition-dashboard" aria-label="Requisition summary">
        <article className="requisition-metric metric-total">
          <span className="requisition-metric-icon"><ClipboardList aria-hidden="true" /></span>
          <div><span>Total requests</span><strong>{total}</strong><small>All requisitions</small></div>
        </article>
        <article className="requisition-metric metric-approved">
          <span className="requisition-metric-icon"><CheckCircle2 aria-hidden="true" /></span>
          <div><span>Approved</span><strong>{dashboard.completed}</strong><small>Ready or completed</small></div>
        </article>
        <article className="requisition-metric metric-pending">
          <span className="requisition-metric-icon"><Clock3 aria-hidden="true" /></span>
          <div><span>Pending</span><strong>{dashboard.pending}</strong><small>Awaiting review</small></div>
        </article>
        <article className="requisition-metric metric-rejected">
          <span className="requisition-metric-icon"><XCircle aria-hidden="true" /></span>
          <div><span>Rejected</span><strong>{dashboard.rejected}</strong><small>Rejected requests</small></div>
        </article>
      </section>

      <section className="requisition-dashboard-grid">
        <article className="requisition-dashboard-panel requisition-recent-panel">
          <div className="requisition-dashboard-panel-heading">
            <h2><ClipboardList aria-hidden="true" /> Recent requisitions</h2>
            <button type="button" onClick={() => { setSearch(''); setStatusFilter(''); setPage(1); }}>View all →</button>
          </div>
          {loading ? <div className="requisition-dashboard-empty">Loading requisitions…</div> : dashboard.recent.length === 0 ? (
            <div className="requisition-dashboard-empty">No requisitions yet.</div>
          ) : (
            <div className="requisition-dashboard-table-wrap">
              <table className="requisition-dashboard-table">
                <thead><tr><th>#</th><th>Title</th><th>Category</th><th>Amount</th><th>Status</th><th>Date</th><th>Actions</th></tr></thead>
                <tbody>{dashboard.recent.map((item, index) => (
                  <tr key={item.id}>
                    <td>{index + 1}</td>
                    <td>{item.title}</td>
                    <td>{categories.find((category) => category.value === item.category)?.label ?? item.category}</td>
                    <td>{item.requiresPayment ? amount(item.amount) : '—'}</td>
                    <td><span className={`connected-status status-${item.status.toLowerCase()}`}>{statusLabels[item.status]}</span></td>
                    <td>{new Date(item.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                    <td><button type="button" className="requisition-view-button" onClick={() => setSelectedRequestId(item.id)} aria-label={`View ${item.title}`}><Eye size={14} aria-hidden="true" /></button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </article>

        <article className="requisition-dashboard-panel requisition-category-panel">
          <div className="requisition-dashboard-panel-heading"><h2><CircleDollarSign aria-hidden="true" /> Requisition by category</h2></div>
          {dashboard.categoryCounts.length === 0 ? <div className="requisition-dashboard-empty">No category data yet.</div> : (
            <div className="requisition-category-content">
              <div className="requisition-category-chart"><strong>{total}</strong><span>Total</span></div>
              <div className="requisition-category-legend">
                {dashboard.categoryCounts.map((category, index) => (
                  <div key={category.value} className={`category-color-${index}`}><span>{category.label}</span><strong>{Math.round((category.count / Math.max(items.length, 1)) * 100)}%</strong></div>
                ))}
              </div>
            </div>
          )}
        </article>

        <aside className="requisition-dashboard-panel requisition-quick-actions">
          <div className="requisition-dashboard-panel-heading"><h2><CircleDollarSign aria-hidden="true" /> Quick actions</h2></div>
          {canCreate && <button type="button" className="connected-primary" onClick={() => { setError(""); setEditing(null); setForm(initialForm); setShowForm(true); }}><FilePlus2 size={15} aria-hidden="true" /> New requisition</button>}
          <button type="button" className="connected-secondary" onClick={() => { setStatusFilter('PENDING_FINANCE'); setPage(1); }}><Clock3 size={15} aria-hidden="true" /> Review pending</button>
          <button type="button" className="connected-secondary" onClick={() => { setSearch(''); setStatusFilter(''); setPage(1); }}><ListFilter size={15} aria-hidden="true" /> View all requests</button>
        </aside>
      </section>

      {showForm && (
        <WorkDialog enabled={role === 'secretariat'} title={editing ? 'Revise requisition' : 'New requisition'} busy={saving} error={error} onDismiss={closeForm}>
        <section className="connected-panel connected-form-panel">
          <div className="connected-panel-heading">
            <div><p className="eyebrow">{editing ? 'UPDATE REQUEST' : 'NEW REQUEST'}</p><h2>{editing ? 'Revise requisition' : 'Create requisition draft'}</h2></div>
            <button type="button" className="connected-quiet" disabled={saving} onClick={closeForm}>Close</button>
          </div>
          <form className="connected-form" onSubmit={saveDraft}>
            <label>Request title<input required maxLength={180} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
            <label>Category<select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value as RequisitionCategory })}>{categories.map((category) => <option value={category.value} key={category.value}>{category.label}</option>)}</select></label>
            <label className="connected-form-wide">Purpose and justification<textarea required minLength={5} rows={4} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
            <label className="connected-checkbox"><input type="checkbox" checked={form.requiresPayment} onChange={(event) => setForm({ ...form, requiresPayment: event.target.checked })} /> This requisition requires payment</label>
            {form.requiresPayment && <>
              <label>Requested amount (MWK)<input required type="number" min="0.01" step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} /></label>
              <label>Beneficiary name<input required maxLength={180} value={form.beneficiaryName} onChange={(event) => setForm({ ...form, beneficiaryName: event.target.value })} /></label>
              <label>Bank / payment provider<input maxLength={120} value={form.destinationProvider} onChange={(event) => setForm({ ...form, destinationProvider: event.target.value })} /></label>
              <label>Destination account details<input required maxLength={120} value={form.destinationAccount} onChange={(event) => setForm({ ...form, destinationAccount: event.target.value })} /></label>
            </>}
            <label className="connected-form-wide">Supporting documents<input type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.webp,.txt" onChange={(event) => setFiles(Array.from(event.target.files ?? []))} /><small>Quotes, invoices and other supporting files. Maximum 10 files per request.</small></label>
            <div className="connected-form-actions connected-form-wide">
              <button type="button" className="connected-quiet" disabled={saving} onClick={closeForm}>Cancel</button>
              <button className="connected-primary" disabled={saving}>{saving ? 'Saving…' : 'Save draft'}</button>
            </div>
          </form>
        </section>
        </WorkDialog>
      )}

      <section className="connected-panel">
        <div className="connected-panel-heading">
          <div><p className="eyebrow">REGISTER</p><h2>Request register</h2><span>{total} live requisition{total === 1 ? '' : 's'}</span></div>
          <div className="connected-filters">
            <input aria-label="Search requisitions" type="search" placeholder="Search title or reference" value={search} onChange={(event) => { setLoading(true); setPage(1); setRegisterTablePage(1); setSelectedRequestId(''); setSearch(event.target.value); }} />
            <select aria-label="Filter by status" value={statusFilter} onChange={(event) => { setLoading(true); setPage(1); setRegisterTablePage(1); setSelectedRequestId(''); setStatusFilter(event.target.value); }}>
              <option value="">All statuses</option>
              {Object.entries(statusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
          </div>
        </div>
        {loading ? <div className="connected-empty">Loading live requisitions…</div> : items.length === 0 ? (
          <div className="connected-empty">{error ? 'Requisitions could not be loaded.' : 'No requisitions match this view.'}</div>
        ) : (
          <>
          <div className="request-register-table-wrap">
            <table className="request-register-table">
              <thead>
                <tr><th>#</th><th>Reference</th><th>Title</th><th>Category</th><th>Amount</th><th>Status</th><th>Date</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {registerItems.map((item, index) => (
                  <tr key={item.id}>
                    <td>{(registerCurrentPage - 1) * registerPageSize + index + 1}</td>
                    <td>{item.requestNumber}</td>
                    <td>{item.title}</td>
                    <td>{categories.find((category) => category.value === item.category)?.label ?? item.category}</td>
                    <td>{item.requiresPayment ? amount(item.amount) : '—'}</td>
                    <td><span className={`connected-status status-${item.status.toLowerCase()}`}>{statusLabels[item.status]}</span></td>
                    <td>{new Date(item.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                    <td><button type="button" className="request-register-open" onClick={() => setSelectedRequestId(item.id)}>{selectedRequestId === item.id ? 'Open' : 'View'}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="request-register-footer">
              <span>Showing {(registerCurrentPage - 1) * registerPageSize + 1}–{Math.min(registerCurrentPage * registerPageSize, items.length)} of {items.length} records</span>
              <div className="request-register-pagination">
                <button type="button" onClick={() => setRegisterTablePage((current) => Math.max(1, current - 1))} disabled={registerCurrentPage === 1}>‹</button>
                <span>{registerCurrentPage}</span>
                <button type="button" onClick={() => setRegisterTablePage((current) => Math.min(registerTablePages, current + 1))} disabled={registerCurrentPage === registerTablePages}>›</button>
              </div>
            </div>
          </div>

          {selectedRequestId && items.some((item) => item.id === selectedRequestId) && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Requisition details"
              onClick={(event) => {
                if (event.target === event.currentTarget && busyId !== selectedRequestId) {
                  setSelectedRequestId('');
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
              <div
                style={{
                  width: '100%',
                  maxWidth: '48rem',
                  maxHeight: '90vh',
                  overflowY: 'auto',
                  backgroundColor: '#ffffff',
                  borderRadius: '0.9rem',
                  border: '1px solid #e2e8f0',
                  boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
                  padding: '1.25rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.75rem',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '1rem',
                    paddingBottom: '0.75rem',
                    borderBottom: '1px solid #e2e8f0',
                  }}
                >
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      letterSpacing: '0.08em',
                      textTransform: 'uppercase',
                      color: '#64748b',
                    }}
                  >
                    Requisition Details
                  </span>
                  <button
                    type="button"
                    aria-label="Close requisition details"
                    onClick={() => setSelectedRequestId('')}
                    disabled={busyId === selectedRequestId}
                    style={{
                      width: '2rem',
                      height: '2rem',
                      borderRadius: '9999px',
                      border: '1px solid #e2e8f0',
                      backgroundColor: '#f8fafc',
                      color: '#475569',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <X size={15} aria-hidden="true" />
                  </button>
                </div>

                {error && (
                  <div className="connected-error" role="alert" style={{ margin: 0 }}>
                    {error}
                  </div>
                )}

                <div className="requisition-list" style={{ marginTop: 0 }}>
                  {items.filter((item) => item.id === selectedRequestId).map((item) => {
                    const remaining = Math.max(0, Number(item.amount) - Number(item.amountPaid));
                    const isRequester = user?.id === item.requestedById || backendRole === 'SYSTEM_ADMIN';
                    return (
                      <article className="requisition-card" id={`requisition-${item.id}`} key={item.id}>
                        <div className="requisition-card-top">
                          <div className="requisition-card-title">
                            <span className="requisition-reference">{item.requestNumber} · {categories.find((category) => category.value === item.category)?.label ?? item.category}</span>
                            <h3>{item.title}</h3>
                            <p>{item.description}</p>
                          </div>
                          <span className={`connected-status status-${item.status.toLowerCase()}`}>{statusLabels[item.status]}</span>
                        </div>
                        <div className="requisition-facts">
                          <span><small>Requested by</small>{item.requestedBy.firstName} {item.requestedBy.surname}</span>
                          {item.requiresPayment && <>
                            <span><small>Requested</small>{amount(item.amount)}</span>
                            <span><small>Paid</small>{amount(item.amountPaid)}</span>
                            <span><small>Outstanding</small>{amount(remaining)}</span>
                            <span><small>Beneficiary</small>{item.beneficiaryName || '—'}</span>
                          </>}
                          <span><small>Created</small>{new Date(item.createdAt).toLocaleDateString()}</span>
                        </div>

                        {(isRequester && isEditableStatus(item.status)) && (
                          <div className="requisition-actions">
                            <button className="connected-secondary" onClick={() => startEdit(item)}>Revise</button>
                            <button className="connected-primary" disabled={busyId === item.id} onClick={() => void submitForApproval(item)}>
                              {busyId === item.id ? 'Submitting…' : 'Submit to Director'}
                            </button>
                          </div>
                        )}

                        {canCreate && item.status === 'APPROVED' && !item.requiresPayment && (
                          <div className="requisition-actions">
                            <a
                              className="connected-secondary"
                              href={`/portal/secretariat/announcements?requisitionId=${encodeURIComponent(item.id)}`}
                            >
                              Create announcement from approval
                            </a>
                          </div>
                        )}

                        {canReview(item) && (
                          <div className="requisition-review">
                            <label>Review note<textarea rows={2} placeholder="Required for return or rejection" value={notes[item.id] ?? ''} onChange={(event) => setNotes({ ...notes, [item.id]: event.target.value })} /></label>
                            <div className="requisition-actions">
                              <button className="connected-primary" disabled={busyId === item.id} onClick={() => void directorDecision(item, 'APPROVE')}>Approve</button>
                              <button className="connected-secondary" disabled={busyId === item.id} onClick={() => void directorDecision(item, 'RETURN')}>Return for revision</button>
                              <button className="connected-danger" disabled={busyId === item.id} onClick={() => void directorDecision(item, 'REJECT')}>Reject</button>
                            </div>
                          </div>
                        )}

                        {isFinance && item.status === 'PENDING_FINANCE' && (
                          <div className="requisition-review">
                            <label>Finance note<textarea rows={2} placeholder="Required when returning" value={notes[item.id] ?? ''} onChange={(event) => setNotes({ ...notes, [item.id]: event.target.value })} /></label>
                            <div className="requisition-actions">
                              <button className="connected-primary" disabled={busyId === item.id} onClick={() => void financeDecision(item, 'APPROVE_PAYMENT')}>Reimburse Funds</button>
                              <button className="connected-secondary" disabled={busyId === item.id} onClick={() => void financeDecision(item, 'RETURN')}>Cancel</button>
                            </div>
                          </div>
                        )}

                        {isFinance && ['FINANCE_REVIEWED', 'PARTIALLY_PAID'].includes(item.status) && remaining > 0 && (
                          <div className="requisition-review">
                            {payingId !== item.id ? (
                              <button className="connected-primary" onClick={() => setPayingId(item.id)}>Upload proof of payment</button>
                            ) : (
                              <form className="connected-form payment-form" onSubmit={(event) => void submitPayment(event, item)}>
                                <p className="connected-workflow-note">Upload proof of payment (receipt) after completing the reimbursement outside the system.</p>
                                <label>Amount (MWK)<input name="amount" type="number" min="0.01" max={remaining} step="0.01" defaultValue={remaining.toFixed(2)} required /></label>
                                <label>Payment method<select name="method" defaultValue="BANK_TRANSFER"><option value="BANK_TRANSFER">Bank transfer</option><option value="CASH">Cash</option><option value="AIRTEL_MONEY">Airtel Money</option><option value="TNM_MPAMBA">TNM Mpamba</option><option value="OTHER">Other</option></select></label>
                                <label>Transfer reference<input name="reference" maxLength={100} /></label>
                                <label>Date paid<input name="paidAt" type="date" defaultValue={new Date().toISOString().slice(0, 10)} /></label>
                                <label className="connected-form-wide">Proof of payment (Receipt)<input name="receipt" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx" required /></label>
                                <label className="connected-form-wide">Notes<input name="notes" maxLength={500} /></label>
                                <div className="connected-form-actions connected-form-wide">
                                  <button type="button" className="connected-quiet" onClick={() => setPayingId('')}>Cancel</button>
                                  <button className="connected-primary" disabled={busyId === item.id}>{busyId === item.id ? 'Uploading…' : 'Upload proof of payment'}</button>
                                </div>
                              </form>
                            )}
                          </div>
                        )}

                        <details className="requisition-details">
                          <summary>Documents and approval history</summary>
                          {item.documents.length > 0 && <div><strong>Supporting documents</strong><ul>{item.documents.map((doc) => <li key={doc.id}>{doc.originalName}</li>)}</ul></div>}
                          {item.payments.length > 0 && <div><strong>Recorded payments</strong><ul>{item.payments.map((payment) => <li key={payment.id}>{amount(payment.amount)} · {payment.method.replaceAll('_', ' ')} · {payment.reference || 'No reference'} · {payment.receiptOriginalName || 'No receipt'} {payment.receiptOriginalName && <button className="connected-quiet" disabled={busyId === `${item.id}-${payment.id}`} onClick={() => void downloadPaymentReceipt(payment, item)}>{busyId === `${item.id}-${payment.id}` ? 'Preparing…' : 'Download receipt'}</button>}</li>)}</ul></div>}
                          {item.approvalLogs.length > 0 ? <ol>{item.approvalLogs.map((log) => <li key={log.id}><strong>{log.action.replaceAll('_', ' ')}</strong> · {log.actor.firstName} {log.actor.surname} · {new Date(log.createdAt).toLocaleString()}{log.note && <p>{log.note}</p>}</li>)}</ol> : <p>No review actions recorded yet.</p>}
                        </details>
                      </article>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
          </>
        )}
        {total > 50 && (
          <div className="connected-pagination">
            <span>Page {page} of {Math.ceil(total / 50)}</span>
            <button className="connected-secondary" disabled={page <= 1 || loading} onClick={() => { setLoading(true); setPage((current) => current - 1); }}>Previous</button>
            <button className="connected-secondary" disabled={page >= Math.ceil(total / 50) || loading} onClick={() => { setLoading(true); setPage((current) => current + 1); }}>Next</button>
          </div>
        )}
      </section>

      <section className="connected-panel" aria-label="Reimbursement receipts by category">
        <div className="connected-panel-heading">
          <div>
            <p className="eyebrow">REIMBURSEMENT ARCHIVE</p>
            <h2>Reimbursement receipts by category</h2>
            <span>
              {filteredReimbursementPayments.length} receipt{filteredReimbursementPayments.length === 1 ? '' : 's'}
              {' · '}
              Total {amount(filteredReimbursementsTotal)}
            </span>
          </div>
          <div className="connected-filters">
            <select
              aria-label="Filter reimbursement receipts by category"
              value={receiptCategoryFilter}
              onChange={(event) => setReceiptCategoryFilter(event.target.value as RequisitionCategory | '')}
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option value={category.value} key={category.value}>{category.label}</option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="connected-empty">Loading reimbursement receipts…</div>
        ) : reimbursementReceiptGroups.length === 0 ? (
          <div className="connected-empty">No reimbursement receipts uploaded for this category yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {reimbursementReceiptGroups.map((group) => (
              <div key={group.value} style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    paddingBottom: '0.35rem',
                    borderBottom: '1px solid #e4edf7',
                  }}
                >
                  <strong style={{ color: '#25486f', fontSize: '0.9rem' }}>
                    {group.label} ({group.rows.length})
                  </strong>
                  <span style={{ color: '#294762', fontSize: '0.82rem', fontWeight: 600 }}>
                    Subtotal: {amount(group.subtotal)}
                  </span>
                </div>
                <div className="request-register-table-wrap">
                  <table className="request-register-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Reference</th>
                        <th>Requisition</th>
                        <th>Beneficiary</th>
                        <th>Method</th>
                        <th>Transfer ref</th>
                        <th>Amount</th>
                        <th>Date paid</th>
                        <th>Proof of payment</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.rows.map((payment, index) => (
                        <tr key={payment.id}>
                          <td>{index + 1}</td>
                          <td>{payment.requisition.requestNumber}</td>
                          <td>{payment.requisition.title}</td>
                          <td>{payment.requisition.beneficiaryName || '—'}</td>
                          <td>{payment.method.replaceAll('_', ' ')}</td>
                          <td>{payment.reference || '—'}</td>
                          <td>{amount(payment.amount)}</td>
                          <td>{new Date(payment.paidAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                          <td>
                            {payment.receiptOriginalName ? (
                              <button
                                type="button"
                                className="connected-quiet"
                                disabled={busyId === `${payment.requisition.id}-${payment.id}`}
                                onClick={() => void downloadPaymentReceipt(payment, payment.requisition)}
                              >
                                {busyId === `${payment.requisition.id}-${payment.id}` ? 'Preparing…' : payment.receiptOriginalName}
                              </button>
                            ) : (
                              'No receipt'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
