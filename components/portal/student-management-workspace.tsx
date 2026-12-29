'use client';

import { WorkDialog } from './work-dialog';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import {
  createStudent,
  listStudents,
  updateStudent,
  updateStudentStatus,
  type StudentInput,
  type StudentRecord,
} from '@/lib/api';

const pageSize = 20;
const studentStatuses: StudentRecord['status'][] = [
  'PENDING',
  'ACTIVE',
  'INACTIVE',
  'SUSPENDED',
  'GRADUATED',
  'WITHDRAWN',
];

const emptyForm: StudentInput = {
  firstName: '',
  middleName: '',
  surname: '',
  email: '',
  phone: '',
  password: '',
  studentNumber: '',
  status: 'PENDING',
  gender: '',
  dateOfBirth: '',
  nationality: '',
  address: '',
  district: '',
  guardianName: '',
  guardianPhone: '',
  program: '',
  intake: '',
  yearOfStudy: null,
  modeOfLearning: '',
};

function fullName(student: StudentRecord) {
  return [
    student.user?.firstName,
    student.user?.middleName,
    student.user?.surname,
  ].filter(Boolean).join(' ') || 'Unnamed student';
}

function formFromStudent(student: StudentRecord): StudentInput {
  return {
    firstName: student.user?.firstName ?? '',
    middleName: student.user?.middleName ?? '',
    surname: student.user?.surname ?? '',
    email: student.user?.email ?? '',
    phone: student.user?.phone ?? '',
    studentNumber: student.studentNumber ?? '',
    status: student.status,
    gender: student.gender ?? '',
    dateOfBirth: student.dateOfBirth?.slice(0, 10) ?? '',
    nationality: student.nationality ?? '',
    address: student.address ?? '',
    district: student.district ?? '',
    guardianName: student.guardianName ?? '',
    guardianPhone: student.guardianPhone ?? '',
    program: student.program ?? '',
    intake: student.intake ?? '',
    yearOfStudy: student.yearOfStudy,
    modeOfLearning: student.modeOfLearning ?? '',
  };
}

function clean(value?: string | null) {
  return value?.trim() || null;
}

