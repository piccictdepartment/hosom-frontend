'use client';

import './secretariat-records.css';
import './secretariat-pages.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { LayoutGrid, FileText, GraduationCap, Users, CircleCheck, Trophy, FolderClosed, ChartColumn, ClipboardList, CalendarDays, Megaphone, Mail } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { Brand } from '@/components/site/brand';
import { useAuth } from '@/components/providers/auth-provider';
import { listFeePayments, roleEnumToSlug } from '@/lib/api';
import { getUnreadNavBadges, listNotifications, markNotificationsReadForPaths } from '@/lib/communications-api';
import { listRequisitions } from '@/lib/requisitions-api';
import { portalHref, roles, type RoleSlug } from '@/lib/demo-data';
import {
  badgeCountForNavHref,
  badgePathsForNavHref,
  matchingNavHref,
  NOTIFICATIONS_CHANGED_EVENT,
  notifyNotificationsChanged,
} from '@/lib/notification-nav';
import { NotificationCenter } from '@/components/portal/notification-center';

type NavBadge = { href: string; count: number };

const secretariatIcons: Record<string, typeof LayoutGrid> = {
  Dashboard: LayoutGrid, Applications: FileText, Admissions: GraduationCap, 'Manage Students': Users,
  Enrolment: CircleCheck, 'Results Publication': Trophy, Documents: FolderClosed, Reports: ChartColumn,
  Requisition: ClipboardList, Events: CalendarDays, Announcements: Megaphone, Mailer: Mail,
};

