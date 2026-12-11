import type { Metadata } from 'next';
import { LecturerCourses } from '@/components/lecturer/lecturer-courses';
import { DemoSwitch } from '@/components/learning/shared';
import { LiveLecturerCourseWorkspace, type CourseTab } from '@/components/learning/lecturer-live';

export const metadata: Metadata = { title: 'Course · Lecturer' };

const TABS: CourseTab[] = ['materials', 'live-classes', 'assignments', 'quizzes', 'submissions', 'students'];

export default async function LecturerCoursePage(props: PageProps<'/portal/lecturer/my-courses/[courseId]'>) {
  const { courseId } = await props.params;
  const { tab } = await props.searchParams;
  const active = TABS.find((item) => item === tab) ?? 'materials';
  return <DemoSwitch demo={<LecturerCourses />} live={<LiveLecturerCourseWorkspace courseId={courseId} tab={active} />} />;
}
