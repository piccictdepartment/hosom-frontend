import type { Metadata } from 'next';
import { PortalSection } from '@/components/portal/portal-section';

export const metadata: Metadata = { title: 'Academic Years · Head of Programs' };

export default function AcademicYearsPage() {
  return <PortalSection role="head-of-programs" section="Academic Years" />;
}
