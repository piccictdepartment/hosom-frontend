import type { Metadata } from 'next';
import { PortalSection } from '@/components/portal/portal-section';

export const metadata: Metadata = { title: 'Timetable · Head of HOSOM' };

export default function HeadOfHosomTimetablePage() {
  return <PortalSection role="head-of-hosom" section="Timetable" />;
}