export function PortalShell({ role, children }: { role: RoleSlug; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [navCounts, setNavCounts] = useState<Record<string, number>>({});
  const [badges, setBadges] = useState<NavBadge[]>([]);
  const pathname = usePathname();
  const router = useRouter();
  const { user, token, loading, demoMode, logout } = useAuth();
  const roleMeta = roles[role];
  const live = Boolean(token) && !demoMode;
  const clearingRef = useRef(false);

  const navHrefs = useMemo(() => {
    const sectionHrefs = roleMeta.groups.flatMap((group) => group.items.map((item) => portalHref(role, item)));
    return [...sectionHrefs, portalHref(role, 'My Profile')];
  }, [role, roleMeta.groups]);

  const refreshBadges = useCallback(async () => {
    if (!live) {
      setBadges([]);
      return;
    }
    try {
      const result = await getUnreadNavBadges();
      setBadges(result.badges);
    } catch {
      // Retried on the next navigation or notification change.
    }
  }, [live]);

  useEffect(() => {
    if (!live) {
      setBadges([]);
      return;
    }
    void refreshBadges();
    const onChange = () => void refreshBadges();
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, onChange);
    const onFocus = () => {
      if (document.visibilityState === 'visible') void refreshBadges();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, onChange);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [live, refreshBadges]);

  // Visiting a nav destination clears unseen activity for that page.
  useEffect(() => {
    if (!live || !pathname || clearingRef.current) return;
    const activeHref = matchingNavHref(pathname, navHrefs);
    if (!activeHref) return;
    const paths = badgePathsForNavHref(activeHref, badges, role);
    if (!paths.length) return;

    clearingRef.current = true;
    setBadges((current) => current.filter((badge) => !paths.includes(badge.href)));

    void markNotificationsReadForPaths([...new Set([activeHref, ...paths])])
      .then((result) => {
        if (result.updated > 0) notifyNotificationsChanged();
      })
      .catch(() => undefined)
      .finally(() => {
        clearingRef.current = false;
      });
  }, [badges, live, navHrefs, pathname, role]);

  const loadNavCounts = useCallback(async () => {
    if (!token || !user || demoMode) return;

    const allItems = new Set(roleMeta.groups.flatMap((group) => group.items));
    const nextCounts: Record<string, number> = {};
    const tasks: Promise<void>[] = [];

    if (allItems.has('Notifications')) {
      tasks.push(
        listNotifications({ limit: 1 }).then((result) => {
          nextCounts.Notifications = result.unreadCount;
        }),
      );
    }

    if (role === 'finance' && allItems.has('Requisition')) {
      tasks.push(
        listRequisitions({ status: 'PENDING_FINANCE', page: 1, limit: 1 }).then((result) => {
          nextCounts.Requisition = result.total;
        }),
      );
    }

    if (role === 'director' && allItems.has('Requisitions')) {
      tasks.push(
        listRequisitions({ status: 'PENDING_DIRECTOR', page: 1, limit: 1 }).then((result) => {
          nextCounts.Requisitions = result.total;
        }),
      );
    }

    if (role === 'finance' && allItems.has('Payments')) {
      tasks.push(
        listFeePayments({ status: 'PENDING' }).then((result) => {
          nextCounts.Payments = result.length;
        }),
      );
    }

    if (!tasks.length) return;

    await Promise.allSettled(tasks);
    setNavCounts(nextCounts);
  }, [demoMode, role, roleMeta.groups, token, user]);

  useEffect(() => {
    if (!token || !user || demoMode) return;
    const initialTimer = window.setTimeout(() => void loadNavCounts(), 0);
    const interval = window.setInterval(() => void loadNavCounts(), 60000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [demoMode, loadNavCounts, pathname, token, user]);

  useEffect(() => {
    if (loading) return;
    if (user) {
      const authorizedSlug = roleEnumToSlug(user.role);
      if (authorizedSlug !== role) {
        router.replace(portalHref(authorizedSlug));
      }
      return;
    }
    if (!demoMode) {
      router.replace('/login');
    }
  }, [loading, user, demoMode, role, router]);

  async function handleSignOut() {
    await logout();
    router.push('/login');
  }

  if (loading || (!user && !demoMode) || (user && roleEnumToSlug(user.role) !== role)) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#183555' }}>
        <p>Checking session…</p>
      </div>
    );
  }

  const sittingLock = Boolean(pathname?.includes('/quizzes-and-exams/sit/') || pathname?.includes('/quizzes-and-exams/begin/'));
  if (sittingLock) {
    return <div className="portal-exam-lock">{children}</div>;
  }

  const displayName = user ? `${user.firstName} ${user.surname}` : roleMeta.person;
  const displayIdentifier = user
    ? user.student?.studentNumber || user.email
    : roleMeta.id;
  const initial = displayName.slice(0, 1).toUpperCase();

  return (
    <div data-records={role === "secretariat" ? "secretariat" : undefined} className={role === 'secretariat' && /\/(manage-students|enrolment|reports|documents|events|announcements|requisition)\/?$/.test(pathname) ? 'portal sw' : 'portal'}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <div className={`portal-sidebar ${open ? 'is-open' : ''}`}>
        <div className="side-brand">
          <Brand light />
          <button className="close-menu" aria-label="Close navigation" onClick={() => setOpen(false)}>×</button>
        </div>
        <div className="side-person">
          <div className="side-avatar">{initial}</div>
          <div>
            <strong>{displayName}</strong>
            <span>{roleMeta.label}</span>
          </div>
        </div>
        <nav aria-label={`${roleMeta.label} navigation`}>
          {roleMeta.groups.map((group) => (
            <div className="nav-group" key={group.label}>
              <span className="nav-group-label">{group.label}</span>
              {group.items.map((item, index) => {
                const NavIcon = role === "secretariat" ? secretariatIcons[item] : null;
                const href = portalHref(role, item);
                const badgeCount = Math.max(navCounts[item] ?? 0, badgeCountForNavHref(href, badges, role));
                return (
                  <Link
                    key={item}
                    href={href}
                    onClick={() => setOpen(false)}
                    className={pathname === href || pathname.startsWith(`${href}/`) ? 'active' : ''}
                    aria-current={pathname === href ? 'page' : pathname.startsWith(`${href}/`) ? 'location' : undefined}
                    aria-label={badgeCount > 0 ? `${item}, ${badgeCount} unseen` : undefined}
                  >
                    <span className="nav-icon" aria-hidden="true">
                      {NavIcon ? <NavIcon size={19} /> : index === 0 ? '◫' : ['◈', '▤', '◎', '▥', '◇'][index % 5]}
                    </span>
                    <span className="nav-label">{item}</span>
                    {badgeCount > 0 && (
                      <span
                        className="nav-badge"
                        aria-label={`${badgeCount} updates`}
                      >
                        {badgeCount > 99 ? '99+' : badgeCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
          <div className="nav-group nav-profile-group">
            <span className="nav-group-label">ACCOUNT</span>
            <Link
              href={portalHref(role, 'My Profile')}
              onClick={() => setOpen(false)}
              className={pathname === portalHref(role, 'My Profile') ? 'active' : ''}
              aria-current={pathname === portalHref(role, 'My Profile') ? 'page' : undefined}
            >
              <span className="nav-icon" aria-hidden="true">◉</span>
              <span className="nav-label">My Profile</span>
            </Link>
          </div>
        </nav>
        <div className="side-bottom">
          {user ? (
            <button
              type="button"
              onClick={handleSignOut}
              style={{
                background: 'rgba(255,255,255,0.12)',
                border: '1px solid rgba(255,255,255,0.25)',
                color: '#fff',
                borderRadius: 6,
                padding: '8px 12px',
                cursor: 'pointer',
                textAlign: 'left',
                fontWeight: 600,
              }}
            >
              Sign out
            </button>
          ) : (
            <Link href="/login">Sign in / Switch role</Link>
          )}
          <Link href="/">← Public website</Link>
          <small>
            HELMS · Hope School of Ministry
            <br />
            {user ? 'Connected to backend' : 'Interface preview'}
          </small>
        </div>
      </div>
      {open && (
        <button className="sidebar-scrim" aria-label="Close menu" onClick={() => setOpen(false)} />
      )}
      <div className="portal-area">
        <header className="portal-topbar">
          <button className="mobile-menu" onClick={() => setOpen(true)} aria-label="Open navigation">☰</button>
          <div className="breadcrumb">
            HOSOM <span>/ {roleMeta.label} portal</span>
          </div>
          <div className="topbar-right">
            <span className="demo-tag">{user ? 'LIVE API' : 'DEMO VIEW'}</span>
            <NotificationCenter role={role} />
            <div className="topbar-user">
              <strong>{displayName}</strong>
              <small>{displayIdentifier}</small>
            </div>
            <span className="topbar-avatar">{initial}</span>
          </div>
        </header>
        <main id="main-content" className="portal-content">
          {children}
        </main>
      </div>
    </div>
  );
}
