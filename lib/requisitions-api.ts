import { TOKEN_STORAGE_KEY, apiRequest, getApiBaseUrl, type BackendRole } from './api';
import { uploadFetch } from './upload-tracker';

export type RequisitionStatus =
  | 'DRAFT'
  | 'PENDING_DIRECTOR'
  | 'DIRECTOR_RETURNED'
  | 'PENDING_FINANCE'
  | 'FINANCE_RETURNED'
  | 'FINANCE_REVIEWED'
  | 'PARTIALLY_PAID'
  | 'APPROVED'
  | 'PAID'
  | 'REJECTED';

export type RequisitionCategory =
  | 'GOODS'
  | 'SERVICES'
  | 'TRAVEL'
  | 'REIMBURSEMENT'
  | 'UTILITIES'
  | 'POLICY_CHANGE'
  | 'ACADEMIC'
  | 'COMMUNICATION'
  | 'OTHER';

export interface RequisitionPerson {
  id: string;
  firstName: string;
  surname: string;
  email?: string;
  role: BackendRole;
}

export interface RequisitionDocument {
  id: string;
  documentType: 'SUPPORTING' | 'QUOTE' | 'INVOICE';
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface RequisitionPayment {
  id: string;
  amount: number | string;
  method: 'CASH' | 'BANK_TRANSFER' | 'AIRTEL_MONEY' | 'TNM_MPAMBA' | 'OTHER';
  reference: string | null;
  notes: string | null;
  paidAt: string;
  receiptOriginalName: string | null;
  receiptMimeType: string | null;
  receiptSizeBytes: number | null;
  recordedBy: RequisitionPerson;
}

export interface RequisitionPaymentRegisterRecord extends RequisitionPayment {
  requisition: {
    id: string;
    requestNumber: string;
    title: string;
    category: RequisitionCategory;
    amount: number | string;
    amountPaid: number | string;
    status: RequisitionStatus;
    beneficiaryName: string | null;
    requestedBy: Pick<RequisitionPerson, 'firstName' | 'surname'>;
  };
}

export interface RequisitionRecord {
  id: string;
  requestNumber: string;
  title: string;
  description: string;
  category: RequisitionCategory;
  requiresPayment: boolean;
  amount: number | string;
  amountPaid: number | string;
  beneficiaryName: string | null;
  destinationProvider: string | null;
  destinationAccount: string | null;
  status: RequisitionStatus;
  requestedById: string;
  requestedBy: RequisitionPerson;
  documents: RequisitionDocument[];
  approvalLogs: {
    id: string;
    actorRole: BackendRole;
    action: string;
    fromStatus: RequisitionStatus;
    toStatus: RequisitionStatus;
    note: string | null;
    createdAt: string;
    actor: RequisitionPerson;
  }[];
  payments: RequisitionPayment[];
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RequisitionInput {
  title: string;
  description: string;
  category: RequisitionCategory;
  requiresPayment: boolean;
  amount: number;
  beneficiaryName?: string;
  destinationProvider?: string;
  destinationAccount?: string;
  documents?: File[];
}

function authHeaders(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const token = window.localStorage.getItem(TOKEN_STORAGE_KEY);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function multipartRequest<T>(path: string, formData: FormData): Promise<T> {
  const response = await uploadFetch(`${getApiBaseUrl()}${path}`, {
    method: 'POST',
    headers: authHeaders(),
    body: formData,
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.success) {
    throw new Error(json?.error?.message || `Request failed with status ${response.status}`);
  }
  return json.data as T;
}

export async function listRequisitions(params: {
  status?: RequisitionStatus;
  search?: string;
  page?: number;
  limit?: number;
} = {}) {
  const search = new URLSearchParams();
  if (params.status) search.set('status', params.status);
  if (params.search) search.set('search', params.search);
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  const suffix = search.size ? `?${search.toString()}` : '';
  const { data } = await apiRequest<{
    items: RequisitionRecord[];
    total: number;
    page: number;
    limit: number;
  }>(`/api/requisitions${suffix}`);
  return data;
}

export async function listRequisitionPayments(params: {
  category?: RequisitionCategory;
} = {}) {
  const search = new URLSearchParams();
  if (params.category) search.set('category', params.category);
  const suffix = search.size ? `?${search.toString()}` : '';
  const { data } = await apiRequest<RequisitionPaymentRegisterRecord[]>(
    `/api/requisitions/payments${suffix}`,
  );
  return data;
}

export async function createRequisition(input: RequisitionInput): Promise<RequisitionRecord> {
  const form = new FormData();
  form.append('title', input.title);
  form.append('description', input.description);
  form.append('category', input.category);
  form.append('requiresPayment', String(input.requiresPayment));
  form.append('amount', String(input.amount));
  if (input.beneficiaryName) form.append('beneficiaryName', input.beneficiaryName);
  if (input.destinationProvider) form.append('destinationProvider', input.destinationProvider);
  if (input.destinationAccount) form.append('destinationAccount', input.destinationAccount);
  for (const file of input.documents ?? []) form.append('documents', file);
  return multipartRequest('/api/requisitions', form);
}

export async function updateRequisition(
  id: string,
  input: Partial<Omit<RequisitionInput, 'documents'>>,
): Promise<RequisitionRecord> {
  const { data } = await apiRequest<RequisitionRecord>(`/api/requisitions/${id}`, {
    method: 'PATCH',
    body: input,
  });
  return data;
}

export async function uploadRequisitionDocuments(
  id: string,
  files: File[],
): Promise<RequisitionRecord> {
  const form = new FormData();
  for (const file of files) form.append('documents', file);
  return multipartRequest(`/api/requisitions/${id}/documents`, form);
}

export async function submitRequisition(id: string): Promise<RequisitionRecord> {
  const { data } = await apiRequest<RequisitionRecord>(`/api/requisitions/${id}/submit`, {
    method: 'POST',
  });
  return data;
}

export async function reviewRequisition(
  id: string,
  action: 'APPROVE' | 'RETURN' | 'REJECT',
  note?: string,
): Promise<RequisitionRecord> {
  const { data } = await apiRequest<RequisitionRecord>(
    `/api/requisitions/${id}/director-review`,
    { method: 'POST', body: { action, note } },
  );
  return data;
}

export async function reviewRequisitionForFinance(
  id: string,
  action: 'APPROVE_PAYMENT' | 'RETURN',
  note?: string,
): Promise<RequisitionRecord> {
  const { data } = await apiRequest<RequisitionRecord>(
    `/api/requisitions/${id}/finance-review`,
    { method: 'POST', body: { action, note } },
  );
  return data;
}

export async function recordRequisitionPayment(
  id: string,
  input: {
    amount: number;
    method: RequisitionPayment['method'];
    reference?: string;
    notes?: string;
    paidAt?: string;
    receipt: File;
  },
): Promise<RequisitionRecord> {
  const form = new FormData();
  form.append('amount', String(input.amount));
  form.append('method', input.method);
  if (input.reference) form.append('reference', input.reference);
  if (input.notes) form.append('notes', input.notes);
  if (input.paidAt) form.append('paidAt', input.paidAt);
  form.append('receipt', input.receipt);
  return multipartRequest(`/api/requisitions/${id}/payments`, form);
}
