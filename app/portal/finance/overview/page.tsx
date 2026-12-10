import type { Metadata } from 'next';
import { PortalSection } from '@/components/portal/portal-section';

export const metadata: Metadata = { title: 'Dashboard · Finance' };

export default function FinanceDashboardPage() {
  return <PortalSection role="finance" section="Dashboard" />;
}
