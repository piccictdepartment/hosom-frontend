'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Info,
  Megaphone,
  MoreVertical,
  Plus,
  Search,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import {
  createAnnouncement,
  listAnnouncements,
  searchCommunicationRecipients,
  type AnnouncementCategory,
  type AnnouncementRecord,
  type CommunicationAudience,
  type RecipientRecord,
} from '@/lib/communications-api';

type StatusTab = 'ALL' | 'PUBLISHED' | 'ARCHIVED';

const financeCategories: { value: AnnouncementCategory; label: string }[] = [
  { value: 'FINANCE', label: 'Finance' },
  { value: 'GENERAL', label: 'General' },
];

const categoryLabels: Record<AnnouncementCategory, string> = {
  ACADEMIC_RESULTS: 'Academic Results',
  ACADEMIC_CALENDAR: 'Academic Calendar',
  POLICY_CHANGE: 'Policy Change',
  GENERAL: 'General',
  STAFF: 'Staff',
  GRADUATION: 'Graduation',
  FINANCE: 'Finance',
  OTHER: 'Other',
};

const audienceLabels: Record<CommunicationAudience, string> = {
  ALL_USERS: 'All Users',
  STUDENTS: 'Students',
  STAFF: 'Staff',
  SPECIFIC_USERS: 'Selected Users',
};

