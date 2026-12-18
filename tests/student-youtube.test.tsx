import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveStudentLearningSpace } from '@/components/learning/student-live';
import type { CourseWorkspace, MyCourse } from '@/lib/learning-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock('@/components/providers/auth-provider', () => ({
  useAuth: () => ({
    token: 'student-token',
    demoMode: false,
    loading: false,
    user: { id: 'stu-1', role: 'STUDENT', firstName: 'YouTube', surname: 'Student' },
  }),
}));

const listMyCourses = vi.fn();
const getCourseWorkspace = vi.fn();
const setMaterialCompleted = vi.fn();

vi.mock('@/lib/learning-api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/learning-api')>('@/lib/learning-api');
  return {
    ...actual,
    listMyCourses: (...args: unknown[]) => listMyCourses(...args),
    getCourseWorkspace: (...args: unknown[]) => getCourseWorkspace(...args),
    setMaterialCompleted: (...args: unknown[]) => setMaterialCompleted(...args),
    reportWatchProgress: vi.fn().mockResolvedValue({
      materialId: 'mat-yt',
      youtubeVideoId: 'jNQXAC9IVRw',
      durationSeconds: 19,
      lastPositionSeconds: 0,
      furthestWatchedSeconds: 0,
      allowedPositionSeconds: 0,
      watchedSeconds: 0,
      percentWatched: 0,
      completed: false,
      completedAt: null,
      jumpRejected: false,
      rateRejected: false,
    }),
  };
});

const courseRow: MyCourse = {
  enrollmentId: 'enr-1',
  enrollmentStatus: 'ACTIVE',
  enrolledAt: '2026-12-01T00:00:00.000Z',
  completedAt: null,
  academicPeriod: { id: 'per-1', name: 'Semester 2', academicYear: '2026', semester: '2', isCurrent: true },
  program: { id: 'prog-1', code: 'DT', name: 'Diploma in Theology' },
  course: {
    id: 'course-1',
    code: 'DT101',
    title: 'Old Testament Survey',
    description: null,
    credits: 3,
    status: 'ACTIVE',
    lecturers: [{ isPrimary: true, lecturer: { firstName: 'YouTube', surname: 'Lecturer' } }],
  },
  stats: {
    materials: 2,
    materialsCompleted: 0,
    assignments: 0,
    assignmentsSubmitted: 0,
    assignmentsDueSoon: 0,
  },
  progress: 0,
  nextLiveClass: null,
};

const workspace: CourseWorkspace = {
  course: {
    id: 'course-1',
    code: 'DT101',
    title: 'Old Testament Survey',
    description: null,
    credits: 3,
    program: { id: 'prog-1', code: 'DT', name: 'Diploma in Theology' },
    academicPeriod: { id: 'per-1', name: 'Semester 2', academicYear: '2026', semester: '2', isCurrent: true },
    lecturers: [{ isPrimary: true, lecturer: { firstName: 'YouTube', surname: 'Lecturer' } }],
  },
  enrollment: {
    id: 'enr-1',
    enrolledAt: '2026-12-01T00:00:00.000Z',
    academicPeriod: { id: 'per-1', name: 'Semester 2', academicYear: '2026', semester: '2', isCurrent: true },
  },
  progress: 0,
  units: [
    {
      id: 'unit-1',
      courseId: 'course-1',
      title: 'Unit 1 - Introduction',
      description: null,
      order: 1,
      materials: [
        {
          id: 'mat-notes',
          unitId: 'unit-1',
          title: 'Biblical Theology',
          description: null,
          body: null,
          type: 'LECTURE_NOTES',
          order: 1,
          url: '/api/uploads/notes.pdf',
          fileName: 'notes.pdf',
          mimeType: 'application/pdf',
          fileSize: 1024,
          allowDownload: true,
          publishedAt: '2026-12-17T09:00:00.000Z',
          expiresAt: null,
          completedAt: null,
          pageCount: 65,
          watch: null,
        },
        {
          id: 'mat-yt',
          unitId: 'unit-1',
          title: 'YouTube lesson verification',
          description: null,
          body: null,
          type: 'VIDEO_LECTURE',
          order: 2,
          url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw',
          fileName: null,
          mimeType: null,
          fileSize: null,
          allowDownload: false,
          publishedAt: '2026-12-17T10:00:00.000Z',
          expiresAt: null,
          youtubeVideoId: 'jNQXAC9IVRw',
          durationSeconds: 19,
          completedAt: null,
          watch: {
            durationSeconds: 19,
            lastPositionSeconds: 0,
            furthestWatchedSeconds: 0,
            watchedSeconds: 0,
            percentWatched: 0,
            completedAt: null,
          },
        },
      ],
    },
  ],
  generalMaterials: [],
  assignments: [],
  liveClasses: [],
};

beforeEach(() => {
  listMyCourses.mockResolvedValue([courseRow]);
  getCourseWorkspace.mockResolvedValue(workspace);
  setMaterialCompleted.mockResolvedValue(undefined);
  window.YT = {
    Player: class {
      constructor(_el: HTMLElement, options: { events?: { onReady?: (event: { target: unknown }) => void } }) {
        queueMicrotask(() => options.events?.onReady?.({ target: this }));
      }
      destroy() {}
      getCurrentTime() {
        return 0;
      }
      getDuration() {
        return 19;
      }
      getPlayerState() {
        return -1;
      }
      getPlaybackRate() {
        return 1;
      }
      setPlaybackRate() {}
      seekTo() {}
      pauseVideo() {}
      playVideo() {}
      getIframe() {
        return document.querySelector('.yt-player iframe');
      }
    },
  } as never;
});

describe('student YouTube lessons', () => {
  it('shows watched progress for a YouTube lesson and keeps manual complete on notes', async () => {
    render(<LiveStudentLearningSpace />);

    expect(await screen.findByText('YouTube lesson verification')).toBeInTheDocument();
    expect(screen.getByText(/watched 0%/)).toBeInTheDocument();
    expect(screen.getByText('0% watched')).toBeInTheDocument();
    expect(screen.getAllByText('Mark complete')).toHaveLength(1);
    expect(document.querySelector('img')).toHaveAttribute(
      'src',
      'https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg',
    );
  });

  it('opens the tracked in-app player without a manual complete button', async () => {
    const user = userEvent.setup();
    render(<LiveStudentLearningSpace />);
    await screen.findByText('YouTube lesson verification');

    await user.click(screen.getByRole('button', { name: 'Open YouTube lesson verification' }));

    expect(await screen.findByRole('dialog', { name: 'YouTube lesson verification' })).toBeInTheDocument();
    expect(screen.getByText('You can rewind freely. You can only move forward through what you have already watched.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Mark as complete/i })).not.toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'YouTube lesson verification watch progress' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rewind 10s' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play lesson' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Forward 10s' })).toBeInTheDocument();
    expect(document.querySelector('.yt-player iframe')?.getAttribute('sandbox')).toBe(
      'allow-scripts allow-same-origin allow-presentation',
    );
  });

  it('can still mark lecture notes complete from the lesson list', async () => {
    const user = userEvent.setup();
    render(<LiveStudentLearningSpace />);
    await screen.findByText('Biblical Theology');

    await user.click(screen.getByRole('checkbox', { name: /Mark complete/i }));
    expect(setMaterialCompleted).toHaveBeenCalledWith('mat-notes', true);
  });
});
