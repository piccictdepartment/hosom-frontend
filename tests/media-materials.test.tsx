import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveLecturerMaterials } from '@/components/learning/lecturer-live';
import type { CourseOffering, Material } from '@/lib/learning-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock('@/components/providers/auth-provider', () => ({
  useAuth: () => ({
    token: 'media-token',
    demoMode: false,
    loading: false,
    user: { id: 'media-1', role: 'MEDIA', firstName: 'Elliot', surname: 'Alderson' },
  }),
}));

const listCourseOfferings = vi.fn();
const listCourseMaterials = vi.fn();
const listCourseUnits = vi.fn();
const createCourseMaterial = vi.fn();

vi.mock('@/lib/learning-api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/learning-api')>('@/lib/learning-api');
  return {
    ...actual,
    listCourseOfferings: (...args: unknown[]) => listCourseOfferings(...args),
    listCourseMaterials: (...args: unknown[]) => listCourseMaterials(...args),
    listCourseUnits: (...args: unknown[]) => listCourseUnits(...args),
    createCourseMaterial: (...args: unknown[]) => createCourseMaterial(...args),
  };
});

const course: CourseOffering = {
  id: 'course-1',
  code: 'DT101',
  title: 'Old Testament Survey',
  description: null,
  credits: 3,
  status: 'ACTIVE',
  programId: null,
  academicPeriodId: null,
  program: null,
  academicPeriod: null,
  lecturers: [],
  _count: { enrollments: 1, materials: 0, assignments: 0 },
};

beforeEach(() => {
  listCourseOfferings.mockResolvedValue([course]);
  listCourseMaterials.mockResolvedValue([] as Material[]);
  listCourseUnits.mockResolvedValue([]);
  createCourseMaterial.mockResolvedValue({
    id: 'mat-new',
    courseId: 'course-1',
    unitId: null,
    title: 'Week 1 notes',
    description: null,
    body: 'Read chapter 1.',
    type: 'LECTURE_NOTES',
    status: 'DRAFT',
    order: 1,
    url: null,
    fileName: null,
    mimeType: null,
    fileSize: null,
    allowDownload: true,
    approvedExternal: false,
    youtubeVideoId: null,
    publishedAt: null,
    expiresAt: null,
  } satisfies Material);
});

describe('media course materials', () => {
  it('loads every course and lets media add a resource the way lecturers do', async () => {
    const user = userEvent.setup();
    render(<LiveLecturerMaterials audience="media" heading="Course Materials" />);

    expect(await screen.findByRole('heading', { name: 'Course Materials' })).toBeInTheDocument();
    expect(listCourseOfferings).toHaveBeenCalledWith({});
    expect(screen.getByRole('button', { name: '+ Add resource' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '+ Add resource' }));
    await user.type(screen.getByLabelText('Resource title'), 'Week 1 notes');
    await user.type(screen.getByLabelText('Lesson text / study instructions'), 'Read chapter 1.');
    await user.click(screen.getByRole('button', { name: 'Save resource draft' }));

    await waitFor(() => expect(createCourseMaterial).toHaveBeenCalled());
    expect(createCourseMaterial.mock.calls[0]?.[0]).toBe('course-1');
    expect(createCourseMaterial.mock.calls[0]?.[1]).toMatchObject({
      title: 'Week 1 notes',
      type: 'LECTURE_NOTES',
      body: 'Read chapter 1.',
    });
  });
});
