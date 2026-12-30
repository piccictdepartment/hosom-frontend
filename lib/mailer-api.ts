import { apiRequest, type BackendRole } from './api';

export interface MailerContactRecord {
  id: string;
  name: string;
  email: string;
  contactName: string | null;
  phone: string | null;
  address: string | null;
  createdAt: string;
  createdBy: {
    id: string;
    firstName: string;
    surname: string;
    role: BackendRole;
  };
}

export interface MailerMessageRecord {
  id: string;
  subject: string;
  body: string;
  recipientEmails: string;
  recipientNames: string;
  attachmentName: string | null;
  senderRole: BackendRole;
  sentAt: string;
  sender: {
    id: string;
    firstName: string;
    surname: string;
    role: BackendRole;
  };
}

export async function listMailerContacts(search?: string) {
  const query = search ? `?search=${encodeURIComponent(search)}` : '';
  const { data } = await apiRequest<MailerContactRecord[]>(`/api/mailer/contacts${query}`);
  return data;
}

export async function createMailerContact(input: {
  name: string;
  email: string;
  contactName?: string;
  phone?: string;
  address?: string;
}) {
  const { data } = await apiRequest<MailerContactRecord>('/api/mailer/contacts', {
    method: 'POST',
    body: input,
  });
  return data;
}

export async function deleteMailerContact(id: string) {
  const { data } = await apiRequest<{ deleted: boolean }>(`/api/mailer/contacts/${id}`, {
    method: 'DELETE',
  });
  return data;
}

export async function listMailerMessages(search?: string) {
  const query = search ? `?search=${encodeURIComponent(search)}` : '';
  const { data } = await apiRequest<MailerMessageRecord[]>(`/api/mailer/messages${query}`);
  return data;
}

export async function sendMailerMessage(input: {
  subject: string;
  body: string;
  recipientEmails: string[];
  recipientNames: string[];
  attachmentName?: string;
}) {
  const { data } = await apiRequest<MailerMessageRecord>('/api/mailer/messages', {
    method: 'POST',
    body: input,
  });
  return data;
}
