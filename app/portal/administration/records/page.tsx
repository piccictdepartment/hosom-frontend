import type { Metadata } from 'next';
import { AdministrationRecordsView } from '@/components/portal/administration-records-view';

export const metadata: Metadata = { title: 'Records · Administration' };

export default function RecordsPage() {
  return <AdministrationRecordsView />;
}
