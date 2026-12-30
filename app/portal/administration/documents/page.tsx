import type { Metadata } from 'next';
import { AdministrationDocuments } from '@/components/portal/administration-documents';

export const metadata: Metadata = { title: 'Documents · Administration' };

export default function DocumentsPage() {
  return <AdministrationDocuments />;
}
