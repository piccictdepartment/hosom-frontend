import type { Metadata } from 'next';
import { AdministrationApprovalsSection } from '@/components/portal/administration-approvals-section';

export const metadata: Metadata = { title: 'Approvals · Administration' };

export default function ApprovalsPage() {
  return <AdministrationApprovalsSection roleLabel="Administration" />;
}
