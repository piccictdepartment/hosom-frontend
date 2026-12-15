'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bell,
  BookOpen,
  CalendarDays,
  CheckCheck,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Layers,
  Megaphone,
  ShieldCheck,
  UserPlus,
  Video,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationRecord,
} from '@/lib/communications-api';
import { portalHref, roles, sectionsFor, slugify, type RoleSlug } from '@/lib/demo-data';
import './notification-center.css';

/** Any page can open the notification centre with `openNotifications()`. */
export const OPEN_NOTIFICATIONS_EVENT = 'hosom:open-notifications';
export function openNotifications() {
  window.dispatchEvent(new Event(OPEN_NOTIFICATIONS_EVENT));
}

const PAGE_SIZE = 15;
const POLL_MS = 30_000;

type Tone = 'blue' | 'green' | 'amber' | 'purple' | 'red' | 'slate';

function visualFor(item: NotificationRecord): { icon: LucideIcon; tone: Tone; label: string } {
  const kind = item.entityType ?? '';
  if (item.type === 'ANNOUNCEMENT') return { icon: Megaphone, tone: 'purple', label: 'Announcement' };
  if (item.type === 'EVENT' || kind.startsWith('event')) return { icon: CalendarDays, tone: 'amber', label: 'Event' };
  if (kind.startsWith('fee') || kind.startsWith('requisition')) return { icon: Wallet, tone: 'green', label: 'Finance' };
  if (kind.startsWith('assignment') || kind.startsWith('assessment')) return { icon: ClipboardCheck, tone: 'blue', label: 'Assessment' };
  if (kind === 'live-class') return { icon: Video, tone: 'red', label: 'Live class' };
  if (kind === 'material' || kind === 'course') return { icon: BookOpen, tone: 'blue', label: 'Learning' };
  if (kind.includes('enrollment') || kind === 'academic-year' || kind === 'programme') return { icon: GraduationCap, tone: 'purple', label: 'Academic' };
  if (kind.startsWith('application') || kind.startsWith('admission') || kind === 'intake' || kind === 'student') return { icon: UserPlus, tone: 'green', label: 'Admissions' };
  if (kind === 'record') return { icon: FileText, tone: 'slate', label: 'Records' };
  if (kind === 'user') return { icon: ShieldCheck, tone: 'slate', label: 'Account' };
  if (kind === 'academic-period') return { icon: Layers, tone: 'slate', label: 'Academic' };
  return { icon: Bell, tone: 'slate', label: 'Update' };
}

