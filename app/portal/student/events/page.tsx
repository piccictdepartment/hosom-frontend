import type { Metadata } from 'next';
import { PortalSection } from '@/components/portal/portal-section';

export const metadata: Metadata = { title: 'Events · Student' };

export default function StudentEventsPage() {
  return <PortalSection role="student" section="Events" />;
}
