/**
 * Upload progress for the whole app.
 *
 * `uploadFetch` is a drop-in replacement for `fetch` when the body is FormData. It sends the request
 * with XMLHttpRequest (fetch cannot report upload progress) and records every request that carries
 * files in a small store, which the floating <UploadTray /> shows.
 *
 * Stages: "uploading" while the browser sends bytes, "processing" once every byte has left the
 * browser and the server is storing the file, then "done", "error" or "cancelled".
 */

/** Largest single file the backend accepts (keep in step with UPLOAD_MAX_FILE_SIZE_BYTES on the server). */
export const MAX_UPLOAD_BYTES = (Number(process.env.NEXT_PUBLIC_UPLOAD_MAX_MB) || 50) * 1024 * 1024;

export function formatBytes(value: number) {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(value < 10 * 1024 ? 1 : 0)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export type UploadStatus = 'uploading' | 'processing' | 'done' | 'error' | 'cancelled';

export interface UploadFile {
  name: string;
  size: number;
  type: string;
}

export interface UploadJob {
  id: string;
  label: string;
  files: UploadFile[];
  total: number;
  loaded: number;
  /** Bytes per second, smoothed. */
  speed: number;
  status: UploadStatus;
  error: string | null;
  startedAt: number;
  finishedAt: number | null;
}

type Listener = () => void;

const DONE_TTL_MS = 6_000;
const EMPTY: UploadJob[] = [];

let jobs: UploadJob[] = EMPTY;
const listeners = new Set<Listener>();
const aborters = new Map<string, () => void>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function emit() {
  listeners.forEach((listener) => listener());
}

function patch(id: string, change: Partial<UploadJob>) {
  jobs = jobs.map((job) => (job.id === id ? { ...job, ...change } : job));
  emit();
}

function scheduleDismiss(id: string) {
  clearTimeout(timers.get(id));
  timers.set(
    id,
    setTimeout(() => dismissUpload(id), DONE_TTL_MS),
  );
}

export const uploadStore = {
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getSnapshot: () => jobs,
  getServerSnapshot: () => EMPTY,
};

export function dismissUpload(id: string) {
  clearTimeout(timers.get(id));
  timers.delete(id);
  aborters.delete(id);
  jobs = jobs.filter((job) => job.id !== id);
  emit();
}

export function cancelUpload(id: string) {
  aborters.get(id)?.();
}

/** Keeps finished uploads on screen (used while the pointer is over the tray). */
export function holdFinishedUploads(hold: boolean) {
  for (const job of jobs) {
    if (job.status !== 'done') continue;
    if (hold) clearTimeout(timers.get(job.id));
    else scheduleDismiss(job.id);
  }
}

export const isUploadActive = (job: UploadJob) => job.status === 'uploading' || job.status === 'processing';

function filesIn(body: FormData): UploadFile[] {
  const files: UploadFile[] = [];
  body.forEach((value) => {
    if (typeof File !== 'undefined' && value instanceof File && value.size > 0) {
      files.push({ name: value.name || 'file', size: value.size, type: value.type });
    }
  });
  return files;
}

function parseHeaders(raw: string) {
  const headers = new Headers();
  raw
    .trim()
    .split(/[\r\n]+/)
    .forEach((line) => {
      const at = line.indexOf(':');
      if (at > 0) headers.append(line.slice(0, at).trim(), line.slice(at + 1).trim());
    });
  return headers;
}

function errorFrom(text: string, status: number) {
  try {
    const json = JSON.parse(text) as { error?: { message?: string } };
    if (json?.error?.message) return json.error.message;
  } catch {
    // not JSON
  }
  return `Upload failed (${status})`;
}

let counter = 0;

/**
 * Sends a multipart request like `fetch`, reporting progress to the upload tray when it carries files.
 * Resolves with a real `Response`; rejects with a TypeError on network failure or an AbortError when
 * the user cancels.
 */
export function uploadFetch(
  url: string,
  init: { method?: string; headers?: Record<string, string>; body: FormData; label?: string },
): Promise<Response> {
  const files = filesIn(init.body);
  const tracked = files.length > 0;
  const id = `up-${Date.now().toString(36)}-${(counter += 1)}`;
  const total = files.reduce((sum, file) => sum + file.size, 0);

  return new Promise<Response>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(init.method ?? 'POST', url);
    Object.entries(init.headers ?? {}).forEach(([key, value]) => xhr.setRequestHeader(key, value));

    if (tracked) {
      const label = init.label ?? (files.length === 1 ? files[0]!.name : `${files.length} files`);
      jobs = [
        ...jobs,
        { id, label, files, total, loaded: 0, speed: 0, status: 'uploading', error: null, startedAt: Date.now(), finishedAt: null },
      ];
      aborters.set(id, () => xhr.abort());
      emit();

      let lastTime = Date.now();
      let lastLoaded = 0;
      xhr.upload.onprogress = (event) => {
        const now = Date.now();
        const elapsed = (now - lastTime) / 1000;
        const job = jobs.find((item) => item.id === id);
        if (!job) return;
        // The request body is a little larger than the files (form fields, boundaries); scale to the file bytes.
        const loaded = event.lengthComputable && event.total ? Math.round((event.loaded / event.total) * total) : event.loaded;
        let speed = job.speed;
        if (elapsed >= 0.25) {
          const instant = Math.max(0, loaded - lastLoaded) / elapsed;
          speed = speed ? speed * 0.6 + instant * 0.4 : instant;
          lastTime = now;
          lastLoaded = loaded;
        }
        patch(id, { loaded: Math.min(loaded, total), speed });
      };
      xhr.upload.onload = () => patch(id, { loaded: total, status: 'processing' });
    }

    xhr.onload = () => {
      const text = xhr.responseText;
      const noBody = xhr.status === 204 || xhr.status === 205 || xhr.status === 304;
      if (tracked) {
        const ok = xhr.status >= 200 && xhr.status < 300;
        patch(id, { status: ok ? 'done' : 'error', loaded: ok ? total : jobs.find((job) => job.id === id)?.loaded ?? 0, error: ok ? null : errorFrom(text, xhr.status), finishedAt: Date.now() });
        aborters.delete(id);
        if (ok) scheduleDismiss(id);
      }
      resolve(new Response(noBody ? null : text, { status: xhr.status || 500, statusText: xhr.statusText, headers: parseHeaders(xhr.getAllResponseHeaders()) }));
    };
    xhr.onerror = () => {
      if (tracked) {
        patch(id, { status: 'error', error: 'Connection lost before the upload finished.', finishedAt: Date.now() });
        aborters.delete(id);
      }
      reject(new TypeError('Failed to fetch'));
    };
    xhr.onabort = () => {
      if (tracked) {
        patch(id, { status: 'cancelled', error: null, finishedAt: Date.now() });
        aborters.delete(id);
        scheduleDismiss(id);
      }
      reject(new DOMException('The upload was cancelled.', 'AbortError'));
    };

    xhr.send(init.body);
  });
}
