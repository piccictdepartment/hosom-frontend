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
    token: 'lecturer-token',
    demoMode: false,
    loading: false,
    user: { id: 'lec-1', role: 'LECTURER', firstName: 'YouTube', surname: 'Lecturer' },
  }),
}));

const listCourseOfferings = vi.fn();
const listCourseMaterials = vi.fn();
const listCourseUnits = vi.fn();
const createCourseMaterial = vi.fn();
const updateMaterial = vi.fn();

vi.mock('@/lib/learning-api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/learning-api')>('@/lib/learning-api');
  return {
    ...actual,
    listCourseOfferings: (...args: unknown[]) => listCourseOfferings(...args),
    listCourseMaterials: (...args: unknown[]) => listCourseMaterials(...args),
    listCourseUnits: (...args: unknown[]) => listCourseUnits(...args),
    createCourseMaterial: (...args: unknown[]) => createCourseMaterial(...args),
    updateMaterial: (...args: unknown[]) => updateMaterial(...args),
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
  _count: { enrollments: 1, materials: 1, assignments: 0 },
};

const youtubeMaterial: Material = {
  id: 'mat-yt',
  courseId: 'course-1',
  unitId: null,
  title: 'YouTube lesson verification',
  description: null,
  body: null,
  type: 'VIDEO_LECTURE',
  status: 'PUBLISHED',
  order: 1,
  url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw',
  fileName: null,
  mimeType: null,
  fileSize: null,
  allowDownload: false,
  approvedExternal: true,
  youtubeVideoId: 'jNQXAC9IVRw',
  publishedAt: '2026-12-17T10:00:00.000Z',
  expiresAt: null,
};

beforeEach(() => {
  listCourseOfferings.mockResolvedValue([course]);
  listCourseMaterials.mockResolvedValue([youtubeMaterial]);
  listCourseUnits.mockResolvedValue([]);
  createCourseMaterial.mockResolvedValue({ ...youtubeMaterial, id: 'mat-new', status: 'DRAFT' });
  updateMaterial.mockResolvedValue(youtubeMaterial);
});

describe('lecturer YouTube resources', () => {
  it('switches a pasted YouTube link to a tracked video lecture and hides file upload', async () => {
    const user = userEvent.setup();
    render(<LiveLecturerMaterials />);

    expect(await screen.findByText('YouTube lesson verification')).toBeInTheDocument();
    expect(document.querySelector('img')).toHaveAttribute(
      'src',
      'https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg',
    );

    await user.click(screen.getByRole('button', { name: '+ Add resource' }));
    expect(screen.getByText('Upload a file')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/HTTPS resource link|YouTube lesson link/), 'https://youtu.be/jNQXAC9IVRw');

    expect(screen.getByRole('combobox', { name: 'Resource type' })).toHaveValue('VIDEO_LECTURE');
    expect(screen.getByText('YouTube lesson · progress will be tracked')).toBeInTheDocument();
    expect(screen.queryByText('Upload a file')).not.toBeInTheDocument();
    expect(screen.queryByText('Allow students to download this file')).not.toBeInTheDocument();
  });

  it('saves a YouTube lesson as a video lecture with downloads turned off', async () => {
    const user = userEvent.setup();
    render(<LiveLecturerMaterials />);
    await screen.findByText('YouTube lesson verification');

    await user.click(screen.getByRole('button', { name: '+ Add resource' }));
    await user.type(screen.getByLabelText('Resource title'), 'Creation narrative');
    await user.type(screen.getByLabelText(/HTTPS resource link|YouTube lesson link/), 'https://www.youtube.com/watch?v=jNQXAC9IVRw');
    await user.click(screen.getByRole('button', { name: 'Save resource draft' }));

    await waitFor(() => expect(createCourseMaterial).toHaveBeenCalled());
    expect(createCourseMaterial.mock.calls[0]?.[0]).toBe('course-1');
    expect(createCourseMaterial.mock.calls[0]?.[1]).toMatchObject({
      title: 'Creation narrative',
      type: 'VIDEO_LECTURE',
      url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw',
      allowDownload: false,
    });
  });

  it('opens an in-page YouTube preview for a published lesson', async () => {
    const user = userEvent.setup();
    render(<LiveLecturerMaterials />);
    await screen.findByText('YouTube lesson verification');

    await user.click(screen.getByRole('button', { name: 'Open YouTube lesson verification' }));

    const iframe = await screen.findByTitle('YouTube lesson verification');
    expect(iframe).toHaveAttribute('src', expect.stringContaining('embed/jNQXAC9IVRw'));
    expect(screen.queryByRole('button', { name: /Open resource/i })).not.toBeInTheDocument();
  });

  it('blocks a non-YouTube link when the resource type is video lecture', async () => {
    const user = userEvent.setup();
    render(<LiveLecturerMaterials />);
    await screen.findByText('YouTube lesson verification');

    await user.click(screen.getByRole('button', { name: '+ Add resource' }));
    const typeSelect = screen.getByRole('combobox', { name: 'Resource type' });
    await user.selectOptions(typeSelect, 'VIDEO_LECTURE');
    expect(typeSelect).toHaveValue('VIDEO_LECTURE');
    await user.type(screen.getByLabelText('Resource title'), 'Hosted elsewhere');
    const urlInput = document.querySelector('input[name="url"]');
    expect(urlInput).toBeTruthy();
    await user.type(urlInput as HTMLInputElement, 'https://vimeo.com/123456');
    await user.click(screen.getByRole('button', { name: 'Save resource draft' }));

    expect(await screen.findAllByText('Video lectures are hosted on YouTube. Paste a YouTube lesson link.')).not.toHaveLength(0);
    expect(createCourseMaterial).not.toHaveBeenCalled();
  });
});
