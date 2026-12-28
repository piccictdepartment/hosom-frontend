import { ApiClientError, apiRequest, getApiBaseUrl, getStoredToken, type BackendRole } from './api';

// ---------- Shared ----------

export interface PersonRef {
  id: string;
  firstName: string;
  surname: string;
  email?: string;
  role?: BackendRole;
}

export const ROLE_LABELS: Record<BackendRole, string> = {
  STUDENT: 'Student',
  LECTURER: 'Lecturer',
  SECRETARIAT: 'Secretariat',
  FINANCE: 'Finance',
  ADMINISTRATION: 'Administration',
  HEAD_OF_PROGRAMS: 'Head of Programs',
  HEAD_OF_HOSOM: 'Head of HOSOM',
  DIRECTOR: 'Director',
  MEDIA: 'ICT / Media',
  SYSTEM_ADMIN: 'System Admin',
};

export const ALL_BACKEND_ROLES = Object.keys(ROLE_LABELS) as BackendRole[];

/** Error text including the first field-level validation message, when there is one. */
export function describeError(error: unknown) {
  if (error instanceof ApiClientError) {
    const details = (error as ApiClientError & { details?: { field?: string; message?: string }[] }).details;
    const first = Array.isArray(details) ? details[0] : undefined;
    return first?.message ? `${error.message}: ${first.message}` : error.message;
  }
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatDuration(seconds: number) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days) return `${days}d ${hours}h`;
  if (hours) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

