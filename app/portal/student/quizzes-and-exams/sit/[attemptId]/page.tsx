import type { Metadata } from 'next';
import { DemoSwitch, EmptyState } from '@/components/learning/shared';
import { LiveExamSitting } from '@/components/assessments/exam-sitting';

export const metadata: Metadata = { title: 'Exam sitting · Student' };

export default async function StudentExamSittingPage(props: PageProps<'/portal/student/quizzes-and-exams/sit/[attemptId]'>) {
  const { attemptId } = await props.params;
  return (
    <DemoSwitch
      demo={<EmptyState title="Exam sitting">Sign in to the live portal to sit this paper.</EmptyState>}
      live={<LiveExamSitting key={attemptId} attemptId={attemptId} />}
    />
  );
}
