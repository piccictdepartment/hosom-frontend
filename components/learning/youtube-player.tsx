'use client';

import { useEffect, useRef, useState } from 'react';
import { FastForward, Pause, Play, Rewind } from 'lucide-react';
import { formatDuration } from '@/lib/thumbnails';
import { reportWatchProgress, type VideoWatchSummary, type WatchHeartbeatInput } from '@/lib/learning-api';
import { applyYoutubeEmbedLock, youtubeEmbedUrl } from '@/lib/youtube';

type PlayerStateName = WatchHeartbeatInput['state'];

interface YouTubePlayer {
  destroy: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  getPlaybackRate: () => number;
  setPlaybackRate: (rate: number) => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  getIframe?: () => HTMLIFrameElement;
}

interface YouTubeNamespace {
  Player: new (
    element: HTMLElement,
    options: {
      videoId?: string;
      host?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YouTubePlayer }) => void;
        onStateChange?: (event: { data: number; target: YouTubePlayer }) => void;
        onPlaybackRateChange?: (event: { data: number; target: YouTubePlayer }) => void;
        onError?: () => void;
      };
    },
  ) => YouTubePlayer;
}

declare global {
  interface Window {
    YT?: YouTubeNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const STATE_NAMES: Record<number, PlayerStateName> = {
  [-1]: 'UNSTARTED',
  0: 'ENDED',
  1: 'PLAYING',
  2: 'PAUSED',
  3: 'BUFFERING',
  5: 'CUED',
};

/** YouTube attaches control methods only after the iframe handshake (`initialDelivery`). */
function isPlayerApiReady(player: YouTubePlayer | null | undefined): player is YouTubePlayer {
  return Boolean(
    player &&
      typeof player.getCurrentTime === 'function' &&
      typeof player.getDuration === 'function' &&
      typeof player.getPlayerState === 'function' &&
      typeof player.getPlaybackRate === 'function' &&
      typeof player.setPlaybackRate === 'function' &&
      typeof player.seekTo === 'function' &&
      typeof player.playVideo === 'function' &&
      typeof player.pauseVideo === 'function',
  );
}

let apiPromise: Promise<YouTubeNamespace> | null = null;

function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        previous?.();
        if (window.YT?.Player) resolve(window.YT);
        else reject(new Error('The YouTube player could not start.'));
      };
      if (!document.getElementById('youtube-iframe-api')) {
        const script = document.createElement('script');
        script.id = 'youtube-iframe-api';
        script.src = 'https://www.youtube.com/iframe_api';
        script.onerror = () => reject(new Error('The YouTube player could not be loaded.'));
        document.body.appendChild(script);
      }
    });
  }
  return apiPromise;
}

function formatClock(seconds: number | null | undefined) {
  return formatDuration(seconds && seconds > 0 ? seconds : null) || '0:00';
}

function createLockedYoutubeFrame(videoId: string, title: string, options: { start?: number; controls?: boolean } = {}) {
  const iframe = document.createElement('iframe');
  iframe.title = title;
  iframe.src = youtubeEmbedUrl(videoId, {
    start: options.start,
    origin: window.location.origin,
    controls: options.controls,
  });
  applyYoutubeEmbedLock(iframe);
  return iframe;
}

