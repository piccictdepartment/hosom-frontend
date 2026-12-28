import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { YoutubeLessonPlayer, YoutubePreview } from '@/components/learning/youtube-player';
import { reportWatchProgress, type WatchHeartbeatResult } from '@/lib/learning-api';

vi.mock('@/lib/learning-api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/learning-api')>('@/lib/learning-api');
  return {
    ...actual,
    reportWatchProgress: vi.fn(),
  };
});

const reportWatchProgressMock = vi.mocked(reportWatchProgress);

class FakePlayer {
  currentTime = 0;
  duration = 19;
  state = -1;
  rate = 1;
  paused = false;
  destroyed = false;
  seeks: number[] = [];
  events: {
    onReady?: (event: { target: FakePlayer }) => void;
    onStateChange?: (event: { data: number; target: FakePlayer }) => void;
    onPlaybackRateChange?: (event: { data: number; target: FakePlayer }) => void;
  };
  getCurrentTime?: () => number;
  getDuration?: () => number;
  getPlayerState?: () => number;
  getPlaybackRate?: () => number;
  setPlaybackRate?: (rate: number) => void;
  seekTo?: (seconds: number) => void;
  pauseVideo?: () => void;
  playVideo?: () => void;

  constructor(
    _element: HTMLElement,
    options: {
      events?: FakePlayer['events'];
    },
  ) {
    this.events = options.events ?? {};
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- tests need the live fake player instance
    lastPlayer = this;
    const becomeReady = () => {
      this.attachApi();
      this.events.onReady?.({ target: this });
    };
    if (readyDelayMs > 0) window.setTimeout(becomeReady, readyDelayMs);
    else queueMicrotask(becomeReady);
  }

  attachApi() {
    this.getCurrentTime = () => this.currentTime;
    this.getDuration = () => this.duration;
    this.getPlayerState = () => this.state;
    this.getPlaybackRate = () => this.rate;
    this.setPlaybackRate = (rate: number) => {
      this.rate = rate;
    };
    this.seekTo = (seconds: number) => {
      this.currentTime = seconds;
      this.seeks.push(seconds);
    };
    this.pauseVideo = () => {
      this.paused = true;
      this.state = 2;
      this.events.onStateChange?.({ data: 2, target: this });
    };
    this.playVideo = () => {
      this.play();
    };
  }

  destroy() {
    this.destroyed = true;
  }
  getIframe() {
    return document.querySelector('.yt-player iframe') as HTMLIFrameElement;
  }
  play() {
    this.state = 1;
    this.events.onStateChange?.({ data: 1, target: this });
  }
}

let lastPlayer: FakePlayer | null = null;
let readyDelayMs = 0;

function heartbeat(overrides: Partial<WatchHeartbeatResult> = {}): WatchHeartbeatResult {
  return {
    materialId: 'mat-1',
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
    ...overrides,
  };
}

beforeEach(() => {
  lastPlayer = null;
  readyDelayMs = 0;
  reportWatchProgressMock.mockReset();
  reportWatchProgressMock.mockResolvedValue(heartbeat());
  window.YT = { Player: FakePlayer as never };
});

afterEach(() => {
  delete window.YT;
});

describe('YoutubePreview', () => {
  it('embeds the lecturer preview on the privacy-enhanced YouTube host', () => {
    render(<YoutubePreview videoId="jNQXAC9IVRw" title="Creation narrative" />);
    const iframe = screen.getByTitle('Creation narrative');
    expect(iframe).toHaveAttribute('src', expect.stringContaining('https://www.youtube-nocookie.com/embed/jNQXAC9IVRw'));
    expect(iframe).toHaveAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation');
    expect(iframe.getAttribute('sandbox')).not.toContain('allow-popups');
    expect(iframe.getAttribute('sandbox')).not.toContain('allow-top-navigation');
  });
});

