import type { Metadata } from 'next';
import { PortalSection } from '@/components/portal/portal-section';

export const metadata: Metadata = { title: 'Announcements · Student' };

export default function StudentAnnouncementsPage() {
  return <PortalSection role="student" section="Announcements" />;
}
