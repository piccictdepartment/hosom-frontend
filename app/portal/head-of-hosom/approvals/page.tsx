import type { Metadata } from 'next';
import { AdministrationApprovalsSection } from '@/components/portal/administration-approvals-section';

export const metadata: Metadata = { title: 'Approvals · Head of HOSOM' };

export default function HeadOfHosomApprovalsPage() {
  return <AdministrationApprovalsSection roleLabel="Head of HOSOM" />;
}
