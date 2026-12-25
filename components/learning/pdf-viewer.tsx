'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, ZoomIn, ZoomOut } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { fetchProtectedBlob } from '@/lib/learning-api';
import { loadPdfjs } from '@/lib/pdf';

const MIN_ZOOM = 0.75;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.25;

function PdfPage({
  pdf,
  pageNumber,
  scale,
  eager = false,
}: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  eager?: boolean;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visible, setVisible] = useState(pageNumber <= 2 || eager);

  useEffect(() => {
    if (eager) setVisible(true);
  }, [eager]);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [error, setError] = useState('');

  useEffect(() => {
    const node = hostRef.current;
    if (!node || visible) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '400px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let renderTask: { promise: Promise<void>; cancel?: () => void } | null = null;

    async function draw() {
      setError('');
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        const context = canvas?.getContext('2d');
        if (!canvas || !context) return;
        const outputScale = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        setSize({ width: Math.floor(viewport.width), height: Math.floor(viewport.height) });
        renderTask = page.render({
          canvas,
          canvasContext: context,
          viewport,
          transform: outputScale === 1 ? undefined : [outputScale, 0, 0, outputScale, 0, 0],
        });
        await renderTask.promise;
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'This page could not be drawn.');
      }
    }

    void draw();
    return () => {
      cancelled = true;
      renderTask?.cancel?.();
    };
  }, [pdf, pageNumber, scale, visible]);

  return (
    <div
      ref={hostRef}
      className="pdf-page"
      data-page={pageNumber}
      style={size.height ? { minHeight: size.height } : undefined}
    >
      <canvas ref={canvasRef} aria-label={`Page ${pageNumber}`} />
      {!visible && <span className="pdf-page-placeholder">Page {pageNumber}</span>}
      {error && <span className="pdf-page-error">{error}</span>}
    </div>
  );
}

