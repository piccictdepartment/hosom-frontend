import { apiRequest, getApiBaseUrl, getStoredToken } from './api';

export interface ExternalOrganisation {
  id: string;
  name: string;
  email: string;
  contact: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export type OrganisationInput = Pick<ExternalOrganisation, 'name' | 'email'> & {
  contact: string;
  phone: string;
  address: string;
  notes: string;
};

export interface ExternalMailMessage {
  id: string;
  subject: string;
  body: string;
  status: 'SENDING' | 'SENT' | 'PARTIAL' | 'FAILED';
  error: string | null;
  createdAt: string;
  sentAt: string | null;
  createdBy: { id: string; firstName: string; surname: string; role: string } | null;
  recipients: { id: string; organisationId: string | null; kind: 'TO' | 'CC' | 'BCC'; name: string | null; email: string; status: 'PENDING' | 'SENT' | 'FAILED'; error: string | null }[];
  attachments: { id: string; fileName: string; mimeType: string; sizeBytes: number }[];
}

const BASE = '/api/external-mail';

export async function getExternalMailStatus() {
  return (await apiRequest<{ emailConfigured: boolean }>(`${BASE}/status`)).data;
}
export async function listOrganisations() {
  return (await apiRequest<ExternalOrganisation[]>(`${BASE}/organisations`)).data;
}
export async function createOrganisation(input: OrganisationInput) {
  return (await apiRequest<ExternalOrganisation>(`${BASE}/organisations`, { method: 'POST', body: input })).data;
}
export async function updateOrganisation(id: string, input: OrganisationInput) {
  return (await apiRequest<ExternalOrganisation>(`${BASE}/organisations/${id}`, { method: 'PATCH', body: input })).data;
}
export async function deleteOrganisation(id: string) {
  await apiRequest<void>(`${BASE}/organisations/${id}`, { method: 'DELETE' });
}
export async function listExternalMail() {
  return (await apiRequest<ExternalMailMessage[]>(`${BASE}/messages`)).data;
}
export async function sendExternalMail(input: { organisationIds: string[]; cc: string[]; bcc: string[]; subject: string; body: string; attachments: File[] }) {
  const form = new FormData();
  form.set('organisationIds', JSON.stringify(input.organisationIds));
  form.set('cc', JSON.stringify(input.cc));
  form.set('bcc', JSON.stringify(input.bcc));
  form.set('subject', input.subject);
  form.set('body', input.body);
  input.attachments.forEach((file) => form.append('attachments', file));
  return (await apiRequest<ExternalMailMessage>(`${BASE}/messages`, { method: 'POST', body: form })).data;
}
export async function downloadExternalMailAttachment(messageId: string, attachmentId: string, fileName: string) {
  const response = await fetch(`${getApiBaseUrl()}${BASE}/messages/${messageId}/attachments/${attachmentId}`, {
    headers: { Authorization: `Bearer ${getStoredToken() ?? ''}` },
  });
  if (!response.ok) throw new Error('Could not download the attachment.');
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
