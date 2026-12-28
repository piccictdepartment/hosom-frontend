import type { Metadata } from 'next';
import { AcademicYearsWorkspace } from '@/components/academic-years/academic-years-workspace';
import { DemoSwitch, EmptyState } from '@/components/learning/shared';

export const metadata: Metadata = { title: 'Programme · Academic Year · Head of HOSOM' };

export default async function AcademicYearProgrammePage(props: PageProps<'/portal/head-of-hosom/academic-years/[yearId]/programmes/[assignmentId]'>) {
  const { yearId, assignmentId } = await props.params;
  return (
    <DemoSwitch
      demo={<EmptyState title="Academic years need a signed-in account">Sign in to manage this programme.</EmptyState>}
      live={<AcademicYearsWorkspace yearId={yearId} assignmentId={assignmentId} basePath="/portal/head-of-hosom/academic-years" />}
    />
  );
}
