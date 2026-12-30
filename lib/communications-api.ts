import { TOKEN_STORAGE_KEY, apiRequest, getApiBaseUrl, type BackendRole } from './api';
import { uploadFetch } from './upload-tracker';

export type CommunicationAudience = 'ALL_USERS' | 'STUDENTS' | 'STAFF' | 'SPECIFIC_USERS';
export type AnnouncementCategory =
  | 'ACADEMIC_RESULTS'
  | 'ACADEMIC_CALENDAR'
  | 'POLICY_CHANGE'
  | 'GENERAL'
  | 'STAFF'
  | 'GRADUATION'
  | 'FINANCE'
  | 'OTHER';

export interface RecipientRecord {
  id: string;
  firstName: string;
  middleName: string | null;
  surname: string;
  email?: string;
  role: BackendRole;
  fullName?: string;
}

export interface AnnouncementRecord {
  id: string;
  title: string;
  body: string;
  category: AnnouncementCategory;
  audience: CommunicationAudience;
  status: 'PUBLISHED' | 'ARCHIVED';
  publishedAt: string;
  expiresAt: string | null;
  createdBy: {
    id: string;
    firstName: string;
    middleName: string | null;
    surname: string;
    role: BackendRole;
  };
  requisition: { id: string; requestNumber: string; title: string } | null;
  _count: { recipients: number };
}

export type EventStatus =
  | 'DRAFT'
  | 'PENDING_DIRECTOR'
  | 'DIRECTOR_RETURNED'
  | 'PENDING_FINANCE'
  | 'FINANCE_RETURNED'
  | 'FINANCE_REVIEWED'
  | 'SCHEDULED'
  | 'PARTIALLY_PAID'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REJECTED';

export type EventCategory =
  | 'ACADEMIC'
  | 'STUDENT'
  | 'STAFF'
  | 'GRADUATION'
  | 'GENERAL'
  | 'OTHER';

export interface EventRecord {
  id: string;
  title: string;
  description: string;
  location: string;
  spoc: string;
  spocUserId?: string | null;
  spocUser?: RecipientRecord | null;
  attachments?: { id: string; originalName: string; mimeType: string; sizeBytes: number; createdAt: string }[];
  startsAt: string;
  endsAt: string | null;
  category: EventCategory;
  audience: CommunicationAudience;
  requiresDirectorApproval: boolean;
  requiresPayment: boolean;
  amount: number | string;
  amountPaid: number | string;
  beneficiaryName: string | null;
  destinationProvider: string | null;
  destinationAccount: string | null;
  status: EventStatus;
  createdById: string;
  createdBy: {
    id: string;
    firstName: string;
    middleName: string | null;
    surname: string;
    role: BackendRole;
  };
  recipients: { user: RecipientRecord }[];
  approvalLogs: {
    id: string;
    actorRole: BackendRole;
    action: string;
    fromStatus: EventStatus;
    toStatus: EventStatus;
    note: string | null;
    createdAt: string;
    actor: RecipientRecord;
  }[];
  payments: {
    id: string;
    amount: number | string;
    method: string;
    reference: string | null;
    notes: string | null;
    paidAt: string;
    receiptOriginalName: string;
    receiptMimeType: string;
    receiptSizeBytes: number;
    recordedBy: RecipientRecord;
  }[];
  createdAt: string;
  updatedAt: string;
  editedAt: string | null;
}

export interface NotificationRecord {
  id: string;
  title: string;
  message: string;
  type: 'ANNOUNCEMENT' | 'EVENT' | 'WORKFLOW';
  entityType: string | null;
  entityId: string | null;
  href: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface PageResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface NotificationPage {
  items: NotificationRecord[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  unreadCount: number;
}

const queryString = (params: Record<string, string | number | boolean | undefined>) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') query.set(key, String(value));
  });
  return query.size ? `?${query.toString()}` : '';
};

export async function searchCommunicationRecipients(search: string) {
  const { data } = await apiRequest<RecipientRecord[]>(
    `/api/communications/recipients${queryString({ search })}`,
  );
  return data;
}

export async function listAnnouncements(params: {
  category?: AnnouncementCategory;
  page?: number;
  limit?: number;
} = {}) {
  const { data } = await apiRequest<PageResult<AnnouncementRecord>>(
    `/api/communications/announcements${queryString(params)}`,
  );
  return data;
}

export async function createAnnouncement(input: {
  title: string;
  body: string;
  category: AnnouncementCategory;
  audience: CommunicationAudience;
  recipientIds: string[];
  recipientRoles?: BackendRole[];
  expiresAt?: string;
}) {
  const { data } = await apiRequest<AnnouncementRecord>('/api/communications/announcements', {
    method: 'POST',
    body: input,
  });
  return data;
}

export async function createRequisitionAnnouncement(
  requisitionId: string,
  input: {
    title: string;
    body: string;
    category: AnnouncementCategory;
    audience: CommunicationAudience;
    recipientIds: string[];
    recipientRoles?: BackendRole[];
    expiresAt?: string;
  },
) {
  const { data } = await apiRequest<AnnouncementRecord>(
    `/api/communications/announcements/from-requisition/${requisitionId}`,
    { method: 'POST', body: input },
  );
  return data;
}

export async function listEvents(params: {
  category?: EventCategory;
  status?: EventStatus;
  page?: number;
  limit?: number;
} = {}) {
  const { data } = await apiRequest<PageResult<EventRecord>>(
    `/api/communications/events${queryString(params)}`,
  );
  return data;
}

