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
