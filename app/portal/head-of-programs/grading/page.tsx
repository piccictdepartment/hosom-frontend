import type { Metadata } from 'next';
import { PortalSection } from '@/components/portal/portal-section';

export const metadata: Metadata = { title: 'Grading · Head of Programs' };

export default function GradingPage() {
  return <PortalSection role="head-of-programs" section="Grading" />;
}