function formatDateTime(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  const datePart = parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
  const timePart = parsed.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${datePart}, ${timePart}`;
}

function categoryIconMeta(category: AnnouncementCategory) {
  switch (category) {
    case 'FINANCE':
      return { className: 'is-purple', Icon: Megaphone };
    case 'POLICY_CHANGE':
    case 'OTHER':
      return { className: 'is-amber', Icon: Wrench };
    case 'GRADUATION':
    case 'ACADEMIC_CALENDAR':
      return { className: 'is-green', Icon: CalendarDays };
    default:
      return { className: 'is-blue', Icon: Info };
  }
}

export function FinanceAnnouncementsWorkspace() {
  const { token, demoMode } = useAuth();
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [tab, setTab] = useState<StatusTab>('ALL');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'' | AnnouncementCategory>('');
  const [page, setPage] = useState(1);
  const pageSize = 4;

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [viewingItem, setViewingItem] = useState<AnnouncementRecord | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // Create form state
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<AnnouncementCategory>('FINANCE');
  const [audience, setAudience] = useState<CommunicationAudience>('ALL_USERS');
  const [recipientSearch, setRecipientSearch] = useState('');
  const [recipientResults, setRecipientResults] = useState<RecipientRecord[]>([]);
  const [selectedRecipients, setSelectedRecipients] = useState<RecipientRecord[]>([]);
  const [expiresAt, setExpiresAt] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAnnouncements = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const result = await listAnnouncements({ limit: 100 });
      setAnnouncements(result.items);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load announcements.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token || demoMode) {
      setLoading(false);
      return;
    }
    const timer = window.setTimeout(() => void loadAnnouncements(), 0);
    return () => window.clearTimeout(timer);
  }, [demoMode, loadAnnouncements, token]);

  useEffect(() => {
    if (!openMenuId) return;
    const close = () => setOpenMenuId(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [openMenuId]);

  useEffect(() => {
    if (!createOpen || audience !== 'SPECIFIC_USERS') return;
    let active = true;
    const timer = window.setTimeout(() => {
      searchCommunicationRecipients(recipientSearch.trim())
        .then((items) => {
          if (active) setRecipientResults(items);
        })
        .catch(() => {});
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [audience, createOpen, recipientSearch]);

  const metrics = useMemo(() => {
    const now = new Date();
    let published = 0;
    let archived = 0;
    let thisMonth = 0;

    for (const item of announcements) {
      if (item.status === 'PUBLISHED') {
        published += 1;
        const publishedDate = new Date(item.publishedAt);
        if (
          !Number.isNaN(publishedDate.getTime()) &&
          publishedDate.getMonth() === now.getMonth() &&
          publishedDate.getFullYear() === now.getFullYear()
        ) {
          thisMonth += 1;
        }
      } else {
        archived += 1;
      }
    }

    return {
      total: announcements.length,
      published,
      archived,
      thisMonth,
    };
  }, [announcements]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return announcements.filter((item) => {
      if (tab !== 'ALL' && item.status !== tab) return false;
      if (categoryFilter && item.category !== categoryFilter) return false;
      if (term) {
        const matchTitle = item.title.toLowerCase().includes(term);
        const matchBody = item.body.toLowerCase().includes(term);
        if (!matchTitle && !matchBody) return false;
      }
      return true;
    });
  }, [announcements, categoryFilter, search, tab]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (audience === 'SPECIFIC_USERS' && selectedRecipients.length === 0) {
      setError('Select at least one recipient for targeted announcements.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await createAnnouncement({
        title: title.trim(),
        body: body.trim(),
        category,
        audience,
        recipientIds: selectedRecipients.map((item) => item.id),
        expiresAt: expiresAt ? new Date(`${expiresAt}T23:59:59`).toISOString() : undefined,
      });
      setTitle('');
      setBody('');
      setCategory('FINANCE');
      setAudience('ALL_USERS');
      setSelectedRecipients([]);
      setExpiresAt('');
      setCreateOpen(false);
      setNotice('Announcement published successfully.');
      await loadAnnouncements();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to publish announcement.');
    } finally {
      setSaving(false);
    }
  }

  const startIndex = filtered.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endIndex = Math.min(currentPage * pageSize, filtered.length);

  return (
    <div className="workflow-page fee-accounts-dashboard">
      <header className="fee-accounts-header">
        <div className="fee-accounts-title">
          <span className="balances-title-icon">
            <Megaphone aria-hidden="true" />
          </span>
          <div>
            <h1>Announcements</h1>
            <p>Publish categorized institutional updates to staff, students or selected users.</p>
          </div>
        </div>

        <div className="fee-accounts-header-actions">
          <button
            type="button"
            className="fee-header-button fee-header-primary receipts-issue-btn"
            disabled={demoMode || !token}
            onClick={() => {
              setError('');
              setNotice('');
              setCreateOpen(true);
            }}
          >
            <Plus size={15} aria-hidden="true" />
            New Announcement
          </button>
        </div>
      </header>

      {(demoMode || !token) && (
        <p className="flow-hint" role="status">
          Sign in to view and publish live institutional announcements.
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

      <section className="fee-account-metrics" aria-label="Announcements summary">
        <article className="fee-account-metric fee-metric-blue">
          <span>
            <Megaphone aria-hidden="true" />
          </span>
          <div>
            <small>Total Announcements</small>
            <strong>{loading ? '…' : metrics.total}</strong>
            <em>All time</em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-green">
          <span>
            <CheckCircle2 aria-hidden="true" />
          </span>
          <div>
            <small>Published</small>
            <strong>{loading ? '…' : metrics.published}</strong>
            <em>Active</em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-orange">
          <span>
            <Clock aria-hidden="true" />
          </span>
          <div>
            <small>Archived</small>
            <strong>{loading ? '…' : metrics.archived}</strong>
            <em>Inactive</em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-purple">
          <span>
            <CalendarDays aria-hidden="true" />
          </span>
          <div>
            <small>This Month</small>
            <strong>{loading ? '…' : metrics.thisMonth}</strong>
            <em>Published</em>
          </div>
        </article>
      </section>

      <section className="fee-account-panel" aria-label="Announcements list">
        <div className="announcements-toolbar">
          <div className="announcements-tabs" role="tablist" aria-label="Filter by status">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'ALL'}
              className={`announcements-tab ${tab === 'ALL' ? 'active' : ''}`}
              onClick={() => {
                setTab('ALL');
                setPage(1);
              }}
            >
              All Announcements ({metrics.total})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'PUBLISHED'}
              className={`announcements-tab ${tab === 'PUBLISHED' ? 'active' : ''}`}
              onClick={() => {
                setTab('PUBLISHED');
                setPage(1);
              }}
            >
              Published ({metrics.published})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'ARCHIVED'}
              className={`announcements-tab ${tab === 'ARCHIVED' ? 'active' : ''}`}
              onClick={() => {
                setTab('ARCHIVED');
                setPage(1);
              }}
            >
              Archived ({metrics.archived})
            </button>
          </div>

          <div className="announcements-search-controls">
            <label className="fee-search-box" style={{ minWidth: 210, height: 36 }}>
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                aria-label="Search announcements"
                placeholder="Search announcements..."
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
            </label>

            <select
              aria-label="Filter by category"
              className="announcements-filter-select"
              value={categoryFilter}
              onChange={(event) => {
                setCategoryFilter(event.target.value as '' | AnnouncementCategory);
                setPage(1);
              }}
            >
              <option value="">All Categories</option>
              {Object.entries(categoryLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <p className="fee-table-empty">Loading announcements…</p>
        ) : paginated.length === 0 ? (
          <p className="fee-table-empty">
            {announcements.length === 0
              ? 'No announcements have been published yet.'
              : 'No announcements match the current filter.'}
          </p>
        ) : (
          <div className="announcements-list">
            {paginated.map((item) => {
              const { className, Icon } = categoryIconMeta(item.category);
              return (
                <article className="announcements-list-item" key={item.id}>
                  <span className={`announcements-item-icon ${className}`} aria-hidden="true">
                    <Icon size={18} />
                  </span>

                  <div className="announcements-item-body">
                    <h3>{item.title}</h3>
                    <p>{item.body}</p>
                    <div className="announcements-item-meta">
                      <span>
                        <Users size={12} aria-hidden="true" />
                        {audienceLabels[item.audience] ?? item.audience}
                      </span>
                      <span>•</span>
                      <span>
                        <CalendarDays size={12} aria-hidden="true" />
                        {formatDateTime(item.publishedAt)}
                      </span>
                    </div>
                  </div>

                  <div className="announcements-item-right">
                    <span
                      className={`announcements-status-pill ${
                        item.status === 'PUBLISHED' ? 'is-published' : 'is-archived'
                      }`}
                    >
                      {item.status === 'PUBLISHED' ? 'Published' : 'Archived'}
                    </span>

                    <div className="payments-action-cell">
                      <button
                        type="button"
                        className="payments-kebab-btn"
                        aria-label={`Actions for ${item.title}`}
                        aria-expanded={openMenuId === item.id}
                        onClick={(event) => {
                          event.stopPropagation();
                          setOpenMenuId((current) => (current === item.id ? null : item.id));
                        }}
                      >
                        <MoreVertical size={14} aria-hidden="true" />
                      </button>

                      {openMenuId === item.id && (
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
                              setViewingItem(item);
                            }}
                          >
                            <Eye size={13} aria-hidden="true" />
                            View Details
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <div className="payments-pagination-footer">
          <span>
            Showing {startIndex}–{endIndex} of {filtered.length} announcements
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
              disabled={currentPage >= totalPages}
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
            >
              Next
              <ChevronRight size={13} aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {viewingItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Announcement details"
          onClick={(event) => {
            if (event.target === event.currentTarget) setViewingItem(null);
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
              gap: '0.9rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
              <div>
                <p className="eyebrow" style={{ marginBottom: 4 }}>
                  {categoryLabels[viewingItem.category] ?? viewingItem.category} · {audienceLabels[viewingItem.audience]}
                </p>
                <h2 style={{ margin: 0, fontSize: '1.15rem', color: '#0c2348' }}>
                  {viewingItem.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close announcement details"
                onClick={() => setViewingItem(null)}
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

            <p style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.6, color: '#24405c', whiteSpace: 'pre-wrap' }}>
              {viewingItem.body}
            </p>

            <div style={{ fontSize: '0.8rem', color: '#637a96', borderTop: '1px solid #edf2f8', paddingTop: '0.75rem' }}>
              Published by {viewingItem.createdBy.firstName} {viewingItem.createdBy.surname} on {formatDateTime(viewingItem.publishedAt)}
            </div>
          </div>
        </div>
      )}

      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="New Announcement"
          className="finance-modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget && !saving) setCreateOpen(false);
          }}
        >
          <form className="finance-modal-card" onSubmit={handleCreate}>
            <div className="finance-modal-header">
              <div>
                <p className="eyebrow">FINANCE COMMUNICATIONS</p>
                <h2>New Announcement</h2>
                <p className="finance-modal-subtitle">
                  Publish a financial notice to students, staff, or selected recipients.
                </p>
              </div>
              <button
                type="button"
                className="finance-modal-close"
                aria-label="Close new announcement modal"
                disabled={saving}
                onClick={() => setCreateOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="finance-modal-body">
              <label className="flow-field">
                <span>Title</span>
                <input
                  required
                  minLength={3}
                  maxLength={180}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="e.g. Fee Payment Deadline"
                />
              </label>

              <div className="finance-modal-grid-2">
                <label className="flow-field">
                  <span>Category</span>
                  <select
                    value={category}
                    onChange={(event) => setCategory(event.target.value as AnnouncementCategory)}
                  >
                    {financeCategories.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flow-field">
                  <span>Audience</span>
                  <select
                    value={audience}
                    onChange={(event) => setAudience(event.target.value as CommunicationAudience)}
                  >
                    {Object.entries(audienceLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {audience === 'SPECIFIC_USERS' && (
                <div style={{ display: 'grid', gap: '0.5rem' }}>
                  <label className="flow-field">
                    <span>Search Recipients</span>
                    <input
                      type="search"
                      value={recipientSearch}
                      onChange={(event) => setRecipientSearch(event.target.value)}
                      placeholder="Type name or email…"
                    />
                  </label>
                  {recipientResults.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                      {recipientResults.slice(0, 8).map((person) => {
                        const active = selectedRecipients.some((r) => r.id === person.id);
                        return (
                          <button
                            key={person.id}
                            type="button"
                            className={`fee-header-button ${active ? 'fee-header-primary' : 'fee-header-secondary'}`}
                            onClick={() =>
                              setSelectedRecipients((current) =>
                                active
                                  ? current.filter((r) => r.id !== person.id)
                                  : [...current, person],
                              )
                            }
                          >
                            {person.firstName} {person.surname}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <label className="flow-field">
                <span>Message</span>
                <textarea
                  required
                  minLength={5}
                  rows={4}
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  placeholder="Write the announcement details…"
                />
              </label>

              <label className="flow-field">
                <span>Expires On (optional)</span>
                <input
                  type="date"
                  value={expiresAt}
                  onChange={(event) => setExpiresAt(event.target.value)}
                />
              </label>
            </div>

            <div className="finance-modal-footer">
              <button
                type="button"
                className="fee-header-button fee-header-secondary"
                disabled={saving}
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="fee-header-button fee-header-primary"
                disabled={saving}
              >
                <Megaphone size={14} aria-hidden="true" />
                {saving ? 'Publishing…' : 'Publish Announcement'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
