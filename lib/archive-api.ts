import { TOKEN_STORAGE_KEY, apiRequest, getApiBaseUrl } from './api';

export type ArchiveCategory = 'APPLICATION' | 'INSTITUTIONAL' | 'REQUISITION' | 'RECEIPT';
export type ArchiveSource = 'application' | 'institutional' | 'requisition' | 'receipt';

export interface ArchiveItem {
  id: string;
  source: ArchiveSource;
  category: string;
  title: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  reference: string | null;
  status: string | null;
  person: string | null;
  programme: string | null;
  intake: string | null;
  studentNumber: string | null;
}

export async function listArchive(params: {
  category?: ArchiveCategory;
  search?: string;
  page?: number;
  limit?: number;
} = {}) {
  const search = new URLSearchParams();
  if (params.category) search.set('category', params.category);
  if (params.search) search.set('search', params.search);
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  const suffix = search.size ? `?${search.toString()}` : '';
  const { data } = await apiRequest<{
    items: ArchiveItem[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
    totals: Record<ArchiveCategory, number>;
  }>(`/api/archive${suffix}`);
  return data;
}

export async function downloadArchiveDocument(item: ArchiveItem) {
  await downloadArchiveFile(item.source, item.id, item.originalName);
}

export async function downloadArchiveFile(
  source: ArchiveSource,
  id: string,
  fileName: string,
) {
  const blob = await fetchArchiveBlob(source, id);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function reviewArchiveDocument(item: ArchiveItem) {
  const blob = await fetchArchiveBlob(item.source, item.id);
  const url = URL.createObjectURL(blob);
  const preview = window.open(url, '_blank');
  if (!preview) {
    URL.revokeObjectURL(url);
    throw new Error('Allow pop-ups to preview this document, or download it instead.');
  }
  preview.opener = null;
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function fetchArchiveBlob(source: ArchiveSource, id: string): Promise<Blob> {
  const token = typeof window === 'undefined'
    ? null
    : window.localStorage.getItem(TOKEN_STORAGE_KEY);
  const response = await fetch(
    `${getApiBaseUrl()}/api/archive/${source}/${id}/download`,
    { headers: token ? { Authorization: `Bearer ${token}` } : {} },
  );
  if (!response.ok) {
    const json = await response.json().catch(() => null);
    throw new Error(json?.error?.message || `Download failed with status ${response.status}`);
  }
  return response.blob();
}