function relativeTime(value: string, now: number) {
  const diff = Math.max(0, now - new Date(value).getTime());
  const minutes = Math.round(diff / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d ago`;
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function dayGroup(value: string, now: number) {
  const date = new Date(value);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.floor((today.getTime() - new Date(date).setHours(0, 0, 0, 0)) / 86_400_000);
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return 'This week';
  return 'Earlier';
}

/**
 * Turns a notification link into a page this user can open. Links may name another role's page
 * ("/portal/finance/fee-accounts") or no role at all ("/portal/events").
 */
function resolveHref(href: string | null, role: RoleSlug) {
  if (!href || !href.startsWith('/portal/')) return null;
  const [, , first, second] = href.split(/[/?#]/);
  const roleSlugs = Object.keys(roles) as RoleSlug[];
  const target = roleSlugs.includes(first as RoleSlug) ? (first as RoleSlug) : null;
  if (target === role) return href;
  const slug = target ? second : first;
  const available = new Set([...sectionsFor(role).map(slugify), 'my-profile', 'overview']);
  if (slug && available.has(slug)) return `/portal/${role}/${slug}`;
  return portalHref(role, sectionsFor(role)[0]);
}

export function NotificationCenter({ role }: { role: RoleSlug }) {
  const router = useRouter();
  const { token, demoMode } = useAuth();
  const live = Boolean(token) && !demoMode;
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [unread, setUnread] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pulse, setPulse] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const wrapRef = useRef<HTMLDivElement>(null);
  const lastUnread = useRef<number | null>(null);

  const load = useCallback(
    async (nextPage = 1, nextFilter = filter) => {
      if (!live) return;
      setLoading(true);
      try {
        const result = await listNotifications({ page: nextPage, limit: PAGE_SIZE, unreadOnly: nextFilter === 'unread' });
        setItems((current) => (nextPage === 1 ? result.items : [...current, ...result.items.filter((item) => !current.some((row) => row.id === item.id))]));
        setPage(nextPage);
        setTotalPages(Math.max(1, result.pagination.totalPages));
        setUnread(result.unreadCount);
        lastUnread.current = result.unreadCount;
        setError('');
        setNow(Date.now());
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Unable to load notifications.');
      } finally {
        setLoading(false);
      }
    },
    [filter, live],
  );

  // Keep the last known count in step with what is shown, so marking items read never hides a new arrival.
  useEffect(() => {
    lastUnread.current = unread;
  }, [unread]);

  // Poll the unread count; refresh the list when something new arrives.
  const poll = useCallback(async () => {
    if (!live) return;
    try {
      const count = await getUnreadNotificationCount();
      if (lastUnread.current !== null && count > lastUnread.current) {
        setPulse(true);
        window.setTimeout(() => setPulse(false), 2400);
        if (open) void load(1);
      }
      lastUnread.current = count;
      setUnread(count);
    } catch {
      // A failed poll is retried on the next tick.
    }
  }, [live, load, open]);

  useEffect(() => {
    if (!live) return;
    const first = window.setTimeout(() => void poll(), 0);
    const timer = window.setInterval(() => void poll(), POLL_MS);
    const onFocus = () => {
      if (document.visibilityState === 'visible') void poll();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [live, poll]);

  // Open from elsewhere on the page.
  useEffect(() => {
    const show = () => {
      setOpen(true);
      void load(1);
    };
    window.addEventListener(OPEN_NOTIFICATIONS_EVENT, show);
    return () => window.removeEventListener(OPEN_NOTIFICATIONS_EVENT, show);
  }, [load]);

  // Close on outside click or Escape.
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next) void load(1);
  }

  function changeFilter(next: 'all' | 'unread') {
    setFilter(next);
    void load(1, next);
  }

  async function openItem(item: NotificationRecord) {
    if (!item.readAt) {
      setItems((current) => current.map((row) => (row.id === item.id ? { ...row, readAt: new Date().toISOString() } : row)));
      setUnread((count) => Math.max(0, count - 1));
      // Wait for the save so the next page's bell shows the right count.
      await markNotificationRead(item.id).catch(() => undefined);
    }
    const target = resolveHref(item.href, role);
    if (target) {
      setOpen(false);
      router.push(target);
    }
  }

  async function markOne(item: NotificationRecord) {
    setItems((current) =>
      filter === 'unread'
        ? current.filter((row) => row.id !== item.id)
        : current.map((row) => (row.id === item.id ? { ...row, readAt: new Date().toISOString() } : row)),
    );
    setUnread((count) => Math.max(0, count - 1));
    try {
      await markNotificationRead(item.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update notification.');
    }
  }

  async function markAll() {
    try {
      await markAllNotificationsRead();
      await load(1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update notifications.');
    }
  }

  const groups: { label: string; rows: NotificationRecord[] }[] = [];
  for (const item of items) {
    const label = dayGroup(item.createdAt, now);
    const group = groups.find((row) => row.label === label);
    if (group) group.rows.push(item);
    else groups.push({ label, rows: [item] });
  }

  return (
    <div className="nc" ref={wrapRef}>
      <button
        type="button"
        className={`nc-bell${open ? ' is-open' : ''}${pulse ? ' is-pulsing' : ''}`}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={toggle}
      >
        <Bell size={18} aria-hidden="true" />
        {unread > 0 && <span className="nc-count">{unread > 99 ? '99+' : unread}</span>}
      </button>

      {open && (
        <div className="nc-panel" role="dialog" aria-label="Notifications">
          <header className="nc-head">
            <div>
              <strong>Notifications</strong>
              <span>{unread ? `${unread} unread` : 'All caught up'}</span>
            </div>
            <div className="nc-head-actions">
              {unread > 0 && (
                <button type="button" className="nc-text-button" onClick={() => void markAll()}>
                  <CheckCheck size={15} aria-hidden="true" /> Mark all read
                </button>
              )}
              <button type="button" className="nc-icon-button" aria-label="Close notifications" onClick={() => setOpen(false)}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          </header>

          <div className="nc-tabs" role="tablist" aria-label="Filter notifications">
            {(['all', 'unread'] as const).map((key) => (
              <button key={key} type="button" role="tab" aria-selected={filter === key} className={filter === key ? 'active' : ''} onClick={() => changeFilter(key)}>
                {key === 'all' ? 'All' : 'Unread'}
                {key === 'unread' && unread > 0 && <span>{unread}</span>}
              </button>
            ))}
          </div>

          <div className="nc-body">
            {!live ? (
              <p className="nc-empty">Sign in to see your notifications.</p>
            ) : error ? (
              <p className="nc-error" role="alert">{error}</p>
            ) : loading && !items.length ? (
              <p className="nc-empty">Loading notifications…</p>
            ) : !items.length ? (
              <div className="nc-empty">
                <Bell size={26} aria-hidden="true" />
                <p>{filter === 'unread' ? 'No unread notifications.' : "You're all caught up."}</p>
                <small>Updates about your work, approvals and announcements appear here.</small>
              </div>
            ) : (
              groups.map((group) => (
                <section key={group.label} aria-label={group.label}>
                  <h3 className="nc-group">{group.label}</h3>
                  {group.rows.map((item) => {
                    const visual = visualFor(item);
                    const Icon = visual.icon;
                    const target = resolveHref(item.href, role);
                    return (
                      <article key={item.id} className={`nc-item${item.readAt ? '' : ' is-unread'}`}>
                        <button type="button" className="nc-item-main" onClick={() => void openItem(item)}>
                          <span className={`nc-icon tone-${visual.tone}`} aria-hidden="true">
                            <Icon size={16} />
                          </span>
                          <span className="nc-item-text">
                            <strong>{item.title}</strong>
                            <span>{item.message}</span>
                            <small>
                              {visual.label} · {relativeTime(item.createdAt, now)}
                              {target ? ' · Open →' : ''}
                            </small>
                          </span>
                        </button>
                        {!item.readAt && (
                          <button type="button" className="nc-dot" aria-label={`Mark "${item.title}" as read`} title="Mark as read" onClick={() => void markOne(item)}>
                            <span />
                          </button>
                        )}
                      </article>
                    );
                  })}
                </section>
              ))
            )}
            {live && page < totalPages && (
              <button type="button" className="nc-more" disabled={loading} onClick={() => void load(page + 1)}>
                {loading ? 'Loading…' : 'Show older notifications'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
