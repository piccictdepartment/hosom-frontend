import type { Metadata } from 'next';
import { PortalSection } from '@/components/portal/portal-section';

export const metadata: Metadata = { title: 'Notifications · Secretariat' };

export default function SecretariatNotificationsPage() {
  return <PortalSection role="secretariat" section="Notifications" />;
}
