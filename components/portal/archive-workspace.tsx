'use client';

import { WorkDialog } from './work-dialog';
import { RecordTable, RecordName } from './secretariat-records';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import {
  downloadArchiveDocument,
  listArchive,
  reviewArchiveDocument,
  type ArchiveCategory,
  type ArchiveItem,
} from '@/lib/archive-api';

const categories: { value: ArchiveCategory | ''; label: string }[] = [
  { value: '', label: 'All categories' },
  { value: 'APPLICATION', label: 'Applications & students' },
  { value: 'INSTITUTIONAL', label: 'Institutional records' },
  { value: 'REQUISITION', label: 'Requisitions' },
  { value: 'RECEIPT', label: 'Payment receipts' },
];

function formatBytes(bytes: number) {
  if (!bytes) return '—';
  if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ArchiveWorkspace() {
  const { token, demoMode } = useAuth();
  const [items, setItems] = useState<ArchiveItem[]>([]);
  const [category, setCategory] = useState<ArchiveCategory | ''>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [selected, setSelected] = useState<ArchiveItem | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [error, setError] = useState('');

  const fetchList = useCallback(() => listArchive({
    category: category || undefined,
    search: search.trim() || undefined,
    page,
    limit: 50,
  }), [category, page, search]);

  useEffect(() => {
    if (!token || demoMode) return;
    let active = true;
    fetchList().then((result) => {
      if (!active) return;
      setItems(result.items);
      setTotal(result.pagination.total);
      setTotalPages(result.pagination.totalPages);
      setLoading(false);
    }).catch((reason: unknown) => {
      if (!active) return;
      setError(reason instanceof Error ? reason.message : 'Unable to load the archive.');
      setLoading(false);
    });
    return () => { active = false; };
  }, [demoMode, fetchList, token]);

  async function download(item: ArchiveItem) {
    setDownloading(true);
    setError('');
    try {
      await downloadArchiveDocument(item);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to download this document.');
    } finally {
      setDownloading(false);
    }
  }

  async function review(item: ArchiveItem) {
    setReviewing(true);
    setError('');
    try {
      await reviewArchiveDocument(item);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to preview this document.');
    } finally {
      setReviewing(false);
    }
  }

  return (
    <main className="connected-workspace archive-workspace">
      <header className="connected-heading">
        <div>
          <p className="eyebrow">SECRETARIAT · LIVE RECORDS</p>
          <h1>Documents</h1>
          <p>Find application files, student history, institutional records, requisitions and payment receipts.</p>
        </div>
      </header>
      {demoMode || !token ? (
        <div className="connected-notice">Sign in with a connected HOSOM account to browse live records. No sample documents are shown.</div>
      ) : (
        <>
        <nav className="sw-shortcuts" aria-label="Document categories">
          {categories.map(item => <button key={item.value} aria-pressed={category===item.value}
            onClick={()=>{if(category!==item.value){setLoading(true);setPage(1);setSelected(null);setCategory(item.value);}}}>
            {item.label}
          </button>)}
        </nav>
        <section className="connected-panel">
          <div className="connected-panel-heading">
            <div><p className="eyebrow">ARCHIVE REGISTER</p><h2>Stored documents</h2><span>{total} document{total === 1 ? '' : 's'}</span></div>
            <div className="connected-filters">
              <input aria-label="Search archive" type="search" placeholder="Search name, reference or programme" value={search} onChange={(event) => { setLoading(true); setPage(1); setSelected(null); setSearch(event.target.value); }} />
              <select aria-label="Filter archive category" value={category} onChange={(event) => { setLoading(true); setPage(1); setSelected(null); setCategory(event.target.value as ArchiveCategory | ''); }}>{categories.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select>
            </div>
          </div>
          {error && <div className="connected-error" role="alert">{error}</div>}
          {loading ? <div className="connected-empty">Loading archived records…</div> : items.length === 0 ? (
            <div className="connected-empty">No documents are available in this category yet.</div>
          ) : (
            <RecordTable label="Documents" rows={items} rowKey={item=>item.source+item.id} size={50}
              columns={[
                {title:'Document',value:r=>r.originalName,render:r=><RecordName title={r.originalName} note={r.title}/>},
                {title:'Owner',value:r=>r.person || r.reference || 'Institutional',render:r=><RecordName title={r.person || 'Institutional'} note={r.reference || r.intake}/>},
                {title:'Uploaded',value:r=>r.uploadedAt,render:r=>new Date(r.uploadedAt).toLocaleDateString('en-GB')},
                {title:'Category',value:r=>r.category,render:r=><span className="sr-pill">{r.category.replaceAll('_',' ')}</span>},
              ]} action={item=><button className="sr-view" onClick={()=>setSelected(item)}>View details</button>}/>
          )}
          {totalPages > 1 && <div className="connected-pagination"><span>Page {page} of {totalPages}</span><button className="connected-secondary" disabled={page <= 1 || loading} onClick={() => { setLoading(true); setPage((current) => current - 1); }}>Previous</button><button className="connected-secondary" disabled={page >= totalPages || loading} onClick={() => { setLoading(true); setPage((current) => current + 1); }}>Next</button></div>}
          {selected && (
            <WorkDialog title="Document details" busy={reviewing || downloading} error={error} onDismiss={()=>setSelected(null)}>
            <aside className="archive-detail" aria-live="polite">
              <div>
                <p className="eyebrow">DOCUMENT REVIEW</p>
                <h3>{selected.title}</h3>
                <p>{selected.originalName}</p>
              </div>
              <dl>
                <div><dt>Category</dt><dd>{selected.category.replaceAll('_', ' ')}</dd></div>
                <div><dt>Status</dt><dd>{selected.status?.replaceAll('_', ' ') || '—'}</dd></div>
                <div><dt>Person / owner</dt><dd>{selected.person || '—'}</dd></div>
                <div><dt>Reference</dt><dd>{selected.reference || '—'}</dd></div>
                <div><dt>Programme</dt><dd>{selected.programme || '—'}</dd></div>
                <div><dt>Intake</dt><dd>{selected.intake || '—'}</dd></div>
                <div><dt>Student number</dt><dd>{selected.studentNumber || 'Not enrolled'}</dd></div>
                <div><dt>File size</dt><dd>{formatBytes(selected.sizeBytes)}</dd></div>
              </dl>
              <div className="archive-detail-actions">
                <span>Download a copy to review or use as a reference.</span>
                <div>
                  <button className="connected-secondary" disabled={reviewing} onClick={() => void review(selected)}>{reviewing ? 'Opening…' : 'Review document'}</button>
                  <button className="connected-primary" disabled={downloading} onClick={() => void download(selected)}>{downloading ? 'Preparing…' : 'Download document'}</button>
                </div>
              </div>
            </aside>
            </WorkDialog>
          )}
        </section>
        </>
      )}
    </main>
  );
}
