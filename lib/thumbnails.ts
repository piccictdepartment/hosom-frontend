/**
 * Preview images for learning materials, made in the browser from the file itself:
 * a frame from a video, or the first page of a PDF. Returned as a small JPEG plus the
 * video length or the PDF page count, which students see on the thumbnail.
 */

export interface Thumbnail {
  image: Blob;
  durationSeconds: number | null;
  pageCount: number | null;
}

const WIDTH = 640;
const HEIGHT = 360;
const TIMEOUT_MS = 20_000;

export type PreviewKind = 'video' | 'pdf' | null;

export function previewKind(file: { name?: string | null; type?: string | null }): PreviewKind {
  const name = (file.name ?? '').toLowerCase();
  const type = (file.type ?? '').toLowerCase();
  if (type.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/.test(name)) return 'video';
  if (type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  return null;
}

function withTimeout<T>(work: Promise<T>, ms = TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('Preview took too long')), ms);
    work.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        window.clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not encode the preview'))), 'image/jpeg', 0.82),
  );
}

/** Draws `source` to cover a 16:9 canvas (like CSS object-fit: cover). */
function coverCanvas(source: CanvasImageSource, width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#0f172a';
  context.fillRect(0, 0, WIDTH, HEIGHT);
  const scale = Math.max(WIDTH / width, HEIGHT / height);
  const drawWidth = width * scale;
  const drawHeight = height * scale;
  context.drawImage(source, (WIDTH - drawWidth) / 2, (HEIGHT - drawHeight) / 2, drawWidth, drawHeight);
  return canvas;
}

async function videoThumbnail(file: Blob): Promise<Thumbnail> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('This video format cannot be previewed in the browser'));
    });
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    // A frame a little way in avoids black title cards at 0:00.
    const target = duration ? Math.min(Math.max(duration * 0.1, 1), Math.max(0, duration - 0.5)) : 0;
    await new Promise<void>((resolve, reject) => {
      video.onseeked = () => resolve();
      video.onerror = () => reject(new Error('Could not read a frame from this video'));
      video.currentTime = target;
    });
    if (!video.videoWidth || !video.videoHeight) throw new Error('This video has no picture to preview');
    const canvas = coverCanvas(video, video.videoWidth, video.videoHeight);
    return { image: await toJpeg(canvas), durationSeconds: duration ? Math.round(duration) : null, pageCount: null };
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

let pdfWorker: Worker | null = null;

async function pdfThumbnail(file: Blob): Promise<Thumbnail> {
  const pdfjs = await import('pdfjs-dist');
  if (!pdfWorker) {
    pdfWorker = new Worker(new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url), { type: 'module' });
    pdfjs.GlobalWorkerOptions.workerPort = pdfWorker;
  }
  const document_ = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  try {
    const page = await document_.getPage(1);
    const base = page.getViewport({ scale: 1 });
    // Render the top of the first page at a width that fills the 16:9 preview sharply.
    const viewport = page.getViewport({ scale: (WIDTH * 1.5) / base.width });
    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = Math.ceil(viewport.width);
    pageCanvas.height = Math.ceil(viewport.height);
    await page.render({ canvas: pageCanvas, canvasContext: pageCanvas.getContext('2d')!, viewport }).promise;

    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#e2e8f0';
    context.fillRect(0, 0, WIDTH, HEIGHT);
    // Show the page like a sheet of paper: full width with a margin, cropped from the top.
    const margin = 28;
    const sheetWidth = WIDTH - margin * 2;
    const sheetHeight = (pageCanvas.height / pageCanvas.width) * sheetWidth;
    context.shadowColor = 'rgba(15, 23, 42, 0.25)';
    context.shadowBlur = 18;
    context.shadowOffsetY = 6;
    context.fillStyle = '#ffffff';
    context.fillRect(margin, margin, sheetWidth, sheetHeight);
    context.shadowColor = 'transparent';
    context.drawImage(pageCanvas, margin, margin, sheetWidth, sheetHeight);
    return { image: await toJpeg(canvas), durationSeconds: null, pageCount: document_.numPages };
  } finally {
    void document_.destroy();
  }
}

/** Makes a preview for a video or PDF; resolves to null for other files or when the browser cannot read it. */
export async function createThumbnail(file: Blob, name?: string | null): Promise<Thumbnail | null> {
  const kind = previewKind({ name, type: file.type });
  if (!kind || typeof window === 'undefined') return null;
  try {
    return await withTimeout(kind === 'video' ? videoThumbnail(file) : pdfThumbnail(file));
  } catch (error) {
    console.warn('[thumbnails] could not create a preview', error);
    return null;
  }
}

/** "1:04:09", "12:30", "0:45". */
export function formatDuration(seconds: number | null | undefined) {
  if (!seconds || seconds < 0) return '';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
