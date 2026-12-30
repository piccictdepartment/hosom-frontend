import { apiRequest } from './api';

export interface SecretariatReport {
  generatedAt: string;
  period: { from?: string; to?: string };
  summary: {
    applications: number;
    admissionBatches: number;
    activeStudents: number;
    requisitions: number;
    requestedAmount: number;
    paidAmount: number;
  };
  charts: {
    applicationStatuses: { label: string; value: number }[];
    admissionBatches: { label: string; value: number }[];
    activeStudentsByProgramme: { label: string; value: number }[];
    requisitionStatuses: {
      label: string;
      value: number;
      requestedAmount: number;
      paidAmount: number;
    }[];
  };
  archive: {
    applicationDocuments: number;
    institutionalDocuments: number;
    requisitionDocuments: number;
    paymentReceipts: number;
  };
}

export async function getSecretariatReport(period: { from?: string; to?: string }) {
  const params = new URLSearchParams();
  if (period.from) params.set('from', period.from);
  if (period.to) params.set('to', period.to);
  const suffix = params.size ? `?${params.toString()}` : '';
  const { data } = await apiRequest<SecretariatReport>(`/api/reports/secretariat${suffix}`);
  return data;
}

export interface AdministrationReport {
  generatedAt: string;
  period: { from?: string; to?: string };
  summary: {
    staffAccounts: number;
    staffProfiles: number;
    missingProfiles: number;
    records: number;
    approvalActions: number;
    requisitions: number;
    keptDocuments: number;
    events: number;
    announcements: number;
    requestedAmount: number;
    paidAmount: number;
  };
  charts: {
    staffStatuses: { label: string; value: number }[];
    staffDepartments: { label: string; value: number }[];
    recordStatuses: { label: string; value: number }[];
    recordCategories: { label: string; value: number }[];
    approvalActions: { label: string; value: number }[];
    requisitionStatuses: { label: string; value: number; requestedAmount: number; paidAmount: number }[];
    eventStatuses: { label: string; value: number }[];
    announcementStatuses: { label: string; value: number }[];
  };
}

export async function getAdministrationReport(period: { from?: string; to?: string }) {
  const params = new URLSearchParams();
  if (period.from) params.set('from', period.from);
  if (period.to) params.set('to', period.to);
  const suffix = params.size ? `?${params.toString()}` : '';
  const { data } = await apiRequest<AdministrationReport>(`/api/reports/administration${suffix}`);
  return data;
}
