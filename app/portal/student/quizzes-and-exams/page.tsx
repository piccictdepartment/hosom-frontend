import type { Metadata } from 'next';
import { PortalSection } from '@/components/portal/portal-section';

export const metadata: Metadata = { title: 'Quizzes & Exams · Student' };

export default function StudentQuizzesPage() {
  return <PortalSection role="student" section="Quizzes & Exams" />;
}
