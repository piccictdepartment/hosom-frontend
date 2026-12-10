import type { Metadata } from 'next';
import { PortalSection } from '@/components/portal/portal-section';

export const metadata: Metadata = { title: 'Events · Lecturer' };

export default function LecturerEventsPage() {
  return <PortalSection role="lecturer" section="Events" />;
}