/** Downloads an authenticated file (CSV, backup) through a temporary object URL. */
export async function downloadAuthenticated(path: string, fallbackName: string) {
  const token = getStoredToken();
  const response = await fetch(`${getApiBaseUrl()}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!response.ok) {
    const json = await response.json().catch(() => null);
    throw new ApiClientError(response.status, json?.error?.code || 'DOWNLOAD_FAILED', json?.error?.message || 'The download failed.');
  }
  const disposition = response.headers.get('content-disposition') ?? '';
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Builds and downloads a CSV from rows of plain values. */
export function downloadCsv(fileName: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]!);
  const cell = (value: unknown) => {
    const text = value === null || value === undefined ? '' : String(value);
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const csv = [headers.join(','), ...rows.map((row) => headers.map((key) => cell(row[key])).join(','))].join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

// ---------- Overview ----------

export type AuditOutcome = 'SUCCESS' | 'FAILURE' | 'DENIED';

export interface AuditEvent {
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  actorRole: BackendRole | null;
  action: string;
  resource: string;
  resourceId: string | null;
  method: string | null;
  path: string | null;
  statusCode: number | null;
  outcome: AuditOutcome;
  summary: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  actor: (PersonRef & { email?: string; role: BackendRole }) | null;
}

export interface DailyActivity {
  date: string;
  events: number;
  signIns: number;
  failures: number;
}

export interface AttentionItem {
  level: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  section: string;
}

export interface BackupRecord {
  id: string;
  fileName: string | null;
  sizeBytes: number;
  checksum: string | null;
  tableCount: number;
  rowCount: number;
  status: 'RUNNING' | 'COMPLETED' | 'FAILED';
  note: string | null;
  errorMessage: string | null;
  verifiedAt: string | null;
  verifiedOk: boolean | null;
  createdAt: string;
  completedAt: string | null;
  createdBy: PersonRef | null;
}

export interface AdminOverview {
  generatedAt: string;
  users: {
    total: number;
    active: number;
    inactive: number;
    newLast30Days: number;
    signedInLast7Days: number;
    neverSignedIn: number;
    byRole: { role: BackendRole; total: number; active: number }[];
  };
  sessions: { active: number };
  academic: {
    programs: number;
    activePrograms: number;
    courses: number;
    coursesWithoutLecturer: number;
    students: number;
    studentsByStatus: { status: string; count: number }[];
    currentPeriod: {
      id: string;
      name: string;
      academicYear: string;
      enrollments: number;
      programEnrollments: number;
      courses: number;
    } | null;
  };
  security: { failedSignIns24h: number; denied24h: number; events24h: number; lockouts: number };
  activity: DailyActivity[];
  recentEvents: AuditEvent[];
  backups: { count: number; latest: BackupRecord | null; ageDays: number | null };
  integrations: { emailConfigured: boolean; byStatus: { status: string; count: number }[] };
  staff: { withoutProfile: number };
  mail: { drafts: number };
  system: {
    maintenance: boolean;
    environment: string;
    uptimeSeconds: number;
    nodeVersion: string;
    memoryMb: number;
    dbLatencyMs: number;
    storage: { bytes: number; files: number };
  };
  attention: AttentionItem[];
}

export async function getAdminOverview() {
  return (await apiRequest<AdminOverview>('/api/admin/overview')).data;
}

// ---------- Staff ----------

export type StaffStatus = 'ACTIVE' | 'ON_LEAVE' | 'SUSPENDED' | 'EXITED';
export type EmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'VOLUNTEER';

export interface StaffProfile {
  id: string;
  userId: string;
  staffNumber: string;
  department: string;
  designation: string;
  employmentType: EmploymentType;
  status: StaffStatus;
  startDate: string | null;
  officeLocation: string | null;
  phoneExtension: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StaffMember {
  id: string;
  firstName: string;
  middleName: string | null;
  surname: string;
  email: string;
  phone: string | null;
  role: BackendRole;
  isActive: boolean;
  loggedInAt: string | null;
  createdAt: string;
  staffProfile: StaffProfile | null;
}

export interface StaffDirectory {
  staff: StaffMember[];
  departments: { name: string; count: number }[];
  summary: Record<StaffStatus | 'NO_PROFILE' | 'total', number>;
}

export interface StaffProfileInput {
  staffNumber?: string;
  department: string;
  designation: string;
  employmentType: EmploymentType;
  status: StaffStatus;
  startDate: string | null;
  officeLocation: string | null;
  phoneExtension: string | null;
  notes: string | null;
}

export async function listStaff(params: { search?: string; department?: string; status?: string; role?: string } = {}) {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value) as [string, string][]);
  return (await apiRequest<StaffDirectory>(`/api/admin/staff${query.size ? `?${query}` : ''}`)).data;
}
export async function createStaffProfile(userId: string, input: StaffProfileInput) {
  return (await apiRequest<StaffProfile>('/api/admin/staff', { method: 'POST', body: { userId, ...input } })).data;
}
export async function updateStaffProfile(id: string, input: Partial<StaffProfileInput>) {
  return (await apiRequest<StaffProfile>(`/api/admin/staff/${id}`, { method: 'PATCH', body: input })).data;
}
export async function deleteStaffProfile(id: string) {
  await apiRequest<void>(`/api/admin/staff/${id}`, { method: 'DELETE' });
}

// ---------- Security & sessions ----------

export interface SessionRecord {
  id: string;
  userId: string;
  userAgent: string | null;
  ipAddress: string | null;
  lastUsedAt: string | null;
  expiresAt: string;
  createdAt: string;
  isCurrent: boolean;
  user: PersonRef & { email: string; role: BackendRole; isActive: boolean };
}

export interface SecuritySummary {
  stats: { activeSessions: number; idleSessions: number; revoked24h: number; failures24h: number; lockouts: number; neverSignedIn: number };
  policy: { idleTimeoutMinutes: number; sessionLifetime: string; lockoutThreshold: number; lockoutMinutes: number };
  lockouts: { email: string; failures: number; lastFailureAt: string; unlocksAt: string; ipAddresses: string[] }[];
  recentFailures: { id: string; actorEmail: string | null; summary: string | null; outcome: AuditOutcome; ipAddress: string | null; userAgent: string | null; createdAt: string }[];
  inactiveAccounts: (PersonRef & { email: string; role: BackendRole; updatedAt: string })[];
  dormantStaff: (PersonRef & { email: string; role: BackendRole; loggedInAt: string | null; createdAt: string })[];
}

export async function getSecuritySummary() {
  return (await apiRequest<SecuritySummary>('/api/admin/security')).data;
}
export async function listActiveSessions(params: { search?: string; role?: string } = {}) {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value) as [string, string][]);
  return (await apiRequest<SessionRecord[]>(`/api/admin/security/sessions${query.size ? `?${query}` : ''}`)).data;
}
export async function revokeSession(id: string) {
  await apiRequest<void>(`/api/admin/security/sessions/${id}/revoke`, { method: 'POST' });
}
export async function revokeUserSessions(userId: string) {
  return (await apiRequest<{ revoked: number }>(`/api/admin/security/users/${userId}/revoke-sessions`, { method: 'POST' })).data;
}
export async function unlockSignIn(email: string) {
  await apiRequest<unknown>('/api/admin/security/lockouts/unlock', { method: 'POST', body: { email } });
}

// ---------- Audit trail ----------

export interface AuditFilters {
  search?: string;
  resource?: string;
  outcome?: AuditOutcome | '';
  from?: string;
  to?: string;
}

export interface AuditPage {
  rows: AuditEvent[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface AuditStats {
  total: number;
  last24h: number;
  failures24h: number;
  denied24h: number;
  oldestAt: string | null;
  retentionDays: number;
  resources: string[];
  week: { byResource: { resource: string; count: number }[]; byOutcome: { outcome: AuditOutcome; count: number }[] };
}

function auditQuery(filters: AuditFilters, extra: Record<string, string> = {}) {
  const query = new URLSearchParams(extra);
  for (const [key, value] of Object.entries(filters)) {
    if (!value) continue;
    // Date inputs give a day; send the whole day for "to".
    if (key === 'from') query.set(key, new Date(`${value}T00:00:00`).toISOString());
    else if (key === 'to') query.set(key, new Date(`${value}T23:59:59.999`).toISOString());
    else query.set(key, value);
  }
  return query;
}

export async function listAuditEvents(filters: AuditFilters, page = 1, pageSize = 50): Promise<AuditPage> {
  const response = await apiRequest<AuditEvent[]>(`/api/audit-logs?${auditQuery(filters, { page: String(page), pageSize: String(pageSize) })}`);
  const meta = response.meta as unknown as { page: number; pageSize: number; total: number; totalPages: number };
  return { rows: response.data, ...meta };
}
export async function getAuditStats() {
  return (await apiRequest<AuditStats>('/api/audit-logs/stats')).data;
}
export async function exportAuditCsv(filters: AuditFilters) {
  await downloadAuthenticated(`/api/audit-logs/export.csv?${auditQuery(filters)}`, 'audit-trail.csv');
}
export async function purgeAuditEvents() {
  return (await apiRequest<{ deleted: number; cutoff: string }>('/api/audit-logs/purge', { method: 'POST', body: {} })).data;
}

// ---------- Settings ----------

export type SettingValue = string | number | boolean;

export interface SystemSetting {
  key: string;
  label: string;
  category: string;
  type: 'string' | 'text' | 'number' | 'boolean' | 'select' | 'email' | 'url';
  defaultValue: SettingValue;
  value: SettingValue;
  description: string;
  options?: string[];
  min?: number;
  max?: number;
  isDefault: boolean;
  updatedAt: string | null;
  updatedBy: PersonRef | null;
}

export interface SettingsPayload {
  settings: SystemSetting[];
  environment: { key: string; label: string; value: string }[];
}

export async function getSettings() {
  return (await apiRequest<SettingsPayload>('/api/admin/settings')).data;
}
export async function saveSettings(values: Record<string, SettingValue>) {
  return (await apiRequest<SettingsPayload>('/api/admin/settings', { method: 'PUT', body: { values } })).data;
}
export async function resetSetting(key: string) {
  return (await apiRequest<SettingsPayload>(`/api/admin/settings/${encodeURIComponent(key)}`, { method: 'DELETE' })).data;
}

// ---------- Integrations ----------

export type IntegrationCategory = 'EMAIL' | 'PAYMENTS' | 'VIDEO' | 'STORAGE' | 'SMS' | 'IDENTITY' | 'OTHER';
export type IntegrationStatus = 'PLANNED' | 'CONFIGURED' | 'CONNECTED' | 'DISABLED' | 'ERROR';

export interface IntegrationRecord {
  id: string;
  key: string;
  name: string;
  category: IntegrationCategory;
  provider: string | null;
  status: IntegrationStatus;
  endpointUrl: string | null;
  owner: string | null;
  notes: string | null;
  lastCheckedAt: string | null;
  lastCheckOk: boolean | null;
  lastCheckMessage: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: PersonRef | null;
}

export interface IntegrationInput {
  key?: string;
  name: string;
  category: IntegrationCategory;
  provider: string | null;
  status: IntegrationStatus;
  endpointUrl: string | null;
  owner: string | null;
  notes: string | null;
}

export interface IntegrationsPayload {
  registered: IntegrationRecord[];
  services: { key: string; name: string; category: string; status: IntegrationStatus; detail: string }[];
}

export async function listIntegrations() {
  return (await apiRequest<IntegrationsPayload>('/api/admin/integrations')).data;
}
export async function createIntegration(input: IntegrationInput) {
  return (await apiRequest<IntegrationRecord>('/api/admin/integrations', { method: 'POST', body: input })).data;
}
export async function updateIntegration(id: string, input: Partial<IntegrationInput>) {
  // The key identifies an integration and cannot change.
  const body = { ...input };
  delete body.key;
  return (await apiRequest<IntegrationRecord>(`/api/admin/integrations/${id}`, { method: 'PATCH', body })).data;
}
export async function checkIntegration(id: string) {
  return (await apiRequest<IntegrationRecord>(`/api/admin/integrations/${id}/check`, { method: 'POST' })).data;
}
export async function deleteIntegration(id: string) {
  await apiRequest<void>(`/api/admin/integrations/${id}`, { method: 'DELETE' });
}

// ---------- Backups ----------

export interface BackupsPayload {
  backups: BackupRecord[];
  summary: { total: number; completed: number; failed: number; totalBytes: number; latestAt: string | null; directory: string };
}

export async function listBackups() {
  return (await apiRequest<BackupsPayload>('/api/admin/backups')).data;
}
export async function createBackup(note: string | null) {
  return (await apiRequest<BackupRecord>('/api/admin/backups', { method: 'POST', body: { note } })).data;
}
export async function verifyBackup(id: string) {
  return (await apiRequest<{ backup: BackupRecord; ok: boolean; message: string }>(`/api/admin/backups/${id}/verify`, { method: 'POST' })).data;
}
export async function downloadBackup(backup: BackupRecord) {
  await downloadAuthenticated(`/api/admin/backups/${backup.id}/download`, backup.fileName ?? 'hosom-backup.json.gz');
}
export async function deleteBackup(id: string) {
  await apiRequest<void>(`/api/admin/backups/${id}`, { method: 'DELETE' });
}

// ---------- Mailer ----------

export type MailStatus = 'DRAFT' | 'SENDING' | 'SENT' | 'PARTIAL' | 'FAILED';

export interface MailMessage {
  id: string;
  subject: string;
  body: string;
  audienceRoles: string | null;
  roles: BackendRole[];
  status: MailStatus;
  sentCount: number;
  failedCount: number;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: PersonRef | null;
  _count: { recipients: number };
}

export interface MailRecipient {
  id: string;
  userId: string | null;
  email: string;
  name: string | null;
  status: 'PENDING' | 'SENT' | 'FAILED';
  error: string | null;
  sentAt: string | null;
}

export interface MailAudience {
  roles: BackendRole[];
  userIds: string[];
  activeOnly: boolean;
}

export interface MailerStatus {
  emailConfigured: boolean;
  fromAddress: string | null;
  fromName: string;
  maxRecipients: number;
  signature: string;
}

export async function getMailerStatus() {
  return (await apiRequest<MailerStatus>('/api/admin/mail/status')).data;
}
export async function listMail(status?: MailStatus) {
  return (await apiRequest<{ messages: MailMessage[]; counts: Partial<Record<MailStatus, number>> }>(`/api/admin/mail${status ? `?status=${status}` : ''}`)).data;
}
export async function getMail(id: string) {
  return (
    await apiRequest<MailMessage & { recipients: MailRecipient[]; individuals: { id: string; name: string; email: string }[] }>(`/api/admin/mail/${id}`)
  ).data;
}
export async function previewMailAudience(audience: MailAudience) {
  return (await apiRequest<{ count: number; sample: (PersonRef & { email: string; role: BackendRole })[] }>('/api/admin/mail/preview', { method: 'POST', body: audience })).data;
}
export async function createMailDraft(input: { subject: string; body: string } & MailAudience) {
  return (await apiRequest<MailMessage>('/api/admin/mail', { method: 'POST', body: input })).data;
}
export async function updateMailDraft(id: string, input: { subject: string; body: string } & MailAudience) {
  return (await apiRequest<MailMessage>(`/api/admin/mail/${id}`, { method: 'PATCH', body: input })).data;
}
export async function sendMail(id: string) {
  return (await apiRequest<MailMessage>(`/api/admin/mail/${id}/send`, { method: 'POST' })).data;
}
export async function duplicateMail(id: string) {
  return (await apiRequest<MailMessage>(`/api/admin/mail/${id}/duplicate`, { method: 'POST' })).data;
}
export async function deleteMail(id: string) {
  await apiRequest<void>(`/api/admin/mail/${id}`, { method: 'DELETE' });
}

// ---------- Reports ----------

export interface SystemReports {
  generatedAt: string;
  days: number;
  accounts: { role: string; total: number; active: number; inactive: number; signedInRecently: number; neverSignedIn: number; createdRecently: number }[];
  signIns: DailyActivity[];
  activity: { resource: string; success: number; failure: number; denied: number; total: number }[];
  topActors: { name: string; email: string; role: string; events: number }[];
  academic: { code: string; name: string; status: string; courses: number; programEnrolments: number; courseEnrolments: number }[];
  periods: { period: string; academicYear: string; current: string; offerings: number; programEnrolments: number; courseEnrolments: number; liveClasses: number }[];
  storage: { category: string; files: number; megabytes: number }[];
  backups: { createdAt: string; status: string; megabytes: number; rows: number; verified: string }[];
  integrations: { name: string; category: string; provider: string; status: string; lastCheck: string }[];
  staff: Record<string, string | number>[];
}

export async function getSystemReports(days: number) {
  return (await apiRequest<SystemReports>(`/api/admin/reports?days=${days}`)).data;
}
