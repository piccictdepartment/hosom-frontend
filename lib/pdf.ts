/** Shared pdf.js loader. The worker is created once and reused by previews and the in-app viewer. */

let pdfWorker: Worker | null = null;

export async function loadPdfjs() {
  const pdfjs = await import('pdfjs-dist');
  if (typeof window !== 'undefined' && !pdfWorker) {
    pdfWorker = new Worker(new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url), { type: 'module' });
    pdfjs.GlobalWorkerOptions.workerPort = pdfWorker;
  }
  return pdfjs;
}