/** In-app reader for academic PDF materials. Pages stay inside the portal. */
export function PdfViewer({ url, title }: { url: string; title: string }) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [fitScale, setFitScale] = useState(1);
  const fitScaleRef = useRef(1);
  fitScaleRef.current = fitScale;
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [message, setMessage] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [layoutTick, setLayoutTick] = useState(0);
  const [drawThrough, setDrawThrough] = useState(2);
  const pageRef = useRef(1);
  const restoringRef = useRef(false);
  pageRef.current = page;

  useEffect(() => {
    let alive = true;
    let loaded: PDFDocumentProxy | null = null;
    setStatus('loading');
    setMessage('');
    setPdf(null);
    setPage(1);

    async function open() {
      try {
        const blob = await fetchProtectedBlob(url);
        const pdfjs = await loadPdfjs();
        const document_ = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
        if (!alive) {
          void document_.destroy();
          return;
        }
        loaded = document_;
        setPdf(document_);
        setPageCount(document_.numPages);
        setStatus('ready');
      } catch (err) {
        if (!alive) return;
        setStatus('error');
        setMessage(err instanceof Error ? err.message : 'This PDF could not be opened.');
      }
    }

    void open();
    return () => {
      alive = false;
      void loaded?.destroy();
    };
  }, [url]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || !pdf) return;

    async function measure() {
      const first = await pdf!.getPage(1);
      const base = first.getViewport({ scale: 1 });
      const width = Math.max(240, scroller!.clientWidth - 32);
      const next = width / base.width;
      if (Math.abs(fitScaleRef.current - next) >= 0.001) setFitScale(next);
    }

    void measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      restoringRef.current = true;
      void measure();
      setLayoutTick((tick) => tick + 1);
    });
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [pdf, expanded]);

  useEffect(() => {
    if (!expanded) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      restoringRef.current = true;
      setExpanded(false);
    }
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [expanded]);

  useEffect(() => {
    if (status !== 'ready') {
      restoringRef.current = false;
      return;
    }
    restoringRef.current = true;
    setDrawThrough((current) => Math.max(current, pageRef.current));
    let frames = 0;
    let settled = 0;
    let raf = 0;
    const finish = () => {
      restoringRef.current = false;
    };
    const pagesReady = (target: number) => {
      const scroller = scrollerRef.current;
      if (!scroller) return false;
      for (let pageNumber = 1; pageNumber <= target; pageNumber += 1) {
        const canvas = scroller.querySelector<HTMLCanvasElement>(`[data-page="${pageNumber}"] canvas`);
        if (!canvas || canvas.clientHeight < 1) return false;
      }
      return true;
    };
    const restore = () => {
      const target = pageRef.current;
      const scroller = scrollerRef.current;
      const node = scroller?.querySelector<HTMLElement>(`[data-page="${target}"]`);
      if (scroller && node && pagesReady(target)) {
        const top = node.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
        if (typeof scroller.scrollTo === 'function') scroller.scrollTo({ top, behavior: 'auto' });
        else scroller.scrollTop = top;
        settled += 1;
        if (settled < 8) {
          raf = requestAnimationFrame(restore);
          return;
        }
        finish();
        return;
      }
      settled = 0;
      if (frames++ < 300) raf = requestAnimationFrame(restore);
      else finish();
    };
    raf = requestAnimationFrame(restore);
    return () => {
      cancelAnimationFrame(raf);
    };
  }, [expanded, fitScale, layoutTick, status, pageCount]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || status !== 'ready') return;

    function onScroll() {
      if (restoringRef.current) return;
      const pages = [...scroller!.querySelectorAll<HTMLElement>('.pdf-page')];
      const top = scroller!.scrollTop + 24;
      const scrollerTop = scroller!.getBoundingClientRect().top;
      let current = 1;
      for (const item of pages) {
        const itemTop = item.getBoundingClientRect().top - scrollerTop + scroller!.scrollTop;
        if (itemTop <= top) current = Number(item.dataset.page) || current;
      }
      setPage(current);
    }

    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }, [status, pageCount, zoom, fitScale, expanded]);

  function goTo(next: number) {
    const target = Math.min(pageCount, Math.max(1, next));
    setPage(target);
    const scroller = scrollerRef.current;
    const node = scroller?.querySelector<HTMLElement>(`[data-page="${target}"]`);
    if (!scroller || !node) return;
    const top = node.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    if (typeof scroller.scrollTo === 'function') scroller.scrollTo({ top, behavior: 'auto' });
    else scroller.scrollTop = top;
  }

  const scale = fitScale * zoom;
  const viewer = (
    <section className={`pdf-viewer${expanded ? ' is-expanded' : ''}`} aria-label={`${title} PDF viewer`}>
      <div className="pdf-toolbar">
        <div className="pdf-toolbar-group">
          <button type="button" className="ll-btn" onClick={() => goTo(page - 1)} disabled={status !== 'ready' || page <= 1}>
            <ChevronLeft size={16} aria-hidden="true" /> Previous
          </button>
          <label className="pdf-page-jump">
            Page
            <input
              type="number"
              min={1}
              max={pageCount || 1}
              value={page}
              disabled={status !== 'ready'}
              onChange={(event) => goTo(Number(event.target.value) || 1)}
              aria-label="Page number"
            />
            of {pageCount || '—'}
          </label>
          <button type="button" className="ll-btn" onClick={() => goTo(page + 1)} disabled={status !== 'ready' || page >= pageCount}>
            Next <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="pdf-toolbar-group">
          <button type="button" className="ll-btn" onClick={() => setZoom((value) => Math.max(MIN_ZOOM, value - ZOOM_STEP))} disabled={status !== 'ready' || zoom <= MIN_ZOOM}>
            <ZoomOut size={16} aria-hidden="true" /> Zoom out
          </button>
          <span className="pdf-zoom">{Math.round(zoom * 100)}%</span>
          <button type="button" className="ll-btn" onClick={() => setZoom((value) => Math.min(MAX_ZOOM, value + ZOOM_STEP))} disabled={status !== 'ready' || zoom >= MAX_ZOOM}>
            <ZoomIn size={16} aria-hidden="true" /> Zoom in
          </button>
          <button
            type="button"
            className="ll-btn"
            onClick={() => {
              restoringRef.current = true;
              setExpanded((value) => !value);
            }}
            aria-pressed={expanded}
          >
            {expanded ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />} {expanded ? 'Exit expand' : 'Expand'}
          </button>
        </div>
      </div>
      <div ref={scrollerRef} className="pdf-pages" tabIndex={0}>
        {status === 'loading' && <p className="pdf-status">Loading PDF pages…</p>}
        {status === 'error' && <p className="pdf-status error">{message}</p>}
        {status === 'ready' &&
          pdf &&
          Array.from({ length: pageCount }, (_, index) => (
            <PdfPage
              key={`${url}-${index + 1}-${scale}`}
              pdf={pdf}
              pageNumber={index + 1}
              scale={scale}
              eager={index + 1 <= drawThrough || Math.abs(index + 1 - page) <= 1}
            />
          ))}
      </div>
    </section>
  );

  return expanded && typeof document !== 'undefined' ? createPortal(viewer, document.body) : viewer;
}
