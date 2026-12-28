import {
  getApiBaseUrl,
  apiRequest,
  getStoredToken,
} from './api';

export type FinanceDocumentCategory =
  | 'BANK_STATEMENT'
  | 'BUDGET'
  | 'FEE_SCHEDULE'
  | 'INVOICE'
  | 'PAYMENT_SUPPORT'
  | 'AUDIT'
  | 'OTHER';

export type FinanceDocumentStatus = 'ACTIVE' | 'ARCHIVED';
export type FinanceReportCategory =
  | 'COLLECTIONS'
  | 'BALANCES'
  | 'PAYMENT_METHODS'
  | 'REQUISITIONS';

export interface FinanceDocumentRecord {
  id: string;
  title: string;
  description: string | null;
  category: FinanceDocumentCategory;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  status: FinanceDocumentStatus;
  archivedAt: string | null;
  createdAt: string;
  uploadedBy: { id: string; firstName: string; surname: string };
}

export interface FinanceReportDatum {
  label: string;
  count?: number;
  amount?: number;
  balance?: number;
  requested?: number;
  paid?: number;
}

export interface FinanceReportData {
  generatedAt: string;
  category: FinanceReportCategory;
  period: { from?: string; to?: string };
  summary: Record<string, number>;
  charts: Record<string, FinanceReportDatum[]>;
}

export interface FinanceReportRecord {
  id: string;
  title: string;
  category: FinanceReportCategory;
  periodFrom: string | null;
  periodTo: string | null;
  data: FinanceReportData;
  createdAt: string;
  generatedBy: { id: string; firstName: string; surname: string };
}

interface PageResult<T> {
  items: T[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

function queryString(params: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') query.set(key, String(value));
  });
  return query.size ? `?${query.toString()}` : '';
}

export async function listFinanceDocuments(params: {
  category?: FinanceDocumentCategory;
  status?: FinanceDocumentStatus;
  search?: string;
  page?: number;
  limit?: number;
} = {}) {
  const { data } = await apiRequest<PageResult<FinanceDocumentRecord>>(
    `/api/finance/documents${queryString(params)}`,
  );
  return data;
}

export async function createFinanceDocument(input: {
  title: string;
  description?: string;
  category: FinanceDocumentCategory;
  file: File;
}) {
  const body = new FormData();
  body.set('title', input.title);
  body.set('category', input.category);
  if (input.description) body.set('description', input.description);
  body.set('file', input.file);
  const { data } = await apiRequest<FinanceDocumentRecord>('/api/finance/documents', {
    method: 'POST',
    body,
  });
  return data;
}

export async function setFinanceDocumentStatus(
  id: string,
  status: FinanceDocumentStatus,
) {
  const action = status === 'ARCHIVED' ? 'archive' : 'restore';
  const { data } = await apiRequest<FinanceDocumentRecord>(
    `/api/finance/documents/${id}/${action}`,
    { method: 'POST' },
  );
  return data;
}

export async function downloadFinanceDocument(id: string) {
  const token = getStoredToken();
  const response = await fetch(`${getApiBaseUrl()}/api/finance/documents/${id}/download`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    throw new Error(`Unable to download finance document (HTTP ${response.status}).`);
  }
  return response.blob();
}

export async function getFinanceReport(
  category: FinanceReportCategory,
  period: { from?: string; to?: string } = {},
) {
  const { data } = await apiRequest<FinanceReportData>(
    `/api/finance/reports/${category}${queryString(period)}`,
  );
  return data;
}

export async function listFinanceReports(params: {
  category?: FinanceReportCategory;
  page?: number;
  limit?: number;
} = {}) {
  const { data } = await apiRequest<PageResult<FinanceReportRecord>>(
    `/api/finance/reports${queryString(params)}`,
  );
  return data;
}

export async function saveFinanceReport(input: {
  title: string;
  category: FinanceReportCategory;
  from?: string;
  to?: string;
}) {
  const { data } = await apiRequest<FinanceReportRecord>('/api/finance/reports', {
    method: 'POST',
    body: input,
  });
  return data;
}
