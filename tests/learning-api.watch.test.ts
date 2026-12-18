import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reportWatchProgress, setMaterialCompleted } from '@/lib/learning-api';
import { TOKEN_STORAGE_KEY } from '@/lib/api';

describe('YouTube watch progress API client', () => {
  beforeEach(() => {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, 'student-token');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it('posts heartbeat data to the student watch-progress endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          materialId: 'mat-1',
          youtubeVideoId: 'jNQXAC9IVRw',
          durationSeconds: 19,
          lastPositionSeconds: 4,
          furthestWatchedSeconds: 4,
          allowedPositionSeconds: 4,
          watchedSeconds: 4,
          percentWatched: 21,
          completed: false,
          completedAt: null,
          jumpRejected: false,
          rateRejected: false,
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await reportWatchProgress('mat-1', {
      currentTime: 4,
      duration: 19,
      state: 'PLAYING',
      playbackRate: 1,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://localhost:4000/api/learning/materials/mat-1/watch-progress');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer student-token',
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(String(init.body))).toEqual({
      currentTime: 4,
      duration: 19,
      state: 'PLAYING',
      playbackRate: 1,
    });
    expect(result.percentWatched).toBe(21);
    expect(result.completed).toBe(false);
  });

  it('still exposes the manual complete call used by non-YouTube materials', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, data: {} }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await setMaterialCompleted('notes-1', true);

    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://localhost:4000/api/learning/materials/notes-1/complete');
  });
});
