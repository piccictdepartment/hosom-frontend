'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { openNotifications } from '@/components/portal/notification-center';
import { portalHref, sectionsFor, type RoleSlug } from '@/lib/demo-data';

/**
 * Notifications live in the bell on the top bar. Old links to a Notifications page
 * open the bell and return to the role's home page.
 */
export function NotificationsWorkspace({ role }: { role: RoleSlug }) {
  const router = useRouter();
  useEffect(() => {
    openNotifications();
    router.replace(portalHref(role, sectionsFor(role)[0]));
  }, [role, router]);
  return null;
}
