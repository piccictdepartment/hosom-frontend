import { portalHref, roles, sectionsFor, slugify, type RoleSlug } from '@/lib/demo-data';

export const NOTIFICATIONS_CHANGED_EVENT = 'hosom:notifications-changed';

/** Tell the portal shell and bell that unread notification state may have changed. */
export function notifyNotificationsChanged() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
}

/**
 * Turns a notification link into a page this user can open. Links may name another role's page
 * ("/portal/finance/fee-accounts") or no role at all ("/portal/events").
 */
export function resolveNotificationHref(href: string | null | undefined, role: RoleSlug) {
  if (!href || !href.startsWith('/portal/')) return null;
  const pathname = href.split(/[?#]/)[0] || href;
  const [, , first, second] = pathname.split('/');
  const roleSlugs = Object.keys(roles) as RoleSlug[];
  const target = roleSlugs.includes(first as RoleSlug) ? (first as RoleSlug) : null;
  if (target === role) return pathname;
  const slug = target ? second : first;
  const available = new Set([...sectionsFor(role).map(slugify), 'my-profile', 'overview']);
  if (slug && available.has(slug)) return `/portal/${role}/${slug}`;
  return portalHref(role, sectionsFor(role)[0]);
}

/** Longest nav link that matches the current location (exact or nested under it). */
export function matchingNavHref(pathname: string, navHrefs: string[]) {
  return (
    navHrefs
      .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
      .sort((a, b) => b.length - a.length)[0] ?? null
  );
}

export function badgeCountForNavHref(
  navHref: string,
  badges: { href: string; count: number }[],
  role: RoleSlug,
) {
  return badges.reduce((sum, badge) => {
    const resolved = resolveNotificationHref(badge.href, role);
    if (!resolved) return sum;
    if (resolved === navHref || resolved.startsWith(`${navHref}/`)) return sum + badge.count;
    return sum;
  }, 0);
}

/** Raw notification paths that should clear when this nav page is opened. */
export function badgePathsForNavHref(
  navHref: string,
  badges: { href: string; count: number }[],
  role: RoleSlug,
) {
  return badges
    .filter((badge) => {
      const resolved = resolveNotificationHref(badge.href, role);
      return Boolean(resolved && (resolved === navHref || resolved.startsWith(`${navHref}/`)));
    })
    .map((badge) => badge.href);
}