describe('YoutubeLessonPlayer', () => {
  it('starts at 0% and records watch progress once the YouTube player is ready', async () => {
    render(<YoutubeLessonPlayer materialId="mat-1" videoId="jNQXAC9IVRw" title="YouTube lesson verification" />);

    expect(screen.getByText('Watched 0:00 of 0:00')).toBeInTheDocument();
    expect(screen.getByText('You can rewind freely. You can only move forward through what you have already watched.')).toBeInTheDocument();
    expect(screen.queryByText(/Mark complete/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rewind 10s' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Play lesson' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Forward 10s' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Rewind 10s' }).querySelector('svg')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Play lesson' }).querySelector('svg')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Forward 10s' }).querySelector('svg')).not.toBeNull();
    expect(screen.getByText('This lesson stays in HOSOM. YouTube links are turned off.')).toBeInTheDocument();

    await waitFor(() => expect(reportWatchProgressMock).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Play lesson' })).toBeEnabled();
    const iframe = document.querySelector('.yt-player iframe');
    expect(iframe).toHaveAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation');
    expect(iframe?.getAttribute('src')).toContain('controls=0');
    expect(reportWatchProgressMock.mock.calls[0]?.[0]).toBe('mat-1');
    expect(reportWatchProgressMock.mock.calls[0]?.[1]).toMatchObject({
      state: 'UNSTARTED',
      playbackRate: 1,
    });
  });

  it('waits until YouTube attaches player methods before reading playback state', async () => {
    readyDelayMs = 1200;
    const errors: unknown[] = [];
    const onError = (event: ErrorEvent) => {
      errors.push(event.error ?? event.message);
    };
    window.addEventListener('error', onError);

    render(<YoutubeLessonPlayer materialId="mat-1" videoId="jNQXAC9IVRw" title="YouTube lesson verification" />);
    await waitFor(() => expect(lastPlayer).not.toBeNull());
    expect(lastPlayer?.getCurrentTime).toBeUndefined();
    expect(screen.getByRole('button', { name: 'Play lesson' })).toBeDisabled();

    await new Promise((resolve) => window.setTimeout(resolve, 1100));
    expect(errors).toEqual([]);
    expect(reportWatchProgressMock).not.toHaveBeenCalled();

    await waitFor(() => expect(screen.getByRole('button', { name: 'Play lesson' })).toBeEnabled());
    expect(typeof lastPlayer?.getCurrentTime).toBe('function');
    expect(reportWatchProgressMock).toHaveBeenCalled();
    window.removeEventListener('error', onError);
  });

  it('updates the watched percentage from server heartbeats and shows completion', async () => {
    reportWatchProgressMock.mockResolvedValue(
      heartbeat({
        lastPositionSeconds: 19,
        furthestWatchedSeconds: 19,
        allowedPositionSeconds: 19,
        watchedSeconds: 19,
        percentWatched: 100,
        completed: true,
        completedAt: '2026-12-17T10:20:00.000Z',
      }),
    );

    render(<YoutubeLessonPlayer materialId="mat-1" videoId="jNQXAC9IVRw" title="YouTube lesson verification" />);

    expect(await screen.findByText('This lesson is complete. You can rewatch it freely.')).toBeInTheDocument();
    expect(screen.getByText('Watched 0:19 of 0:19')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
  });

  it('rewinds a skipped playhead and refuses faster-than-normal playback', async () => {
    reportWatchProgressMock.mockResolvedValue(
      heartbeat({ allowedPositionSeconds: 3, lastPositionSeconds: 3, furthestWatchedSeconds: 3 }),
    );

    render(<YoutubeLessonPlayer materialId="mat-1" videoId="jNQXAC9IVRw" title="YouTube lesson verification" />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Play lesson' })).toBeEnabled());

    reportWatchProgressMock.mockResolvedValue(
      heartbeat({
        lastPositionSeconds: 3,
        furthestWatchedSeconds: 3,
        allowedPositionSeconds: 3,
        jumpRejected: true,
      }),
    );
    await act(async () => {
      lastPlayer!.currentTime = 12;
      lastPlayer!.play();
    });

    expect(await screen.findByText('Skipping ahead is not counted. Continue from where you left off.')).toBeInTheDocument();
    expect(lastPlayer?.seeks).toContain(3);

    reportWatchProgressMock.mockResolvedValue(
      heartbeat({
        lastPositionSeconds: 3,
        furthestWatchedSeconds: 3,
        allowedPositionSeconds: 3,
        rateRejected: true,
      }),
    );
    await act(async () => {
      lastPlayer!.rate = 1.5;
      lastPlayer!.play();
    });

    expect(await screen.findByText('This lesson must be watched at normal speed.')).toBeInTheDocument();
    expect(lastPlayer?.rate).toBe(1);
  });

  it('lets the student rewind, then only move forward through watched progress', async () => {
    reportWatchProgressMock.mockResolvedValue(
      heartbeat({
        durationSeconds: 19,
        lastPositionSeconds: 8,
        furthestWatchedSeconds: 8,
        allowedPositionSeconds: 8,
        watchedSeconds: 8,
        percentWatched: 42,
      }),
    );

    render(
      <YoutubeLessonPlayer
        materialId="mat-1"
        videoId="jNQXAC9IVRw"
        title="YouTube lesson verification"
        initialWatch={{
          durationSeconds: 19,
          lastPositionSeconds: 8,
          furthestWatchedSeconds: 8,
          watchedSeconds: 8,
          percentWatched: 42,
          completedAt: null,
        }}
      />,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Rewind 10s' })).toBeEnabled());
    await waitFor(() => expect(reportWatchProgressMock).toHaveBeenCalled());
    lastPlayer!.currentTime = 8;

    await act(async () => {
      screen.getByRole('button', { name: 'Rewind 10s' }).click();
    });
    expect(lastPlayer?.currentTime).toBe(0);
    expect(screen.getByText(/0:00 \/ 0:19/)).toBeInTheDocument();

    await act(async () => {
      screen.getByRole('button', { name: 'Forward 10s' }).click();
    });
    expect(lastPlayer?.currentTime).toBe(8);
    expect(screen.queryByText('Skipping ahead is not counted. Continue from where you left off.')).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.change(screen.getByRole('slider', { name: /Lesson position/ }), { target: { value: '16' } });
    });
    expect(lastPlayer?.currentTime).toBe(8);
    expect(await screen.findByText('Skipping ahead is not counted. Continue from where you left off.')).toBeInTheDocument();
  });

  it('saves the last playhead when the lesson closes, even if the player time drops to zero', async () => {
    reportWatchProgressMock.mockResolvedValue(
      heartbeat({
        durationSeconds: 19,
        lastPositionSeconds: 8,
        furthestWatchedSeconds: 8,
        allowedPositionSeconds: 8,
        watchedSeconds: 8,
        percentWatched: 42,
      }),
    );

    const view = render(
      <YoutubeLessonPlayer
        materialId="mat-1"
        videoId="jNQXAC9IVRw"
        title="YouTube lesson verification"
        initialWatch={{
          durationSeconds: 19,
          lastPositionSeconds: 8,
          furthestWatchedSeconds: 8,
          watchedSeconds: 8,
          percentWatched: 42,
          completedAt: null,
        }}
      />,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Play lesson' })).toBeEnabled());
    lastPlayer!.currentTime = 8;
    lastPlayer!.getCurrentTime = () => 0;

    view.unmount();
    await waitFor(() => expect(reportWatchProgressMock.mock.calls.length).toBeGreaterThan(1));
    expect(reportWatchProgressMock.mock.calls.at(-1)?.[1]).toMatchObject({ currentTime: 8 });
  });

  it('pauses the lesson when the tab is hidden', async () => {
    render(<YoutubeLessonPlayer materialId="mat-1" videoId="jNQXAC9IVRw" title="YouTube lesson verification" />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Play lesson' })).toBeEnabled());

    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(lastPlayer?.paused).toBe(true);

    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  });
});
