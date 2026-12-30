'use client';

import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { PdfViewer } from '@/components/learning/pdf-viewer';
import { RecordDocxViewer } from './record-docx-viewer';
import '@/components/learning/learning-live.css';
import { downloadRecordDocument, type RecordDocumentItem } from '@/lib/records-api';

export function RecordDocumentAction({ document: doc, onError }: { document: RecordDocumentItem; onError: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  const isPdf = doc.mimeType === 'application/pdf' || doc.originalName.toLowerCase().endsWith('.pdf');
  const isDocx = doc.mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' && doc.originalName.toLowerCase().endsWith('.docx');

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  function download() {
    void downloadRecordDocument(doc).catch((err: unknown) => onError(err instanceof Error ? err.message : 'Failed to download document'));
  }

  return <>
    <button type="button" className="inline-flex items-center gap-1.5 text-left text-xs text-primary hover:underline" onClick={() => isPdf || isDocx ? setOpen(true) : download()}>{doc.originalName}</button>
    {open && isDocx && <RecordDocxViewer doc={doc} onClose={() => setOpen(false)} />}
    {open && isPdf && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <div role="dialog" aria-modal="true" aria-label={doc.originalName} className="flex max-h-[95vh] w-full max-w-5xl flex-col overflow-auto rounded-lg bg-background p-4 shadow-lg">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">{doc.originalName}</h2><div className="flex gap-2"><button type="button" className="ll-btn" onClick={download}><Download size={16} aria-hidden="true" /> Download</button><button type="button" className="ll-btn" onClick={() => setOpen(false)}><X size={16} aria-hidden="true" /> Close</button></div></div>
        <PdfViewer url={doc.fileUrl} title={doc.originalName} />
      </div>
    </div>}
  </>;
}
