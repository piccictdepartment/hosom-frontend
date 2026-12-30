import { TOKEN_STORAGE_KEY, getApiBaseUrl, type BackendRole } from './api';
import { uploadFetch } from './upload-tracker';

export type RecordCategory =
  | 'BOARD_DECISIONS'
  | 'POLICY'
  | 'SYLLABUS'
  | 'MINUTES'
  | 'OTHER';

export type RecordStatus =
  | 'DRAFT'
  | 'PENDING_HEAD_OF_HOSOM'
  | 'REVERTED_TO_ADMIN'
  | 'PENDING_DIRECTOR'
  | 'APPROVED'
  | 'REJECTED';

export type RecordApprovalAction =
  | 'SENT'
  | 'FORWARDED_TO_DIRECTOR'
  | 'REVERTED_TO_ADMIN'
  | 'APPROVED'
  | 'REJECTED'
  | 'REVERTED_TO_HEAD_OF_HOSOM';

export interface RecordApprovalLogItem {
  id: string;
  recordId: string;
  actorId: string;
  actorRole: BackendRole;
  action: RecordApprovalAction;
  fromStatus: RecordStatus;
  toStatus: RecordStatus;
  note: string | null;
  createdAt: string;
  actor: RecordCreator;
}

export interface RecordDocumentItem {
  kept: boolean;
  savedByMe?: boolean;
  id: string;
  recordId: string | null;
  sourceTitle: string | null;
  originalName: string;
  fileName: string;
  storageKey: string;
  fileUrl: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export type KeptDocument = RecordDocumentItem & { keptAt: string; record: Pick<RecordItem, 'id' | 'title' | 'category' | 'otherCategory' | 'status'> | null };

export interface RecordDocumentVersion {
  id: string;
  fileUrl: string;
  sizeBytes: number;
  editedById: string | null;
  createdAt: string;
}

export async function listRecordDocumentVersions(documentId: string): Promise<RecordDocumentVersion[]> {
  const res = await fetch(`${getApiBaseUrl()}/api/records/documents/${documentId}/versions`, { headers: getAuthHeaders(), cache: 'no-store' });
  const json = await res.json();
  if (!res.ok || !json.success) throw new Error(json?.error?.message || 'Failed to load document versions');
  return json.data;
}

export async function listKeptDocuments(): Promise<KeptDocument[]> {
  const res = await fetch(`${getApiBaseUrl()}/api/records/kept-documents`, { headers: getAuthHeaders(), cache: 'no-store' });
  const json = await res.json();
  if (!res.ok || !json.success) throw new Error(json?.error?.message || 'Failed to load kept documents');
  return json.data;
}

export async function keepRecordDocument(recordId: string, documentId: string): Promise<void> {
  const res = await fetch(`${getApiBaseUrl()}/api/records/${recordId}/documents/${documentId}/keep`, { method: 'POST', headers: getAuthHeaders() });
  const json = await res.json();
  if (!res.ok || !json.success) throw new Error(json?.error?.message || 'Failed to keep documents');
}

export async function downloadRecordDocument(doc: RecordDocumentItem): Promise<void> {
  const res = await fetch(`${getApiBaseUrl()}${doc.fileUrl}?download=1`, { headers: getAuthHeaders() });
  if (!res.ok) throw new Error('Failed to download document');
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = doc.originalName;
  link.click();
  URL.revokeObjectURL(url);
}

export interface RecordCreator {
  id: string;
  firstName: string;
  surname: string;
  email: string;
  role: BackendRole;
}

export interface RecordItem {
  id: string;
  title: string;
  category: RecordCategory;
  otherCategory: string | null;
  departments: BackendRole[];
  description: string;
  tags: string[];
  status: RecordStatus;
  createdById: string;
  createdBy: RecordCreator;
  documents: RecordDocumentItem[];
  approvalLogs: RecordApprovalLogItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ListRecordsResponse {
  items: RecordItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface CreateRecordPayload {
  title: string;
  category: RecordCategory;
  otherCategory?: string;
  departments: BackendRole[];
  description: string;
  tags: string[];
  documents: File[];
}

function getAuthHeaders(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const token = window.localStorage.getItem(TOKEN_STORAGE_KEY);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function listRecords(params?: {
  category?: RecordCategory;
  department?: BackendRole;
  status?: RecordStatus;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<ListRecordsResponse> {
  const url = new URL(`${getApiBaseUrl()}/api/records`);
  if (params?.category) url.searchParams.set('category', params.category);
  if (params?.department) url.searchParams.set('department', params.department);
  if (params?.status) url.searchParams.set('status', params.status);
  if (params?.search) url.searchParams.set('search', params.search);
  if (params?.page) url.searchParams.set('page', String(params.page));
  if (params?.limit) url.searchParams.set('limit', String(params.limit));

  const res = await fetch(url.toString(), {
    headers: {
      ...getAuthHeaders(),
    },
    cache: 'no-store',
  });

  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json?.error?.message || 'Failed to load records');
  }
  return json.data as ListRecordsResponse;
}

export async function createRecord(payload: CreateRecordPayload): Promise<RecordItem> {
  const formData = new FormData();
  formData.append('title', payload.title);
  formData.append('category', payload.category);
  if (payload.category === 'OTHER' && payload.otherCategory) {
    formData.append('otherCategory', payload.otherCategory);
  }
  formData.append('departments', JSON.stringify(payload.departments));
  formData.append('description', payload.description);
  formData.append('tags', JSON.stringify(payload.tags));

  for (const file of payload.documents) {
    formData.append('documents', file);
  }

  const res = await uploadFetch(`${getApiBaseUrl()}/api/records`, {
    method: 'POST',
    headers: {
      ...getAuthHeaders(),
    },
    body: formData,
  });

  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json?.error?.message || 'Failed to create record');
  }
  return json.data as RecordItem;
}

export async function updateRecord(
  id: string,
  payload: CreateRecordPayload,
): Promise<RecordItem> {
  const formData = new FormData();
  formData.append('title', payload.title);
  formData.append('category', payload.category);
  if (payload.category === 'OTHER' && payload.otherCategory) {
    formData.append('otherCategory', payload.otherCategory);
  }
  formData.append('departments', JSON.stringify(payload.departments));
  formData.append('description', payload.description);
  formData.append('tags', JSON.stringify(payload.tags));

  for (const file of payload.documents) {
    formData.append('documents', file);
  }

  const res = await uploadFetch(`${getApiBaseUrl()}/api/records/${id}`, {
    method: 'PATCH',
    headers: {
      ...getAuthHeaders(),
    },
    body: formData,
  });

  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json?.error?.message || 'Failed to update record');
  }
  return json.data as RecordItem;
}

