import { apiRequest } from './api';
import type { AcademicYear } from './academic-years-api';

export type SlotKind = 'CLASS' | 'EXAM';
export type SlotMode = 'IN_PERSON' | 'ONLINE' | 'HYBRID';
export type SlotStatus = 'DRAFT' | 'PUBLISHED';

export interface TimetableSlot {
  id: string;
  kind: SlotKind;
  dayOfWeek: number | null;
  day: string | null;
  examDate: string | null;
  startTime: string;
  endTime: string;
  venue: string | null;
  mode: SlotMode;
  meetingUrl: string | null;
  notes: string | null;
  status: SlotStatus;
  publishedAt: string | null;
  updatedAt: string;
  lecturer: { id: string; name: string } | null;
  classId: string;
  course: { id: string; code: string; title: string };
  term: { id: string; name: string; semester: string };
  intake: { id: string; name: string } | null;
  programme: { id: string; code: string; name: string };
  yearProgramId: string;
}

export interface YearTimetable {
  slots: TimetableSlot[];
  lecturers: { id: string; name: string }[];
  courseLecturers: Record<string, string[]>;
}

export interface MyTimetable {
  slots: TimetableSlot[];
  terms: { id: string; name: string; semester: string; startDate: string | null; endDate: string | null; year: { name: string } | null }[];
}

export interface SlotInput {
  classId: string;
  kind: SlotKind;
  dayOfWeek?: number | null;
  examDate?: string | null;
  startTime: string;
  endTime: string;
  venue?: string | null;
  mode: SlotMode;
  meetingUrl?: string | null;
  lecturerId?: string | null;
  notes?: string | null;
}

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const MODE_LABELS: Record<SlotMode, string> = { IN_PERSON: 'In person', ONLINE: 'Online', HYBRID: 'Hybrid' };

const base = '/api/timetable';

export async function getAcademicYearDetail(id: string) {
  return (await apiRequest<AcademicYear>(`/api/academic-years/${encodeURIComponent(id)}`)).data;
}
export async function getYearTimetable(yearId: string) {
  return (await apiRequest<YearTimetable>(`${base}/years/${encodeURIComponent(yearId)}`)).data;
}
export async function createTimetableSlot(yearId: string, input: SlotInput) {
  return (await apiRequest<TimetableSlot>(`${base}/years/${encodeURIComponent(yearId)}/slots`, { method: 'POST', body: input })).data;
}
export async function updateTimetableSlot(slotId: string, input: SlotInput) {
  return (await apiRequest<TimetableSlot>(`${base}/slots/${encodeURIComponent(slotId)}`, { method: 'PATCH', body: input })).data;
}
export async function deleteTimetableSlot(slotId: string) {
  await apiRequest<{ id: string }>(`${base}/slots/${encodeURIComponent(slotId)}`, { method: 'DELETE' });
}
export async function publishTimetable(yearId: string, scope: { yearIntakeId?: string | null; yearProgramId?: string | null; termId?: string | null } = {}) {
  return (
    await apiRequest<{ published: number; classes: number; exams: number }>(`${base}/years/${encodeURIComponent(yearId)}/publish`, {
      method: 'POST',
      body: scope,
    })
  ).data;
}
export async function getMyTimetable() {
  return (await apiRequest<MyTimetable>(`${base}/mine`)).data;
}

export const toMinutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
