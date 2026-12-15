import type { Metadata } from 'next';
import { AcademicYearsWorkspace } from '@/components/academic-years/academic-years-workspace';
import { DemoSwitch, EmptyState } from '@/components/learning/shared';

export const metadata: Metadata = { title: 'Academic Year · Head of Programs' };

export default async function AcademicYearPage(props: PageProps<'/portal/head-of-programs/academic-years/[yearId]'>) {
  const { yearId } = await props.params;
  return (
    <DemoSwitch
      demo={<EmptyState title="Academic years need a signed-in account">Sign in to open this academic year.</EmptyState>}
      live={<AcademicYearsWorkspace yearId={yearId} basePath="/portal/head-of-programs/academic-years" />}
    />
  );
}
