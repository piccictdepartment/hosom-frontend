'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Archive,
  ArchiveRestore,
  Calculator,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  Download,
  FileSpreadsheet,
  Folder,
  Handshake,
  Landmark,
  MoreHorizontal,
  Receipt,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import {
  createFinanceDocument,
  downloadFinanceDocument,
  listFinanceDocuments,
  setFinanceDocumentStatus,
  type FinanceDocumentCategory,
  type FinanceDocumentRecord,
  type FinanceDocumentStatus,
} from '@/lib/finance-api';

type DateRangeFilter = 'ALL' | '7D' | '30D' | '90D' | 'MONTH';

interface CategoryOption {
  value: '' | FinanceDocumentCategory;
  label: string;
  icon: typeof Folder;
}

const categoryOptions: CategoryOption[] = [
  { value: '', label: 'All document categories', icon: Folder },
  { value: 'BANK_STATEMENT', label: 'Bank statements', icon: Landmark },
  { value: 'BUDGET', label: 'Budgets', icon: Calculator },
  { value: 'FEE_SCHEDULE', label: 'Fee schedules', icon: FileSpreadsheet },
  { value: 'INVOICE', label: 'Invoices', icon: Receipt },
  { value: 'PAYMENT_SUPPORT', label: 'Payment support', icon: Handshake },
  { value: 'AUDIT', label: 'Audit records', icon: ShieldCheck },
  { value: 'OTHER', label: 'Other', icon: MoreHorizontal },
];

