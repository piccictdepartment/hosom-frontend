'use client';

import { useId, useRef, useState, useSyncExternalStore, type DragEvent } from 'react';
import { MAX_UPLOAD_BYTES, formatBytes, isUploadActive, uploadStore, type UploadJob } from '@/lib/upload-tracker';
import './upload-tray.css';

const KINDS: [RegExp, string, string][] = [
  [/\.pdf$/i, 'PDF', 'pdf'],
  [/\.(docx?|odt|rtf|txt)$/i, 'DOC', 'doc'],
  [/\.(xlsx?|csv|ods)$/i, 'XLS', 'xls'],
  [/\.(pptx?|odp)$/i, 'PPT', 'ppt'],
  [/\.(png|jpe?g|webp|gif|svg)$/i, 'IMG', 'img'],
  [/\.(mp4|mov|webm|mkv)$/i, 'VID', 'vid'],
  [/\.(mp3|wav|m4a|ogg)$/i, 'AUD', 'aud'],
];

export function fileKind(name: string): [string, string] {
  const found = KINDS.find(([pattern]) => pattern.test(name));
  return found ? [found[1], found[2]] : ['FILE', 'file'];
}

function acceptsFile(file: File, accept?: string) {
  if (!accept) return true;
  const name = file.name.toLowerCase();
  return accept
    .split(',')
    .map((rule) => rule.trim().toLowerCase())
    .some((rule) => (rule.startsWith('.') ? name.endsWith(rule) : rule.endsWith('/*') ? file.type.startsWith(rule.slice(0, -1)) : file.type === rule));
}

/** The upload in the tracker that is sending this exact file, if any. */
function useJobFor(file: File | null): UploadJob | null {
  const jobs = useSyncExternalStore(uploadStore.subscribe, uploadStore.getSnapshot, uploadStore.getServerSnapshot);
  if (!file) return null;
  for (let index = jobs.length - 1; index >= 0; index -= 1) {
    const job = jobs[index]!;
    if (job.files.some((item) => item.name === file.name && item.size === file.size)) return job;
  }
  return null;
}

/**
 * A drag-and-drop file field that turns into a live progress bar while its file uploads.
 * The parent keeps the chosen file and sends it as usual; progress comes from the shared upload tracker.
 */
export function FileDrop({
  label,
  hint,
  accept,
  file,
  onFile,
  currentName,
  maxBytes = MAX_UPLOAD_BYTES,
  disabled,
}: {
  label: string;
  hint: string;
  accept?: string;
  file: File | null;
  onFile: (file: File | null) => void;
  /** Name of the file already stored, shown until a new one is picked. */
  currentName?: string | null;
  maxBytes?: number;
  disabled?: boolean;
}) {
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState('');
  const job = useJobFor(file);
  const uploading = job ? isUploadActive(job) : false;

  function pick(next: File | null) {
    setProblem('');
    if (next && !acceptsFile(next, accept)) {
      setProblem(`“${next.name}” is not an accepted file type.`);
      return;
    }
    if (next && next.size > maxBytes) {
      setProblem(`“${next.name}” is ${formatBytes(next.size)}. The largest file you can upload is ${formatBytes(maxBytes)}.`);
      return;
    }
    onFile(next);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setOver(false);
    if (disabled || uploading) return;
    pick(event.dataTransfer.files?.[0] ?? null);
  }

  const percent = job?.total ? Math.round((job.loaded / job.total) * 100) : 0;
  const [badge, kind] = fileKind(file?.name ?? currentName ?? '');

  let status = '';
  if (job?.status === 'uploading') {
    const left = job.speed ? Math.max(1, Math.round((job.total - job.loaded) / job.speed)) : null;
    status = [`${formatBytes(job.loaded)} of ${formatBytes(job.total)}`, job.speed ? `${formatBytes(job.speed)}/s` : '', left ? `${left}s left` : '']
      .filter(Boolean)
      .join(' · ');
  } else if (job?.status === 'processing') status = 'Saving to secure cloud storage…';
  else if (job?.status === 'done') status = 'Uploaded ✓';
  else if (job?.status === 'error') status = job.error ?? 'Upload failed';
  else if (job?.status === 'cancelled') status = 'Upload cancelled';

  return (
    <div
      className={`fd${over ? ' over' : ''}${file ? ' chosen' : ''}${job ? ` ${job.status}` : ''}${problem ? ' problem' : ''}`}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled && !uploading) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
    >
      <input
        ref={input}
        id={inputId}
        className="fd-input"
        type="file"
        accept={accept}
        disabled={disabled || uploading}
        onChange={(event) => {
          pick(event.target.files?.[0] ?? null);
          event.target.value = '';
        }}
      />
      {file ? (
        <div className="fd-file">
          <span className={`ut-kind ${job?.status === 'done' ? 'done' : kind}`} aria-hidden="true">
            {job?.status === 'done' ? '✓' : badge}
          </span>
          <div className="fd-meta">
            <div className="fd-line">
              <strong title={file.name}>{file.name}</strong>
              <span>{job ? (job.status === 'uploading' ? `${percent}%` : job.status === 'done' ? 'Done' : '') : formatBytes(file.size)}</span>
            </div>
            {job ? (
              <>
                <div
                  className={`ut-bar ${job.status}`}
                  role="progressbar"
                  aria-label={`Uploading ${file.name}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={job.status === 'processing' ? undefined : percent}
                >
                  <span style={{ width: `${job.status === 'uploading' ? percent : 100}%` }} />
                </div>
                <small aria-live="polite">{status}</small>
              </>
            ) : (
              <small>Ready to upload when you save · {label}</small>
            )}
          </div>
          {!uploading && job?.status !== 'done' && (
            <button type="button" className="fd-remove" aria-label={`Remove ${file.name}`} onClick={() => pick(null)} disabled={disabled}>
              ✕
            </button>
          )}
        </div>
      ) : (
        <label htmlFor={inputId} className="fd-empty">
          <span className="fd-cloud" aria-hidden="true">
            ⇪
          </span>
          <span>
            <strong>{currentName ? 'Replace the file' : label}</strong>
            <small>
              Drag a file here or <u>browse</u>
            </small>
          </span>
          <em>{currentName ? `Current: ${currentName}` : `${hint} · up to ${formatBytes(maxBytes)}`}</em>
        </label>
      )}
      {problem && (
        <p className="fd-problem" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}
