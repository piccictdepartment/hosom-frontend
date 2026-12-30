'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import { fetchProtectedBlob } from '@/lib/learning-api';
import { listRecordDocumentVersions, type RecordDocumentItem, type RecordDocumentVersion } from '@/lib/records-api';

export function RecordDocxViewer({ doc, onClose }: {
  doc: RecordDocumentItem;
  onClose: () => void;
}) {
  const previewRef = useRef<HTMLDivElement>(null);
  const [versions, setVersions] = useState<RecordDocumentVersion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [file, history] = await Promise.all([fetchProtectedBlob(doc.fileUrl), listRecordDocumentVersions(doc.id)]);
        if (!active) return;
        setVersions(history);
        const preview = previewRef.current;
        if (preview) {
          preview.replaceChildren();
          const { renderAsync } = await import('docx-preview');
          if (active) await renderAsync(file, preview, undefined, { renderHeaders: true, renderFooters: true });
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to open DOCX');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [doc.fileUrl, doc.id]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function download(url: string, name: string) {
    try {
      const file = await fetchProtectedBlob(url, true);
      const objectUrl = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Download failed');
    }
  }

  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div role="dialog" aria-modal="true" aria-label={doc.originalName} className="flex max-h-[95vh] w-full max-w-6xl flex-col overflow-hidden rounded-lg bg-background shadow-lg">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <div><h2 className="font-semibold">{doc.originalName}</h2><p className="text-xs text-muted-foreground">DOCX document</p></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="ll-btn" onClick={() => void download(doc.fileUrl, doc.originalName)}><Download size={16} /> Download</button>
          <button type="button" className="ll-btn" onClick={onClose}><X size={16} /> Close</button>
        </div>
      </header>
      {error && <p className="m-4 text-sm text-destructive" role="alert">{error}</p>}
      {loading && <p className="p-4 text-sm">Opening document…</p>}
      <div className="min-h-0 flex-1 overflow-auto bg-muted/30 p-4"><div ref={previewRef} /></div>
      {versions.length > 0 && <details className="border-t p-4 text-sm"><summary className="cursor-pointer">Previous versions ({versions.length})</summary><div className="mt-2 max-h-32 space-y-2 overflow-auto">{versions.map((version, index) => <div key={version.id} className="flex items-center justify-between gap-2"><span>{new Date(version.createdAt).toLocaleString()} · {Math.round(version.sizeBytes / 1024)} KB</span><button type="button" className="text-primary hover:underline" onClick={() => void download(version.fileUrl, `${doc.originalName.replace(/\.docx$/i, '')}-version-${versions.length - index}.docx`)}>Download</button></div>)}</div></details>}
    </div>
  </div>;
}