export function StudentManagementWorkspace() {
  const { token, demoMode } = useAuth();
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [programFilter, setProgramFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<StudentRecord | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<StudentInput>(emptyForm);
  const [reload, setReload] = useState(0);
  const [updatingStatus, setUpdatingStatus] = useState('');

  useEffect(() => {
    if (!token || demoMode) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError('');
      listStudents({
        page,
        limit: pageSize,
        search: search.trim() || undefined,
        status: (statusFilter || undefined) as StudentRecord['status'] | undefined,
        program: programFilter.trim() || undefined,
      })
        .then((result) => {
          if (!active) return;
          setStudents(result.students);
          setTotal(result.pagination.total);
        })
        .catch((reason: unknown) => {
          if (active) setError(reason instanceof Error ? reason.message : 'Unable to load student records.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [demoMode, token, page, search, statusFilter, programFilter, reload]);

  function startCreate() {
    setEditing(null);
    setForm(emptyForm);
    setShowForm(true);
    setError('');
    setNotice('');
  }

  function startEdit(student: StudentRecord) {
    setEditing(student);
    setForm(formFromStudent(student));
    setShowForm(true);
    setError('');
    setNotice('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    const input: StudentInput = {
      firstName: form.firstName.trim(),
      middleName: clean(form.middleName),
      surname: form.surname.trim(),
      email: form.email.trim(),
      phone: clean(form.phone),
      ...(editing ? {} : { password: form.password?.trim() }),
      studentNumber: clean(form.studentNumber),
      status: form.status ?? 'PENDING',
      gender: clean(form.gender),
      dateOfBirth: clean(form.dateOfBirth),
      nationality: clean(form.nationality),
      address: clean(form.address),
      district: clean(form.district),
      guardianName: clean(form.guardianName),
      guardianPhone: clean(form.guardianPhone),
      program: clean(form.program),
      intake: clean(form.intake),
      yearOfStudy: form.yearOfStudy ?? null,
      modeOfLearning: clean(form.modeOfLearning),
    };
    try {
      if (editing) {
        await updateStudent(editing.id, input);
        setNotice('Student record updated.');
      } else {
        await createStudent(input);
        setNotice('Student record created.');
        setPage(1);
      }
      setShowForm(false);
      setEditing(null);
      setReload((value) => value + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save the student record.');
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(student: StudentRecord, status: StudentRecord['status']) {
    setUpdatingStatus(student.id);
    setError('');
    setNotice('');
    try {
      await updateStudentStatus(student.id, status);
      setNotice(`${fullName(student)}'s status was updated.`);
      setReload((value) => value + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update student status.');
    } finally {
      setUpdatingStatus('');
    }
  }

  function setText<K extends keyof StudentInput>(key: K, value: StudentInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  return (
    <section className="connected-workspace">
      <header className="connected-heading">
        <div>
          <p className="eyebrow">STUDENT ADMINISTRATION · LIVE RECORDS</p>
          <h1>Manage Students</h1>
          <p>Search, register and maintain student records connected to the student directory.</p>
        </div>
        <button className="connected-primary" type="button" onClick={startCreate}>Add student</button>
      </header>

      {error && <div className="connected-error" role="alert">{error}</div>}
      {notice && <div className="connected-notice" role="status">{notice}</div>}
      {(!token || demoMode) && (
        <div className="connected-panel connected-empty">Sign in to manage live student records.</div>
      )}

      {showForm && token && !demoMode && (
        <WorkDialog title={editing ? 'Edit student' : 'Add student'} busy={saving} error={error} onDismiss={() => setShowForm(false)}>
        <section className="connected-panel connected-form-panel">
          <div className="connected-panel-heading">
            <div>
              <h2>{editing ? `Update ${fullName(editing)}` : 'Register a student'}</h2>
              <span>Student and contact details are saved to the live directory.</span>
            </div>
          </div>
          <form className="connected-form" onSubmit={submit}>
            <label>First name<input required maxLength={100} value={form.firstName} onChange={(event) => setText('firstName', event.target.value)} /></label>
            <label>Middle name<input maxLength={100} value={form.middleName ?? ''} onChange={(event) => setText('middleName', event.target.value)} /></label>
            <label>Surname<input required maxLength={100} value={form.surname} onChange={(event) => setText('surname', event.target.value)} /></label>
            <label>Email address<input required type="email" maxLength={254} value={form.email} onChange={(event) => setText('email', event.target.value)} /></label>
            <label>Phone<input maxLength={30} value={form.phone ?? ''} onChange={(event) => setText('phone', event.target.value)} /></label>
            {!editing && <label>Temporary password<input required type="password" minLength={8} maxLength={128} autoComplete="new-password" value={form.password ?? ''} onChange={(event) => setText('password', event.target.value)} /><small>Share this initial password securely with the student.</small></label>}
            <label>Student number<input maxLength={50} placeholder="Auto-generated if left blank" value={form.studentNumber ?? ''} onChange={(event) => setText('studentNumber', event.target.value)} /></label>
            <label>Programme<input maxLength={100} value={form.program ?? ''} onChange={(event) => setText('program', event.target.value)} /></label>
            <label>Intake<input maxLength={60} value={form.intake ?? ''} onChange={(event) => setText('intake', event.target.value)} /></label>
            <label>Status<select value={form.status ?? 'PENDING'} onChange={(event) => setText('status', event.target.value as StudentRecord['status'])}>{studentStatuses.map((status) => <option value={status} key={status}>{status.replaceAll('_', ' ')}</option>)}</select></label>
            <label>Gender<input maxLength={20} value={form.gender ?? ''} onChange={(event) => setText('gender', event.target.value)} /></label>
            <label>Date of birth<input type="date" value={form.dateOfBirth ?? ''} onChange={(event) => setText('dateOfBirth', event.target.value)} /></label>
            <label>Nationality<input maxLength={80} value={form.nationality ?? ''} onChange={(event) => setText('nationality', event.target.value)} /></label>
            <label>District<input maxLength={100} value={form.district ?? ''} onChange={(event) => setText('district', event.target.value)} /></label>
            <label>Year of study<input type="number" min={1} max={10} value={form.yearOfStudy ?? ''} onChange={(event) => setText('yearOfStudy', event.target.value ? Number(event.target.value) : null)} /></label>
            <label>Mode of learning<input maxLength={40} value={form.modeOfLearning ?? ''} onChange={(event) => setText('modeOfLearning', event.target.value)} /></label>
            <label>Guardian name<input maxLength={100} value={form.guardianName ?? ''} onChange={(event) => setText('guardianName', event.target.value)} /></label>
            <label>Guardian phone<input maxLength={30} value={form.guardianPhone ?? ''} onChange={(event) => setText('guardianPhone', event.target.value)} /></label>
            <label className="connected-form-wide">Address<textarea rows={2} maxLength={255} value={form.address ?? ''} onChange={(event) => setText('address', event.target.value)} /></label>
            <div className="connected-form-actions connected-form-wide">
              <button className="connected-secondary" type="button" disabled={saving} onClick={() => setShowForm(false)}>Cancel</button>
              <button className="connected-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create student'}</button>
            </div>
          </form>
        </section>
        </WorkDialog>
      )}

      {token && !demoMode && (
        <>
          <nav className="sw-shortcuts" aria-label="Student status">
            {['', ...studentStatuses].map(status => <button key={status} aria-pressed={statusFilter === status}
              onClick={() => {setPage(1); setStatusFilter(status);}}>
              {status ? status.charAt(0) + status.slice(1).toLowerCase() : 'All students'}
            </button>)}
          </nav>
        <section className="mc-register">
          <div className="mc-register-heading">
            <div>
              <p className="eyebrow">STUDENT DIRECTORY</p>
              <h2>Student records</h2>
              <span>{loading ? 'Loading records…' : `${total.toLocaleString()} matching records`}</span>
            </div>
            <div className="mc-filters">
              <label><span className="sr-only">Search students</span><input type="search" value={search} placeholder="Name, number or email" onChange={(event) => { setPage(1); setSearch(event.target.value); }} /></label>
              <label><span className="sr-only">Filter by status</span><select value={statusFilter} onChange={(event) => { setPage(1); setStatusFilter(event.target.value); }}><option value="">All statuses</option>{studentStatuses.map((status) => <option value={status} key={status}>{status.replaceAll('_', ' ')}</option>)}</select></label>
              <label><span className="sr-only">Filter by programme</span><input value={programFilter} placeholder="Programme" onChange={(event) => { setPage(1); setProgramFilter(event.target.value); }} /></label>
            </div>
          </div>
          <div className="mc-table-scroll">
            <table>
              <thead><tr><th>Student</th><th>Student number</th><th>Programme / intake</th><th>Contact</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {loading ? (
                  <tr><td className="mc-empty" colSpan={6}>Loading student records…</td></tr>
                ) : students.length ? students.map((student) => (
                  <tr key={student.id}>
                    <td><strong>{fullName(student)}</strong></td>
                    <td>{student.studentNumber || '—'}</td>
                    <td>{[student.program, student.intake].filter(Boolean).join(' · ') || '—'}</td>
                    <td>{student.user?.email || '—'}{student.user?.phone ? <><br />{student.user.phone}</> : null}</td>
                    <td><span className={`mc-status${student.status === 'ACTIVE' || student.status === 'GRADUATED' ? ' mc-status-good' : ''}`}>{student.status.replaceAll('_', ' ')}</span></td>
                    <td className="student-record-actions">
                      <button className="mc-row-action" type="button" onClick={() => startEdit(student)}>Edit</button>
                      <select aria-label={`Change status for ${fullName(student)}`} disabled={updatingStatus === student.id} value={student.status} onChange={(event) => void changeStatus(student, event.target.value as StudentRecord['status'])}>
                        {studentStatuses.map((status) => <option value={status} key={status}>{status.replaceAll('_', ' ')}</option>)}
                      </select>
                    </td>
                  </tr>
                )) : (
                  <tr><td className="mc-empty" colSpan={6}>{search || statusFilter || programFilter ? 'No students match these filters.' : 'No student records yet. Add a student to begin.'}</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="student-directory-pagination">
            <span>Page {page} of {pageCount}</span>
            <div>
              <button className="connected-secondary" type="button" disabled={loading || page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button>
              <button className="connected-secondary" type="button" disabled={loading || page >= pageCount} onClick={() => setPage((current) => current + 1)}>Next</button>
            </div>
          </div>
        </section>
        </>
      )}
    </section>
  );
}
