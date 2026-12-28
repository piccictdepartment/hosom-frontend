const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

function hostOf(url: URL) {
  return url.hostname.toLowerCase();
}

function idFromPath(pathname: string, prefix: string) {
  if (!pathname.startsWith(prefix)) return null;
  const id = pathname.slice(prefix.length).split('/')[0] ?? '';
  return VIDEO_ID.test(id) ? id : null;
}

export function looksLikeYouTubeUrl(value: string | null | undefined) {
  if (!value) return false;
  try {
    return YOUTUBE_HOSTS.has(hostOf(new URL(value)));
  } catch {
    return false;
  }
}

export function parseYouTubeVideoId(value: string | null | undefined): string | null {
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (!YOUTUBE_HOSTS.has(hostOf(url))) return null;

  const fromQuery = url.searchParams.get('v');
  if (fromQuery && VIDEO_ID.test(fromQuery)) return fromQuery;

  if (hostOf(url) === 'youtu.be' || hostOf(url) === 'www.youtu.be') {
    const id = url.pathname.replace(/^\//, '').split('/')[0] ?? '';
    return VIDEO_ID.test(id) ? id : null;
  }

  return (
    idFromPath(url.pathname, '/embed/') ||
    idFromPath(url.pathname, '/shorts/') ||
    idFromPath(url.pathname, '/live/') ||
    idFromPath(url.pathname, '/v/')
  );
}

export function youtubeWatchUrl(videoId: string) {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

/**
 * Keep the YouTube player inside HOSOM. Scripts and same-origin are required for
 * playback; popups and top-level navigation are omitted so Watch on YouTube,
 * the video title and the YouTube logo cannot leave the learning space.
 */
export const YOUTUBE_EMBED_SANDBOX = 'allow-scripts allow-same-origin allow-presentation';
export const YOUTUBE_EMBED_ALLOW = 'accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture';

export function youtubeEmbedUrl(
  videoId: string,
  options: { start?: number; origin?: string; controls?: boolean } = {},
) {
  const params = new URLSearchParams({
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
    enablejsapi: '1',
    iv_load_policy: '3',
    fs: '0',
    controls: options.controls === false ? '0' : '1',
  });
  if (options.start && options.start > 0) params.set('start', String(Math.floor(options.start)));
  if (options.origin) params.set('origin', options.origin);
  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
}

export function applyYoutubeEmbedLock(iframe: HTMLIFrameElement) {
  iframe.setAttribute('sandbox', YOUTUBE_EMBED_SANDBOX);
  iframe.setAttribute('allow', YOUTUBE_EMBED_ALLOW);
  iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
  iframe.removeAttribute('allowfullscreen');
}

export function youtubeThumbnailUrl(videoId: string) {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}
