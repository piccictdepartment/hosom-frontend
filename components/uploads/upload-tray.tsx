'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import {
  cancelUpload,
  dismissUpload,
  formatBytes,
  holdFinishedUploads,
  isUploadActive,
  uploadStore,
  type UploadJob,
} from '@/lib/upload-tracker';
import './upload-tray.css';

const bytes = formatBytes;

function timeLeft(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))}s left`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m ${String(Math.round(seconds % 60)).padStart(2, '0')}s left`;
}

const KINDS: [RegExp, string, string][] = [
  [/\.pdf$/i, 'PDF', 'pdf'],
  [/\.(docx?|odt|rtf)$/i, 'DOC', 'doc'],
  [/\.(xlsx?|csv|ods)$/i, 'XLS', 'xls'],
  [/\.(pptx?|odp)$/i, 'PPT', 'ppt'],
  [/\.(png|jpe?g|webp|gif|svg)$/i, 'IMG', 'img'],
  [/\.(mp4|mov|webm|mkv)$/i, 'VID', 'vid'],
  [/\.(mp3|wav|m4a|ogg)$/i, 'AUD', 'aud'],
  [/\.(zip|rar|7z)$/i, 'ZIP', 'zip'],
];

function kindOf(name: string): [string, string] {
  const found = KINDS.find(([pattern]) => pattern.test(name));
  return found ? [found[1], found[2]] : ['FILE', 'file'];
}

const percentOf = (job: UploadJob) => (job.total ? Math.round((job.loaded / job.total) * 100) : 0);

function UploadRow({ job }: { job: UploadJob }) {
  const [label, kind] = kindOf(job.files[0]?.name ?? job.label);
  const percent = percentOf(job);
  const active = isUploadActive(job);
  let detail = '';
  if (job.status === 'uploading') {
    const left = job.speed ? timeLeft((job.total - job.loaded) / job.speed) : '';
    detail = [`${bytes(job.loaded)} of ${bytes(job.total)}`, job.speed ? `${bytes(job.speed)}/s` : '', left].filter(Boolean).join(' · ');
  } else if (job.status === 'processing') detail = 'Saving to secure storage…';
  else if (job.status === 'done') detail = `${bytes(job.total)} · uploaded in ${Math.max(1, Math.round(((job.finishedAt ?? job.startedAt) - job.startedAt) / 1000))}s`;
  else if (job.status === 'cancelled') detail = 'Cancelled';
  else detail = job.error ?? 'Upload failed';

  return (
    <li className={`ut-row ${job.status}`}>
      <span className={`ut-kind ${kind}`} aria-hidden="true">
        {job.status === 'done' ? '✓' : job.status === 'error' ? '!' : label}
      </span>
      <div className="ut-info">
        <div className="ut-line">
          <strong title={job.files.map((file) => file.name).join(', ')}>{job.label}</strong>
          <span className="ut-percent">{job.status === 'uploading' ? `${percent}%` : job.status === 'done' ? 'Done' : job.status === 'error' ? 'Failed' : ''}</span>
        </div>
        <div
          className={`ut-bar ${job.status}`}
          role="progressbar"
          aria-label={`Uploading ${job.label}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={job.status === 'processing' ? undefined : percent}
        >
          <span style={{ width: `${job.status === 'processing' || job.status === 'done' ? 100 : percent}%` }} />
        </div>
        <small className="ut-detail">{detail}</small>
      </div>
      {active ? (
        <button type="button" className="ut-icon" aria-label={`Cancel upload of ${job.label}`} title="Cancel" onClick={() => cancelUpload(job.id)}>
          ✕
        </button>
      ) : (
        <button type="button" className="ut-icon" aria-label={`Dismiss ${job.label}`} title="Dismiss" onClick={() => dismissUpload(job.id)}>
          ✕
        </button>
      )}
    </li>
  );
}

/** Floating tray that shows every file upload in the app, wherever it was started. */
export function UploadTray() {
  const pathname = usePathname();
  const jobs = useSyncExternalStore(uploadStore.subscribe, uploadStore.getSnapshot, uploadStore.getServerSnapshot);
  const [collapsed, setCollapsed] = useState(false);
  const active = jobs.filter(isUploadActive);
  const busy = active.length > 0;
  const sittingLock = Boolean(pathname?.includes('/quizzes-and-exams/sit/') || pathname?.includes('/quizzes-and-exams/begin/'));

  // Warn before leaving the page while a file is still on its way.
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);

  if (sittingLock || !jobs.length) return null;

  const total = active.reduce((sum, job) => sum + job.total, 0);
  const loaded = active.reduce((sum, job) => sum + job.loaded, 0);
  const overall = total ? Math.round((loaded / total) * 100) : 100;
  const failed = jobs.filter((job) => job.status === 'error').length;
  const title = busy
    ? `Uploading ${active.length === 1 ? '1 file' : `${active.length} files`}`
    : failed
      ? `${failed} upload${failed === 1 ? '' : 's'} failed`
      : 'Uploads complete';

  return (
    <>
      {busy && (
        <div className="ut-topline" aria-hidden="true">
          <span style={{ width: `${Math.max(4, overall)}%` }} />
        </div>
      )}
      <section
        className={`ut-tray${collapsed ? ' collapsed' : ''}${failed && !busy ? ' failed' : ''}`}
        aria-label="File uploads"
        onMouseEnter={() => holdFinishedUploads(true)}
        onMouseLeave={() => holdFinishedUploads(false)}
      >
        <header>
          <span
            className={`ut-ring${busy ? '' : failed ? ' failed' : ' done'}`}
            style={{ '--ut-p': `${busy ? overall : 100}` } as React.CSSProperties}
            aria-hidden="true"
          >
            <b>{busy ? `${overall}` : failed ? '!' : '✓'}</b>
          </span>
          <div className="ut-head" role="status" aria-live="polite">
            <strong>{title}</strong>
            <small>{busy ? `${bytes(loaded)} of ${bytes(total)}` : failed ? 'See the details below' : 'Your files are safely stored'}</small>
          </div>
          <button type="button" className="ut-icon" aria-expanded={!collapsed} aria-label={collapsed ? 'Show uploads' : 'Hide uploads'} onClick={() => setCollapsed((value) => !value)}>
            {collapsed ? '▴' : '▾'}
          </button>
        </header>
        {!collapsed && (
          <ul className="ut-list">
            {jobs.map((job) => (
              <UploadRow key={job.id} job={job} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