export async function deleteRecord(id: string): Promise<void> {
  const res = await fetch(`${getApiBaseUrl()}/api/records/${id}`, {
    method: 'DELETE',
    headers: {
      ...getAuthHeaders(),
    },
  });

  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json?.error?.message || 'Failed to delete record');
  }
}

export async function sendRecord(id: string, note?: string): Promise<RecordItem> {
  const res = await fetch(`${getApiBaseUrl()}/api/records/${id}/send`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify({ note: note?.trim() || undefined }),
  });

  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json?.error?.message || 'Failed to send record');
  }
  return json.data as RecordItem;
}

export async function reviewRecordAsHeadOfHosom(
  id: string,
  action: 'FORWARD_TO_DIRECTOR' | 'REVERT_TO_ADMIN',
  note?: string,
): Promise<RecordItem> {
  const res = await fetch(`${getApiBaseUrl()}/api/records/${id}/head-of-hosom-review`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify({ action, note: note?.trim() || undefined }),
  });

  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json?.error?.message || 'Failed to submit Head of HOSOM review');
  }
  return json.data as RecordItem;
}

export async function reviewRecordAsDirector(
  id: string,
  action: 'APPROVE' | 'REJECT' | 'REVERT_TO_HEAD_OF_HOSOM',
  note?: string,
): Promise<RecordItem> {
  const res = await fetch(`${getApiBaseUrl()}/api/records/${id}/director-review`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify({ action, note: note?.trim() || undefined }),
  });

  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json?.error?.message || 'Failed to submit Director review');
  }
  return json.data as RecordItem;
}
