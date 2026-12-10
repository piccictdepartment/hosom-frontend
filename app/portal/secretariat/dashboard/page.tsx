import type { Metadata } from 'next';
import { PortalSection } from '@/components/portal/portal-section';

export const metadata: Metadata = { title: 'Dashboard · Secretariat' };

export default function SecretariatDashboardPage() {
  return <PortalSection role="secretariat" section="Dashboard" />;
}
