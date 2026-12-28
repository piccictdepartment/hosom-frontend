'use client';

import { useEffect, useRef, useState } from 'react';
import { fetchProtectedFile, isStoredFile, materialThumbnailUrl, type Material } from '@/lib/learning-api';
import { formatDuration, previewKind } from '@/lib/thumbnails';
import { youtubeThumbnailUrl } from '@/lib/youtube';
import { PdfViewer } from './pdf-viewer';

type ThumbMaterial = Pick<Material, 'id' | 'type' | 'title' | 'url' | 'fileName' | 'mimeType'> & {
  thumbnailKey?: string | null;
  durationSeconds?: number | null;
  pageCount?: number | null;
  youtubeVideoId?: string | null;
};

// Preview images are small and reused across tabs, so object URLs are kept for the session.
const loaded = new Map<string, string>();
const loading = new Map<string, Promise<string>>();

function loadImage(url: string) {
  let pending = loading.get(url);
  if (!pending) {
    pending = fetchProtectedFile(url).then((objectUrl) => {
      loaded.set(url, objectUrl);
      return objectUrl;
    });
    pending.catch(() => loading.delete(url));
    loading.set(url, pending);
  }
  return pending;
}

/** Loads a protected image once the element scrolls near the viewport. */
function useProtectedImage(url: string | null) {
  const ref = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [result, setResult] = useState<{ url: string; src: string | null } | null>(null);

  useEffect(() => {
    const node = ref.current;
    if (!url || !node || visible) return;
    if (typeof IntersectionObserver === 'undefined') {
      const timer = window.setTimeout(() => setVisible(true), 0);
      return () => window.clearTimeout(timer);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [url, visible]);

  useEffect(() => {
    if (!url || !visible || loaded.has(url)) return;
    let alive = true;
    loadImage(url).then(
      (src) => alive && setResult({ url, src }),
      () => alive && setResult({ url, src: null }),
    );
    return () => {
      alive = false;
    };
  }, [url, visible]);

  const src = url ? (loaded.get(url) ?? (result?.url === url ? result.src : undefined)) : null;
  return { ref, src, failed: Boolean(url && result?.url === url && result.src === null) };
}

function kindOf(material: ThumbMaterial) {
  if (material.durationSeconds || material.type === 'VIDEO_LECTURE' || material.type === 'RECORDED_CLASS') {
    return previewKind({ name: material.fileName, type: material.mimeType }) ?? 'video';
  }
  return previewKind({ name: material.fileName, type: material.mimeType });
}

const FALLBACK_ICON: Record<string, string> = {
  VIDEO_LECTURE: '▶',
  RECORDED_CLASS: '▶',
  AUDIO_RESOURCE: '♫',
  ONLINE_RESOURCE: '↗',
  LESSON: '▤',
};

function Badges({ material, kind }: { material: ThumbMaterial; kind: ReturnType<typeof kindOf> }) {
  const duration = formatDuration(material.durationSeconds);
  return (
    <>
      {kind === 'video' && (
        <span className="mt-play" aria-hidden="true">
          ▶
        </span>
      )}
      {kind === 'video' && duration && <span className="mt-badge">{duration}</span>}
      {kind === 'pdf' && (
        <span className="mt-badge pdf">
          PDF{material.pageCount ? ` · ${material.pageCount} ${material.pageCount === 1 ? 'page' : 'pages'}` : ''}
        </span>
      )}
    </>
  );
}

/** A 16:9 preview tile for a material: the stored preview image, or a tinted placeholder. */
export function MaterialThumb({
  material,
  size = 'small',
  done = false,
  onClick,
}: {
  material: ThumbMaterial;
  size?: 'small' | 'large';
  done?: boolean;
  onClick?: () => void;
}) {
  const url = material.youtubeVideoId ? null : materialThumbnailUrl(material);
  const { ref, src: storedSrc, failed } = useProtectedImage(url);
  const src = material.youtubeVideoId ? youtubeThumbnailUrl(material.youtubeVideoId) : storedSrc;
  const kind = kindOf(material);
  const className = `mt mt-${size}${kind ? ` mt-${kind}` : ''}${done ? ' mt-done' : ''}${src ? ' mt-ready' : ''}`;
  const content = (
    <>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- a local object URL or YouTube preview, not an optimisable asset
        <img src={src} alt="" draggable={false} />
      ) : (
        <span className={`mt-placeholder${url && !failed ? ' loading' : ''}`} aria-hidden="true">
          {kind === 'pdf' ? 'PDF' : (FALLBACK_ICON[material.type] ?? '▧')}
        </span>
      )}
      <Badges material={material} kind={kind} />
      {done && (
        <span className="mt-done-tick" aria-label="Completed">
          ✓
        </span>
      )}
    </>
  );

  return onClick ? (
    <button
      ref={(node) => {
        ref.current = node;
      }}
      type="button"
      className={className}
      onClick={onClick}
      aria-label={`Open ${material.title}`}
    >
      {content}
    </button>
  ) : (
    <span
      ref={(node) => {
        ref.current = node;
      }}
      className={className}
    >
      {content}
    </span>
  );
}

/**
 * The large preview in a material's detail view. Stored videos play right here (fetched with the
 * session token when the student presses play); PDFs open in the in-app page viewer.
 */
export function MaterialPreview({ material, onOpen }: { material: ThumbMaterial; onOpen?: () => void }) {
  const kind = kindOf(material);
  const [video, setVideo] = useState<{ state: 'idle' | 'loading' | 'ready' | 'error'; src?: string; message?: string }>({
    state: 'idle',
  });
  const canPlayHere = kind === 'video' && isStoredFile(material.url);

  useEffect(() => {
    const src = video.src;
    return () => {
      if (src) URL.revokeObjectURL(src);
    };
  }, [video.src]);

  if (material.youtubeVideoId) {
    return (
      <div className="mt-preview">
        <MaterialThumb material={material} size="large" onClick={onOpen} />
      </div>
    );
  }

  if (kind === 'pdf' && material.url) {
    return <PdfViewer url={material.url} title={material.title} />;
  }

  if (!material.thumbnailKey && !canPlayHere) return null;

  if (video.state === 'ready' && video.src) {
    return (
      <div className="mt-player">
        <video src={video.src} controls autoPlay playsInline />
      </div>
    );
  }

  async function play() {
    if (!canPlayHere || !material.url) return onOpen?.();
    setVideo({ state: 'loading' });
    try {
      setVideo({ state: 'ready', src: await fetchProtectedFile(material.url) });
    } catch (error) {
      setVideo({ state: 'error', message: error instanceof Error ? error.message : 'This video could not be loaded.' });
    }
  }

  return (
    <div className="mt-preview">
      <MaterialThumb material={material} size="large" onClick={kind === 'video' ? play : onOpen} />
      {video.state === 'loading' && (
        <span className="mt-preview-note">
          <span className="mt-spinner" aria-hidden="true" /> Loading video…
        </span>
      )}
      {video.state === 'error' && <span className="mt-preview-note error">{video.message}</span>}
      {video.state === 'idle' && kind === 'video' && <span className="mt-preview-note">Press play to watch here</span>}
    </div>
  );
}
