'use client';

import { useEffect, useState } from 'react';
import { listKeptDocuments, type KeptDocument } from '@/lib/records-api';
import { RecordDocumentAction } from './record-document-action';

export function AdministrationDocuments() {
  const [documents, setDocuments] = useState<KeptDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    listKeptDocuments().then((items) => { if (active) setDocuments(items); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'Failed to load documents'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <main className="connected-workspace">
      <header className="connected-heading"><div><p className="eyebrow">ADMINISTRATION</p><h1>Documents</h1><p>Documents you chose to keep from administrative records.</p></div></header>
      <section className="connected-panel">
        <div className="connected-panel-heading"><div><h2>Kept documents</h2><span>{documents.length} document{documents.length === 1 ? '' : 's'}</span></div></div>
        {error && <div className="connected-error" role="alert">{error}</div>}
        {loading ? <p className="connected-empty">Loading documents…</p> : documents.length === 0 ? <p className="connected-empty">{error ? 'Documents could not be loaded.' : 'No documents have been kept yet.'}</p> : (
          <div className="archive-list">{documents.map((doc) => (
            <article className="archive-row" key={doc.id}>
              <span className="archive-file-mark" aria-hidden="true">DOC</span>
              <span className="archive-row-main"><RecordDocumentAction document={doc} onError={setError} /><small>Record: {doc.record?.title ?? doc.sourceTitle ?? 'Deleted record'}</small></span>
              <time>{new Date(doc.keptAt).toLocaleDateString()}</time>
            </article>
          ))}</div>
        )}
      </section>
    </main>
  );
}
