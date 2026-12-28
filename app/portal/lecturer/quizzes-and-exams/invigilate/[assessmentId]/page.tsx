import type { Metadata } from 'next';
import { DemoSwitch, EmptyState } from '@/components/learning/shared';
import { LiveInvigilation } from '@/components/assessments/invigilation';

export const metadata: Metadata = { title: 'Invigilate · Lecturer' };

export default async function LecturerInvigilatePage(props: PageProps<'/portal/lecturer/quizzes-and-exams/invigilate/[assessmentId]'>) {
  const { assessmentId } = await props.params;
  return (
    <DemoSwitch
      demo={<EmptyState title="Invigilate">Sign in to watch live sittings.</EmptyState>}
      live={<LiveInvigilation key={assessmentId} assessmentId={assessmentId} />}
    />
  );
}
