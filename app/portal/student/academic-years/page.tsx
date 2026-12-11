import type { Metadata } from 'next';
import { PortalSection } from '@/components/portal/portal-section';

export const metadata: Metadata = { title: 'Academic Years · Student' };

export default function AcademicYearsPage() {
  return <PortalSection role="student" section="Academic Years" />;
}
