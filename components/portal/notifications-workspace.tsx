'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  Info,
  Megaphone,
  Settings,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import {
  clearAllNotifications,
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationRecord,
} from '@/lib/communications-api';
import { type RoleSlug } from '@/lib/demo-data';

type NotificationTab = 'ALL' | 'ANNOUNCEMENT' | 'WORKFLOW' | 'EVENT';

function notificationDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  const datePart = parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timePart = parsed.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${datePart}, ${timePart}`;
}

function notificationMeta(type: NotificationRecord['type']) {
  switch (type) {
    case 'ANNOUNCEMENT':
      return {
        label: 'Announcement',
        iconClass: 'is-announcement',
        pillClass: 'is-announcement',
        Icon: Megaphone,
      };
    case 'EVENT':
      return {
        label: 'Event',
        iconClass: 'is-event',
        pillClass: 'is-event',
        Icon: CalendarDays,
      };
    default:
      return {
        label: 'System Alert',
        iconClass: 'is-alert',
        pillClass: 'is-alert',
        Icon: Info,
      };
  }
}

export function NotificationsWorkspace({ role: _role }: { role: RoleSlug }) {
  const router = useRouter();
  const { token, demoMode } = useAuth();
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [tab, setTab] = useState<NotificationTab>('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 5;
  const [viewingItem, setViewingItem] = useState<NotificationRecord | null>(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const result = await listNotifications({ limit: 100 });
      setItems(result.items);
      setUnreadCount(result.unreadCount);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token || demoMode) {
      setLoading(false);
      return;
    }
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [demoMode, load, token]);

  async function markAllRead() {
    setSaving(true);
    try {
      await markAllNotificationsRead();
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update notifications.');
    } finally {
      setSaving(false);
    }
  }

  async function openDetails(item: NotificationRecord) {
    setViewingItem(item);
    if (!item.readAt) {
      try {
        await markNotificationRead(item.id);
        await load();
      } catch {
        // Keep details modal open even if background read sync fails
      }
    }
  }

  const filteredItems = useMemo(() => {
    if (tab === 'ALL') return items;
    return items.filter((item) => item.type === tab);
  }, [items, tab]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginated = filteredItems.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const startIndex = filteredItems.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endIndex = Math.min(currentPage * pageSize, filteredItems.length);

  return (
    <div className="workflow-page fee-accounts-dashboard">
      <header className="fee-accounts-header reports-header-divider">
        <div className="fee-accounts-title">
          <span className="reports-title-icon">
            <Bell aria-hidden="true" />
          </span>
          <div>
            <h1>Notifications</h1>
            <p>Stay informed with the latest updates, announcements and system alerts.</p>
          </div>
        </div>
      </header>

      {(demoMode || !token) && (
        <p className="flow-hint" role="status">
          Sign in to view live notifications for your account.
        </p>
      )}

      {error && (
        <p className="flow-hint" role="alert">
          {error}
        </p>
      )}

      <div className="notifications-toolbar">
        <div className="notifications-tabs" role="tablist" aria-label="Filter notifications">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'ALL'}
            className={`notifications-tab ${tab === 'ALL' ? 'active' : ''}`}
            onClick={() => {
              setTab('ALL');
              setPage(1);
            }}
          >
            <Bell size={14} aria-hidden="true" />
            All Notifications ({unreadCount})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'ANNOUNCEMENT'}
            className={`notifications-tab ${tab === 'ANNOUNCEMENT' ? 'active' : ''}`}
            onClick={() => {
              setTab('ANNOUNCEMENT');
              setPage(1);
            }}
          >
            <Megaphone size={14} aria-hidden="true" />
            Announcements
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'WORKFLOW'}
            className={`notifications-tab ${tab === 'WORKFLOW' ? 'active' : ''}`}
            onClick={() => {
              setTab('WORKFLOW');
              setPage(1);
            }}
          >
            <Settings size={14} aria-hidden="true" />
            System Alerts
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'EVENT'}
            className={`notifications-tab ${tab === 'EVENT' ? 'active' : ''}`}
            onClick={() => {
              setTab('EVENT');
              setPage(1);
            }}
          >
            <CalendarDays size={14} aria-hidden="true" />
            Events
          </button>
        </div>

        <button
          type="button"
          className="fee-header-button fee-header-secondary"
          disabled={demoMode || !token || saving || unreadCount === 0}
          onClick={() => void markAllRead()}
        >
          <Check size={14} aria-hidden="true" />
          Mark all as read
        </button>
      </div>

      {loading ? (
        <section className="fee-account-panel">
          <p className="fee-table-empty">Loading notifications…</p>
        </section>
      ) : paginated.length === 0 ? (
        <section className="fee-account-panel">
          <p className="fee-table-empty">
            {items.length === 0
              ? 'You are all caught up. New updates will appear here.'
              : 'No notifications in this category.'}
          </p>
        </section>
      ) : (
        <>
          <div className="notifications-cards-list">
            {paginated.map((item) => {
              const meta = notificationMeta(item.type);
              const Icon = meta.Icon;
              return (
                <article
                  key={item.id}
                  className={`notifications-card${item.readAt ? '' : ' is-unread'}`}
                >
                  {!item.readAt && <span className="notifications-unread-dot" aria-hidden="true" />}

                  <span className={`notifications-card-icon ${meta.iconClass}`} aria-hidden="true">
                    <Icon size={18} />
                  </span>

                  <div className="notifications-card-body">
                    <h3>{item.title}</h3>
                    <p>{item.message}</p>
                    <div className="notifications-card-meta">
                      <span>
                        <CalendarDays size={12} aria-hidden="true" />
                        {notificationDate(item.createdAt)}
                      </span>
                      <span>|</span>
                      <span className={`notifications-type-pill ${meta.pillClass}`}>
                        {meta.label}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="fee-header-button fee-header-primary"
                    onClick={() => void openDetails(item)}
                  >
                    View Details
                    <ArrowRight size={13} aria-hidden="true" />
                  </button>
                </article>
              );
            })}
          </div>

          <div className="payments-pagination-footer" style={{ marginTop: 14, borderTop: 0 }}>
            <span>
              Showing {startIndex} – {endIndex} of {filteredItems.length} notifications
            </span>

            <div className="payments-pagination-controls">
              <button
                type="button"
                className="payments-page-btn"
                disabled={currentPage <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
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
              </button>
            </div>
          </div>
        </>
      )}

      {viewingItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Notification details"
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
              maxWidth: '32rem',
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
                  {notificationMeta(viewingItem.type).label.toUpperCase()}
                </p>
                <h2 style={{ margin: 0, fontSize: '1.15rem', color: '#0c2348' }}>
                  {viewingItem.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close notification details"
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

            <p style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.6, color: '#24405c' }}>
              {viewingItem.message}
            </p>

            <div style={{ fontSize: '0.8rem', color: '#637a96', borderTop: '1px solid #edf2f8', paddingTop: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <span>{notificationDate(viewingItem.createdAt)}</span>
              {viewingItem.href && (
                <button
                  type="button"
                  className="fee-header-button fee-header-primary"
                  onClick={() => {
                    const href = viewingItem.href;
                    setViewingItem(null);
                    if (href) router.push(href);
                  }}
                >
                  Open Related Page
                  <ArrowRight size={13} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function NotificationBell() {
  const { token, demoMode } = useAuth();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [unread, setUnread] = useState(0);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!token || demoMode) return;
    try {
      const result = await listNotifications({ limit: 8 });
      setItems(result.items);
      setUnread(result.unreadCount);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load notifications.');
    }
  }, [demoMode, token]);

  useEffect(() => {
    if (!token || demoMode) return;
    const initialTimer = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => void load(), 60000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, [demoMode, load, token]);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  async function markRead(item: NotificationRecord) {
    try {
      await markNotificationRead(item.id);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update notification.');
    }
  }

  async function clearOne(item: NotificationRecord) {
    setClearing(true);
    try {
      await deleteNotification(item.id);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to clear notification.');
    } finally {
      setClearing(false);
    }
  }

  async function clearAll() {
    setClearing(true);
    try {
      await clearAllNotifications();
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to clear notifications.');
    } finally {
      setClearing(false);
    }
  }

  return (
    <div className="notification-bell-wrap" ref={wrapRef}>
      <button
        type="button"
        className="notification-bell"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        onClick={() => {
          setOpen((value) => !value);
          if (!open) void load();
        }}
      >
        <Bell size={17} aria-hidden="true" />
        {unread > 0 && <span className="notification-count">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div className="notification-popover" role="dialog" aria-label="Notifications">
          <div className="notification-popover-heading">
            <div className="notification-popover-title">
              <strong>Notifications</strong>
              <span>{unread} unread</span>
            </div>
            <div className="notification-popover-actions">
              {items.length > 0 && (
                <button
                  type="button"
                  className="notification-popover-clear"
                  onClick={() => void clearAll()}
                  disabled={clearing}
                >
                  {clearing ? 'Clearing…' : 'Clear all'}
                </button>
              )}
              <button
                type="button"
                className="notification-popover-close"
                aria-label="Close notifications"
                onClick={() => setOpen(false)}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          </div>
          {error && <p className="notification-popover-error">{error}</p>}
          {items.length ? items.map((item) => (
            <div className={`notification-popover-item${item.readAt ? '' : ' is-unread'}`} key={item.id}>
              <div className="notification-popover-item-top">
                <strong>{item.title}</strong>
                <button
                  type="button"
                  className="notification-popover-item-clear"
                  aria-label={`Clear ${item.title}`}
                  onClick={() => void clearOne(item)}
                  disabled={clearing}
                >
                  Clear
                </button>
              </div>
              <p>{item.message}</p>
              <div className="notification-popover-item-footer">
                <small>{notificationDate(item.createdAt)}</small>
                {!item.readAt && (
                  <button type="button" onClick={() => void markRead(item)} disabled={clearing}>
                    Mark read
                  </button>
                )}
              </div>
            </div>
          )) : <p className="notification-popover-empty">No notifications yet.</p>}
        </div>
      )}
    </div>
  );
}
