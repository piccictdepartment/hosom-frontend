import type { Metadata } from 'next';
import { DemoSwitch, EmptyState } from '@/components/learning/shared';
import { LiveAttemptReview } from '@/components/assessments/student-assessments';

export const metadata: Metadata = { title: 'Review answers · Student' };

export default async function StudentAttemptReviewPage(props: PageProps<'/portal/student/quizzes-and-exams/review/[attemptId]'>) {
  const { attemptId } = await props.params;
  return (
    <DemoSwitch
      demo={<EmptyState title="Review answers">Sign in to the live portal to review your quiz and exam answers.</EmptyState>}
      live={<LiveAttemptReview key={attemptId} attemptId={attemptId} />}
    />
  );
}
