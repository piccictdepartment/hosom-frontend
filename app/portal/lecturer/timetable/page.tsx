import type { Metadata } from 'next';
import { PortalSection } from '@/components/portal/portal-section';

export const metadata: Metadata = { title: 'Timetable · Lecturer' };

export default function LecturerTimetablePage() {
  return <PortalSection role="lecturer" section="Timetable" />;
}