export async function createEvent(input: {
  title: string;
  description: string;
  location: string;
  spoc: string;
  spocUserId?: string;
  startsAt: string;
  endsAt?: string;
  category: EventCategory;
  audience: CommunicationAudience;
  recipientIds: string[];
  recipientRoles?: BackendRole[];
}) {
  const { data } = await apiRequest<EventRecord>('/api/communications/events', {
    method: 'POST',
    body: input,
  });
  return data;
}

export async function updateEvent(id: string, input: {
  title: string;
  description: string;
  location: string;
  spoc: string;
  spocUserId: string;
  startsAt: string;
  endsAt: string | null;
  category: EventCategory;
  expectedUpdatedAt: string;
  audience?: 'SPECIFIC_USERS';
  recipientIds?: string[];
  recipientRoles?: BackendRole[];
}) {
  const { data } = await apiRequest<EventRecord>(`/api/communications/events/${id}`, {
    method: 'PATCH',
    body: input,
  });
  return data;
}

export async function uploadEventAttachment(id: string, file: File) {
  const token = typeof window !== 'undefined' ? window.localStorage.getItem(TOKEN_STORAGE_KEY) : null;
  const form = new FormData();
  form.append('file', file);
  const response = await uploadFetch(`${getApiBaseUrl()}/api/communications/events/${id}/attachments`, {
    method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: form,
  });
  if (!response.ok) throw new Error(`Unable to attach ${file.name}`);
}

export async function downloadEventAttachment(eventId: string, attachmentId: string, originalName: string) {
  const token = typeof window !== 'undefined' ? window.localStorage.getItem(TOKEN_STORAGE_KEY) : null;
  const response = await fetch(`${getApiBaseUrl()}/api/communications/events/${eventId}/attachments/${attachmentId}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!response.ok) throw new Error(`Unable to download ${originalName}`);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = originalName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function eventAction(
  id: string,
  action: 'schedule' | 'status',
  body: Record<string, unknown> = {},
) {
  const { data } = await apiRequest<EventRecord>(`/api/communications/events/${id}/${action}`, {
    method: 'POST',
    body,
  });
  return data;
}

export async function recordEventPayment(
  id: string,
  input: {
    amount: number;
    method: string;
    reference?: string;
    notes?: string;
    paidAt?: string;
    receipt: File;
  },
) {
  const formData = new FormData();
  Object.entries(input).forEach(([key, value]) => {
    if (value !== undefined) formData.append(key, value instanceof File ? value : String(value));
  });
  const token = typeof window === 'undefined' ? null : window.localStorage.getItem(TOKEN_STORAGE_KEY);
  const response = await uploadFetch(`${getApiBaseUrl()}/api/communications/events/${id}/payments`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.success) {
    throw new Error(json?.error?.message || `Request failed with status ${response.status}`);
  }
  return json.data as EventRecord;
}

export async function downloadEventPaymentReceipt(eventId: string, paymentId: string, fileName: string) {
  const token = typeof window === 'undefined' ? null : window.localStorage.getItem(TOKEN_STORAGE_KEY);
  const response = await fetch(
    `${getApiBaseUrl()}/api/communications/events/${eventId}/payments/${paymentId}/receipt`,
    { headers: token ? { Authorization: `Bearer ${token}` } : {} },
  );
  if (!response.ok) {
    const json = await response.json().catch(() => null);
    throw new Error(json?.error?.message || `Download failed with status ${response.status}`);
  }
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function listNotifications(params: { page?: number; limit?: number; unreadOnly?: boolean } = {}) {
  const { data } = await apiRequest<NotificationPage>(
    `/api/notifications${queryString(params)}`,
  );
  return data;
}

export async function getUnreadNotificationCount() {
  const { data } = await apiRequest<{ unreadCount: number }>('/api/notifications/unread-count');
  return data.unreadCount;
}

export interface NotificationNavBadges {
  unreadCount: number;
  badges: { href: string; count: number }[];
}

export async function getUnreadNavBadges() {
  const { data } = await apiRequest<NotificationNavBadges>('/api/notifications/nav-badges');
  return data;
}

export async function markNotificationRead(id: string) {
  const { data } = await apiRequest<NotificationRecord>(`/api/notifications/${id}/read`, {
    method: 'PATCH',
  });
  return data;
}

export async function markAllNotificationsRead() {
  const { data } = await apiRequest<{ updated: number }>('/api/notifications/read-all', {
    method: 'POST',
  });
  return data;
}

export async function deleteNotification(id: string) {
  const { data } = await apiRequest<{ deleted: boolean }>(`/api/notifications/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return data;
}

export async function clearAllNotifications() {
  const { data } = await apiRequest<{ deleted: number }>('/api/notifications', {
    method: 'DELETE',
  });
  return data;
}

export async function markNotificationsReadForPaths(paths: string[]) {
  const { data } = await apiRequest<{ updated: number }>('/api/notifications/read-for-paths', {
    method: 'POST',
    body: { paths },
  });
  return data;
}

export async function getSecretariatDashboard() {
  const { data } = await apiRequest<{
    applications: number;
    applicationsAwaitingReview: number;
    applicationsProcessed: number;
    qualifiedCandidates: number;
    nextEvent: { title: string; startsAt: string; location: string } | null;
    batchesAwaitingApproval: number;
    approvedBatches: number;
    finalizedBatches: number;
    admittedCandidates: number;
    enrolledCandidates: number;
    activeStudents: number;
    totalStudents: number;
    pendingRequisitions: number;
    completedRequisitions: number;
    pendingEvents: number;
    completedEvents: number;
    announcements: number;
    unreadNotifications: number;
    archivedDocuments: number;
  }>('/api/communications/dashboard');
  return data;
}
