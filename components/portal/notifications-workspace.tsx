'use client';

import { useCallback, useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationRecord,
} from '@/lib/communications-api';
import { roles, type RoleSlug } from '@/lib/demo-data';

function notificationDate(value: string) {
  return new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function NotificationsWorkspace({ role }: { role: RoleSlug }) {
  const { token, demoMode } = useAuth();
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const result = await listNotifications({ limit: 100 });
      setItems(result.items);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token || demoMode) return;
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

  async function markRead(item: NotificationRecord) {
    if (item.readAt) return;
    setSaving(true);
    try {
      await markNotificationRead(item.id);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update notification.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="connected-workspace">
      <header className="connected-heading">
        <div>
          <p className="eyebrow">{roles[role].label.toUpperCase()} · WORKSPACE</p>
          <h1>Notifications</h1>
          <p>Workflow updates, announcements and event notices for your account.</p>
        </div>
        {items.some((item) => !item.readAt) && (
          <button className="connected-secondary" type="button" disabled={saving} onClick={() => void markAllRead()}>
            Mark all as read
          </button>
        )}
      </header>
      {error && <div className="connected-error" role="alert">{error}</div>}
      {!token || demoMode ? (
        <div className="connected-panel">Sign in to view live notifications.</div>
      ) : loading ? (
        <div className="connected-panel connected-empty">Loading notifications…</div>
      ) : items.length ? (
        <div className="connected-panel notification-list">
          {items.map((item) => (
            <article className={`notification-item${item.readAt ? '' : ' is-unread'}`} key={item.id}>
              <span className="notification-mark" aria-hidden="true" />
              <div>
                <h2>{item.title}</h2>
                <p>{item.message}</p>
                <small>{notificationDate(item.createdAt)} · {item.type.toLowerCase()}</small>
              </div>
              {!item.readAt && (
                <button className="connected-quiet" type="button" disabled={saving} onClick={() => void markRead(item)}>
                  Mark read
                </button>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="connected-panel connected-empty">You are all caught up. New updates will appear here.</div>
      )}
    </section>
  );
}

export function NotificationBell() {
  const { token, demoMode } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [unread, setUnread] = useState(0);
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

  async function markRead(item: NotificationRecord) {
    try {
      await markNotificationRead(item.id);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update notification.');
    }
  }

  return (
    <div className="notification-bell-wrap">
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
        <div className="notification-popover">
          <div className="notification-popover-heading">
            <strong>Notifications</strong>
            <span>{unread} unread</span>
          </div>
          {error && <p className="notification-popover-error">{error}</p>}
          {items.length ? items.map((item) => (
            <div className={`notification-popover-item${item.readAt ? '' : ' is-unread'}`} key={item.id}>
              <strong>{item.title}</strong>
              <p>{item.message}</p>
              <small>{notificationDate(item.createdAt)}</small>
              {!item.readAt && <button type="button" onClick={() => void markRead(item)}>Mark read</button>}
            </div>
          )) : <p className="notification-popover-empty">No notifications yet.</p>}
        </div>
      )}
    </div>
  );
}
