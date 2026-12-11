import type { Metadata } from 'next';
import { PortalSection } from '@/components/portal/portal-section';

export const metadata: Metadata = { title: 'Academic Years · Head of HOSOM' };

export default function AcademicYearsPage() {
  return <PortalSection role="head-of-hosom" section="Academic Years" />;
}
