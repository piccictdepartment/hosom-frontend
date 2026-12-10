import type { Metadata } from 'next';
import { PortalSection } from '@/components/portal/portal-section';

export const metadata: Metadata = { title: 'Notifications · Finance' };

export default function FinanceNotificationsPage() {
  return <PortalSection role="finance" section="Notifications" />;
}