function categoryLabel(category: FinanceDocumentCategory) {
  return categoryOptions.find((item) => item.value === category)?.label ?? category;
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

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DocumentsWorkspace() {
  const { token, demoMode } = useAuth();
  const [documents, setDocuments] = useState<FinanceDocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Staged filters
  const [draftCategory, setDraftCategory] = useState<'' | FinanceDocumentCategory>('');
  const [draftDateRange, setDraftDateRange] = useState<DateRangeFilter>('ALL');
  const [draftSearch, setDraftSearch] = useState('');
  const [catMenuOpen, setCatMenuOpen] = useState(false);

  // Applied filters
  const [appliedCategory, setAppliedCategory] = useState<'' | FinanceDocumentCategory>('');
  const [appliedDateRange, setAppliedDateRange] = useState<DateRangeFilter>('ALL');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [archiveStatus, setArchiveStatus] = useState<FinanceDocumentStatus>('ACTIVE');

  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Upload modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [uploadCategory, setUploadCategory] = useState<FinanceDocumentCategory>('BANK_STATEMENT');
  const [file, setFile] = useState<File | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);

  const loadDocuments = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const result = await listFinanceDocuments({
        category: appliedCategory || undefined,
        status: archiveStatus,
        search: appliedSearch.trim() || undefined,
        limit: 100,
      });
      setDocuments(result.items);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load Finance documents.');
    } finally {
      setLoading(false);
    }
  }, [appliedCategory, appliedSearch, archiveStatus]);

  useEffect(() => {
    if (!token || demoMode) {
      setLoading(false);
      return;
    }
    const timer = window.setTimeout(() => void loadDocuments(), 0);
    return () => window.clearTimeout(timer);
  }, [demoMode, loadDocuments, token]);

  useEffect(() => {
    if (!catMenuOpen) return;
    const close = () => setCatMenuOpen(false);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [catMenuOpen]);

  const filteredDocuments = useMemo(() => {
    if (appliedDateRange === 'ALL') return documents;
    const now = Date.now();
    const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();

    return documents.filter((doc) => {
      const time = Date.parse(doc.createdAt);
      if (Number.isNaN(time)) return false;
      if (appliedDateRange === 'MONTH') return time >= startOfMonth;
      const days = appliedDateRange === '7D' ? 7 : appliedDateRange === '30D' ? 30 : 90;
      return now - time <= days * 86_400_000;
    });
  }, [appliedDateRange, documents]);

  const totalPages = Math.max(1, Math.ceil(filteredDocuments.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginatedDocuments = filteredDocuments.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  function applyFilters(event?: FormEvent) {
    event?.preventDefault();
    setAppliedCategory(draftCategory);
    setAppliedDateRange(draftDateRange);
    setAppliedSearch(draftSearch);
    setPage(1);
  }

  function resetFilters() {
    setDraftCategory('');
    setDraftDateRange('ALL');
    setDraftSearch('');
    setAppliedCategory('');
    setAppliedDateRange('ALL');
    setAppliedSearch('');
    setPage(1);
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setError('Choose a document file to upload.');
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
      setUploadOpen(false);
      setArchiveStatus('ACTIVE');
      setNotice('Document uploaded to the Finance archive.');
      await loadDocuments();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to upload document.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDownload(doc: FinanceDocumentRecord) {
    setError('');
    try {
      const blob = await downloadFinanceDocument(doc.id);
      const url = URL.createObjectURL(blob);
      const anchor = window.document.createElement('a');
      anchor.href = url;
      anchor.download = doc.originalName;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to download document.');
    }
  }

  async function handleToggleStatus(doc: FinanceDocumentRecord, nextStatus: FinanceDocumentStatus) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await setFinanceDocumentStatus(doc.id, nextStatus);
      setNotice(nextStatus === 'ARCHIVED' ? 'Document archived.' : 'Document restored to active archive.');
      await loadDocuments();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update document status.');
    } finally {
      setBusy(false);
    }
  }

  const selectedCategoryOption =
    categoryOptions.find((item) => item.value === draftCategory) ?? categoryOptions[0];
  const SelectedCatIcon = selectedCategoryOption.icon;

  return (
    <div className="workflow-page fee-accounts-dashboard">
      <header className="fee-accounts-header reports-header-divider">
        <div className="fee-accounts-title">
          <span className="documents-title-icon">
            <Folder aria-hidden="true" />
          </span>
          <div>
            <h1>Documents</h1>
            <p>Manage and access financial documents and records.</p>
          </div>
        </div>
      </header>

      {(demoMode || !token) && (
        <p className="flow-hint" role="status">
          Sign in to access and upload documents in the Finance archive.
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

      <section className="fee-account-panel payments-filter-panel" aria-label="Filter documents">
        <form className="documents-filter-grid" onSubmit={applyFilters}>
          <div className="payments-filter-field">
            <span>Category</span>
            <div className="documents-cat-dropdown">
              <button
                type="button"
                className="documents-cat-trigger"
                aria-haspopup="listbox"
                aria-expanded={catMenuOpen}
                onClick={(event) => {
                  event.stopPropagation();
                  setCatMenuOpen((current) => !current);
                }}
              >
                <span className="documents-cat-trigger-left">
                  <SelectedCatIcon aria-hidden="true" />
                  <span>{selectedCategoryOption.label}</span>
                </span>
                <ChevronDown size={14} aria-hidden="true" />
              </button>

              {catMenuOpen && (
                <div
                  className="documents-cat-menu"
                  role="listbox"
                  aria-label="Document categories"
                  onClick={(event) => event.stopPropagation()}
                >
                  {categoryOptions.map((option) => {
                    const Icon = option.icon;
                    const active = option.value === draftCategory;
                    return (
                      <button
                        key={option.value || 'ALL'}
                        type="button"
                        role="option"
                        aria-selected={active}
                        className={`documents-cat-option ${active ? 'active' : ''}`}
                        onClick={() => {
                          setDraftCategory(option.value);
                          setCatMenuOpen(false);
                        }}
                      >
                        <Icon aria-hidden="true" />
                        <span>{option.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <label className="payments-filter-field">
            <span>Date Range</span>
            <div className="payments-select-wrap">
              <CalendarDays aria-hidden="true" />
              <select
                aria-label="Date range"
                value={draftDateRange}
                onChange={(event) => setDraftDateRange(event.target.value as DateRangeFilter)}
              >
                <option value="ALL">All dates</option>
                <option value="7D">Last 7 days</option>
                <option value="30D">Last 30 days</option>
                <option value="90D">Last 90 days</option>
                <option value="MONTH">This month</option>
              </select>
            </div>
          </label>

          <label className="payments-filter-field">
            <span>Search Documents</span>
            <div className="balances-search-input-wrap">
              <Search aria-hidden="true" />
              <input
                type="search"
                aria-label="Search documents by title or reference"
                placeholder="Search by title or reference..."
                value={draftSearch}
                onChange={(event) => setDraftSearch(event.target.value)}
              />
            </div>
          </label>

          <div className="payments-filter-actions">
            <button type="submit" className="fee-header-button fee-header-primary">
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
        </form>
      </section>

      <section className="fee-account-panel" aria-label="Documents list">
        <div className="fee-account-panel-heading">
          <div className="documents-archive-toggle" role="group" aria-label="Archive status">
            <button
              type="button"
              className={archiveStatus === 'ACTIVE' ? 'active' : ''}
              onClick={() => {
                setArchiveStatus('ACTIVE');
                setPage(1);
              }}
            >
              Active Archive
            </button>
            <button
              type="button"
              className={archiveStatus === 'ARCHIVED' ? 'active' : ''}
              onClick={() => {
                setArchiveStatus('ARCHIVED');
                setPage(1);
              }}
            >
              Archived
            </button>
          </div>

          <button
            type="button"
            className="fee-header-button fee-header-primary"
            disabled={demoMode || !token}
            onClick={() => setUploadOpen(true)}
          >
            <CloudUpload size={15} aria-hidden="true" />
            Upload Document
          </button>
        </div>

        <div className="receipts-table-wrap">
          <table className="payments-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Category</th>
                <th>Uploaded On</th>
                <th>File Size</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="fee-table-empty">
                    Loading documents…
                  </td>
                </tr>
              ) : paginatedDocuments.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <div className="documents-empty-state">
                      <div className="documents-empty-icon" aria-hidden="true">
                        <Folder size={30} />
                        <span className="documents-empty-badge">i</span>
                      </div>
                      <h3>No documents found</h3>
                      <p>There are no documents available for the selected filters.</p>
                      <button
                        type="button"
                        className="fee-header-button fee-header-primary"
                        disabled={demoMode || !token}
                        onClick={() => setUploadOpen(true)}
                      >
                        <CloudUpload size={15} aria-hidden="true" />
                        Upload Document
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedDocuments.map((doc) => (
                  <tr key={doc.id}>
                    <td>
                      <strong style={{ display: 'block', color: '#142f4f' }}>{doc.title}</strong>
                      <small style={{ color: '#7c8ea3' }}>{doc.originalName}</small>
                    </td>
                    <td>
                      <span className="reports-category-pill is-collections">
                        {categoryLabel(doc.category)}
                      </span>
                    </td>
                    <td>{formatDate(doc.createdAt)}</td>
                    <td>{formatBytes(doc.sizeBytes)}</td>
                    <td>
                      <div className="reports-row-actions">
                        <button
                          type="button"
                          className="reports-action-btn is-view"
                          onClick={() => void handleDownload(doc)}
                        >
                          <Download size={13} aria-hidden="true" />
                          Download
                        </button>
                        <button
                          type="button"
                          className="reports-action-btn is-download"
                          disabled={busy}
                          onClick={() =>
                            void handleToggleStatus(doc, doc.status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE')
                          }
                        >
                          {doc.status === 'ACTIVE' ? (
                            <>
                              <Archive size={13} aria-hidden="true" />
                              Archive
                            </>
                          ) : (
                            <>
                              <ArchiveRestore size={13} aria-hidden="true" />
                              Restore
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="payments-pagination-footer">
          <span>
            Showing {paginatedDocuments.length} of {filteredDocuments.length} documents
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

      {uploadOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Upload financial document"
          className="finance-modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget && !busy) {
              setUploadOpen(false);
            }
          }}
        >
          <form className="finance-modal-card" onSubmit={handleUpload}>
            <div className="finance-modal-header">
              <div>
                <p className="eyebrow">FINANCE ARCHIVE</p>
                <h2>Upload Document</h2>
                <p className="finance-modal-subtitle">
                  Store bank statements, budgets, invoices, or audit files in the archive.
                </p>
              </div>
              <button
                type="button"
                className="finance-modal-close"
                aria-label="Close upload modal"
                disabled={busy}
                onClick={() => setUploadOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="finance-modal-body">
              <div className="finance-modal-grid-2">
                <label className="flow-field">
                  <span>Document Title</span>
                  <input
                    required
                    minLength={2}
                    maxLength={180}
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder="e.g. Q4 Bank Statement"
                  />
                </label>

                <label className="flow-field">
                  <span>Category</span>
                  <select
                    value={uploadCategory}
                    onChange={(event) => setUploadCategory(event.target.value as FinanceDocumentCategory)}
                  >
                    {categoryOptions
                      .filter((item): item is CategoryOption & { value: FinanceDocumentCategory } => item.value !== '')
                      .map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                  </select>
                </label>
              </div>

              <label className="flow-field">
                <span>Description (optional)</span>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Brief notes about this document"
                />
              </label>

              <label className="flow-field finance-modal-file-box">
                <span>Attachment File (PDF, Word, Excel, Image)</span>
                <input
                  key={fileInputKey}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.txt,.xls,.xlsx,.ppt,.pptx,.mp3,.mp4"
                  required
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                />
              </label>
            </div>

            <div className="finance-modal-footer">
              <button
                type="button"
                className="fee-header-button fee-header-secondary"
                disabled={busy}
                onClick={() => setUploadOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="fee-header-button fee-header-primary"
                disabled={busy}
              >
                <CloudUpload size={14} aria-hidden="true" />
                {busy ? 'Uploading…' : 'Save to Archive'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