/** Lecturer/staff preview: the video plays in-page, without student progress tracking. */
export function YoutubePreview({ videoId, title }: { videoId: string; title: string }) {
  return (
    <div className="yt-player">
      <iframe
        title={title}
        src={youtubeEmbedUrl(videoId)}
        sandbox="allow-scripts allow-same-origin allow-presentation"
        allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
}

export function YoutubeLessonPlayer({
  materialId,
  videoId,
  title,
  initialWatch,
  onProgress,
}: {
  materialId: string;
  videoId: string;
  title: string;
  initialWatch?: VideoWatchSummary | null;
  onProgress?: (watch: VideoWatchSummary, completed: boolean) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YouTubePlayer | null>(null);
  const allowedRef = useRef(
    initialWatch?.completedAt
      ? Number.POSITIVE_INFINITY
      : (initialWatch?.furthestWatchedSeconds ?? 0),
  );
  const watchRef = useRef(initialWatch ?? null);
  const lastSentRef = useRef(0);
  const lastKnownTimeRef = useRef(initialWatch?.lastPositionSeconds ?? 0);
  const [watch, setWatch] = useState<VideoWatchSummary | null>(initialWatch ?? null);
  const [error, setError] = useState('');
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [currentTime, setCurrentTime] = useState(initialWatch?.lastPositionSeconds ?? 0);
  const [frontier, setFrontier] = useState(
    initialWatch?.completedAt
      ? (initialWatch.durationSeconds ?? initialWatch.furthestWatchedSeconds ?? 0)
      : (initialWatch?.furthestWatchedSeconds ?? 0),
  );
  const [note, setNote] = useState(
    initialWatch?.completedAt
      ? 'This lesson is complete. You can rewatch it freely.'
      : 'You can rewind freely. You can only move forward through what you have already watched.',
  );

  useEffect(() => {
    watchRef.current = watch;
  }, [watch]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let tick: number | undefined;
    const startAt = initialWatch?.completedAt ? 0 : Math.floor(initialWatch?.lastPositionSeconds ?? 0);
    const mount = createLockedYoutubeFrame(videoId, title, { start: startAt, controls: false });
    host.replaceChildren(mount);

    async function sendHeartbeat(player: YouTubePlayer, force = false, reportedTime?: number) {
      if (!isPlayerApiReady(player)) return;
      const now = Date.now();
      if (!force && now - lastSentRef.current < 7000) return;
      lastSentRef.current = now;
      const duration = player.getDuration();
      const state = STATE_NAMES[player.getPlayerState()] ?? 'UNSTARTED';
      const playerTime = player.getCurrentTime() || 0;
      const currentTime =
        reportedTime ??
        (playerTime > 0.35 || lastKnownTimeRef.current <= 0.35 ? playerTime : lastKnownTimeRef.current);
      if (currentTime > 0.35) lastKnownTimeRef.current = currentTime;
      try {
        const result = await reportWatchProgress(materialId, {
          currentTime,
          duration: duration > 0 ? duration : null,
          state,
          playbackRate: player.getPlaybackRate() || 1,
        });
        if (cancelled) return;
        allowedRef.current = result.completed
          ? (result.durationSeconds ?? result.allowedPositionSeconds)
          : result.allowedPositionSeconds;
        setFrontier(allowedRef.current);
        const next: VideoWatchSummary = {
          durationSeconds: result.durationSeconds,
          lastPositionSeconds: result.lastPositionSeconds,
          furthestWatchedSeconds: result.furthestWatchedSeconds,
          watchedSeconds: result.watchedSeconds,
          percentWatched: result.percentWatched,
          completedAt: result.completedAt,
        };
        setWatch(next);
        onProgress?.(next, result.completed);
        if (result.completed) setNote('This lesson is complete. You can rewatch it freely.');
        else if (result.jumpRejected) {
          player.seekTo(result.allowedPositionSeconds, true);
          setCurrentTime(result.allowedPositionSeconds);
          setNote('Skipping ahead is not counted. Continue from where you left off.');
        } else if (result.rateRejected) {
          player.setPlaybackRate(1);
          setNote('This lesson must be watched at normal speed.');
        }
        setError('');
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Watch progress could not be saved.');
      }
    }

    function enforceRules(player: YouTubePlayer) {
      if (!isPlayerApiReady(player)) return;
      if (player.getPlaybackRate() !== 1) player.setPlaybackRate(1);
      const current = player.getCurrentTime() || 0;
      if (current > 0.35) lastKnownTimeRef.current = current;
      setCurrentTime(current);
      if (watchRef.current?.completedAt) return;
      if (current > allowedRef.current + 1.4) {
        player.seekTo(allowedRef.current, true);
        setCurrentTime(allowedRef.current);
        setNote('Skipping ahead is not counted. Continue from where you left off.');
      } else if (player.getPlayerState() === 1) {
        allowedRef.current = Math.max(allowedRef.current, current);
        setFrontier(allowedRef.current);
      }
    }

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled) return;
        playerRef.current = new YT.Player(mount, {
          events: {
            onReady: (event) => {
              if (cancelled) return;
              const player = event.target;
              const iframe = player.getIframe?.() ?? mount;
              applyYoutubeEmbedLock(iframe);
              if (!isPlayerApiReady(player)) return;
              player.setPlaybackRate(1);
              if (startAt > 0) player.seekTo(startAt, true);
              setReady(true);
              void sendHeartbeat(player, true);
              if (tick) window.clearInterval(tick);
              tick = window.setInterval(() => {
                const current = playerRef.current;
                if (!isPlayerApiReady(current)) return;
                enforceRules(current);
                void sendHeartbeat(current);
              }, 1000);
            },
            onStateChange: (event) => {
              if (!isPlayerApiReady(event.target)) return;
              if (event.data === 1) event.target.setPlaybackRate(1);
              setPlaying(event.data === 1);
              void sendHeartbeat(event.target, true);
            },
            onPlaybackRateChange: (event) => {
              if (!isPlayerApiReady(event.target)) return;
              if (event.data !== 1) event.target.setPlaybackRate(1);
            },
            onError: () => setError('This YouTube lesson could not be played. Ask your lecturer to check that embedding is allowed.'),
          },
        });
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'The YouTube player could not be loaded.');
      });

    function onHidden() {
      const player = playerRef.current;
      if (document.hidden && isPlayerApiReady(player)) player.pauseVideo();
    }
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('blur', onHidden);

    return () => {
      cancelled = true;
      if (tick) window.clearInterval(tick);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('blur', onHidden);
      const player = playerRef.current;
      if (player) {
        if (isPlayerApiReady(player)) {
          const playerTime = player.getCurrentTime() || 0;
          const closeTime = playerTime > 0.35 || lastKnownTimeRef.current <= 0.35 ? playerTime : lastKnownTimeRef.current;
          void sendHeartbeat(player, true, closeTime);
        } else if (lastKnownTimeRef.current > 0) {
          void reportWatchProgress(materialId, {
            currentTime: lastKnownTimeRef.current,
            duration: watchRef.current?.durationSeconds ?? initialWatch?.durationSeconds ?? null,
            state: 'PAUSED',
            playbackRate: 1,
          }).catch(() => undefined);
        }
        try {
          player.destroy();
        } catch {
          // The iframe may already be gone during navigation or Fast Refresh.
        }
      }
      playerRef.current = null;
      setPlaying(false);
      setReady(false);
    };
    // The player is created once per material; progress callbacks stay in refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [materialId, videoId]);

  const duration = watch?.durationSeconds ?? initialWatch?.durationSeconds ?? null;
  const watched = watch?.watchedSeconds ?? initialWatch?.watchedSeconds ?? 0;
  const percent = watch?.percentWatched ?? initialWatch?.percentWatched ?? 0;

  function togglePlayback() {
    const player = playerRef.current;
    if (!isPlayerApiReady(player)) return;
    if (player.getPlayerState() === 1) player.pauseVideo();
    else player.playVideo();
  }

  function seekWithinProgress(seconds: number, warnIfClamped = false) {
    const player = playerRef.current;
    if (!isPlayerApiReady(player)) return;
    const durationSeconds = player.getDuration() || duration || 0;
    const completed = Boolean(watchRef.current?.completedAt);
    const frontier = completed ? durationSeconds : Math.min(durationSeconds || allowedRef.current, allowedRef.current);
    const next = Math.max(0, Math.min(seconds, frontier || 0));
    player.seekTo(next, true);
    lastKnownTimeRef.current = next;
    setCurrentTime(next);
    if (warnIfClamped && !completed && seconds > next + 0.4) {
      setNote('Skipping ahead is not counted. Continue from where you left off.');
    }
  }

  const sliderMax = Math.max(duration ?? 0, currentTime, 0);
  const sliderValue = Math.min(currentTime, sliderMax || 0);

  return (
    <div className="yt-lesson">
      <div className="yt-player" ref={hostRef} aria-label={title} />
      <div className="yt-controls">
        <button type="button" className="ll-btn" onClick={() => seekWithinProgress(currentTime - 10)} disabled={!ready}>
          <Rewind aria-hidden="true" />
          Rewind 10s
        </button>
        <button type="button" className="ll-btn primary" onClick={togglePlayback} disabled={!ready}>
          {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          {playing ? 'Pause lesson' : 'Play lesson'}
        </button>
        <button type="button" className="ll-btn" onClick={() => seekWithinProgress(currentTime + 10)} disabled={!ready}>
          <FastForward aria-hidden="true" />
          Forward 10s
        </button>
        <span>This lesson stays in HOSOM. YouTube links are turned off.</span>
      </div>
      <label className="yt-seek">
        Lesson position
        <input
          type="range"
          aria-label="Lesson position"
          min={0}
          max={sliderMax || 0}
          step={0.5}
          value={sliderValue}
          disabled={!ready || sliderMax <= 0}
          aria-valuemin={0}
          aria-valuemax={sliderMax || 0}
          aria-valuenow={sliderValue}
          onChange={(event) => seekWithinProgress(Number(event.target.value), true)}
        />
        <small>
          {formatClock(currentTime)} / {formatClock(duration)}
          {watch?.completedAt ? '' : ` · forward limit ${formatClock(frontier)}`}
        </small>
      </label>
      <div className="yt-progress" role="status">
        <div className="yt-progress-label">
          <span>Watched {formatClock(watched)} of {formatClock(duration)}</span>
          <strong>{percent}%</strong>
        </div>
        <div className="ll-progress" role="progressbar" aria-label={`${title} watch progress`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: `${percent}%` }} />
        </div>
        <p className="yt-note">{note}</p>
        {error && <p className="yt-note error">{error}</p>}
      </div>
    </div>
  );
}
