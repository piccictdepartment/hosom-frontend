import type { Metadata } from 'next';
import { DemoSwitch, EmptyState } from '@/components/learning/shared';
import { LiveInvigilation } from '@/components/assessments/invigilation';

export const metadata: Metadata = { title: 'Invigilate · Head of Programs' };

export default async function HopInvigilatePage(props: PageProps<'/portal/head-of-programs/exam-approval/invigilate/[assessmentId]'>) {
  const { assessmentId } = await props.params;
  return (
    <DemoSwitch
      demo={<EmptyState title="Invigilate">Sign in to watch live sittings.</EmptyState>}
      live={<LiveInvigilation key={assessmentId} assessmentId={assessmentId} />}
    />
  );
}
