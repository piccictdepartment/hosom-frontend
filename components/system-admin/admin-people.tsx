'use client';

import Link from 'next/link';
import { useMemo, useState, type FormEvent } from 'react';
import { LecturerDialog, LecturerHero, LecturerNote, LecturerStats, LecturerTable } from '@/components/lecturer/lecturer-pages';
import { Banner, EmptyState, LoadingState, StatusPill, useAction, useLoader } from '@/components/learning/shared';
import { DEPARTMENT_OPTIONS } from '@/lib/admin-users-api';
import { portalHref, type RoleSlug } from '@/lib/demo-data';
import { fullName } from '@/lib/learning-api';
import {
  ALL_BACKEND_ROLES,
  createStaffProfile,
  deleteStaffProfile,
  describeError,
  listStaff,
  ROLE_LABELS,
  updateStaffProfile,
  type EmploymentType,
  type StaffMember,
  type StaffProfileInput,
  type StaffStatus,
} from '@/lib/system-admin-api';
import { LabelledBars, useConfirm } from './admin-shared';

const STAFF_STATUS_LABELS: Record<StaffStatus | 'NO_PROFILE', string> = {
  ACTIVE: 'Active',
  ON_LEAVE: 'On leave',
  SUSPENDED: 'Suspended',
  EXITED: 'Exited',
  NO_PROFILE: 'No profile',
};
const EMPLOYMENT_LABELS: Record<EmploymentType, string> = {
  FULL_TIME: 'Full time',
  PART_TIME: 'Part time',
  CONTRACT: 'Contract',
  VOLUNTEER: 'Volunteer',
};

// ---------------------------------------------------------------- Staff

export function StaffManagementLive({ role }: { role: RoleSlug }) {
  const staff = useLoader(() => listStaff());
  const action = useAction();
  const { confirm, dialog } = useConfirm();
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [status, setStatus] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [editing, setEditing] = useState<StaffMember | null>(null);

  const data = staff.data;
  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (data?.staff ?? []).filter((member) => {
      const profile = member.staffProfile;
      if (roleFilter && member.role !== roleFilter) return false;
      if (department && profile?.department !== department) return false;
      if (status === 'NO_PROFILE' ? profile : status && profile?.status !== status) return false;
      if (!term) return true;
      return [fullName(member), member.email, profile?.staffNumber, profile?.designation, profile?.department]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term));
    });
  }, [data, search, department, status, roleFilter]);

  const departmentOptions = useMemo(
    () => [...new Set([...DEPARTMENT_OPTIONS, ...(data?.departments.map((row) => row.name) ?? [])])].sort(),
    [data],
  );

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '').trim();
    const input: StaffProfileInput = {
      department: text('department'),
      designation: text('designation'),
      employmentType: text('employmentType') as EmploymentType,
      status: text('status') as StaffStatus,
      startDate: text('startDate') ? new Date(`${text('startDate')}T00:00:00`).toISOString() : null,
      officeLocation: text('officeLocation') || null,
      phoneExtension: text('phoneExtension') || null,
      notes: text('notes') || null,
      ...(text('staffNumber') ? { staffNumber: text('staffNumber') } : {}),
    };
    const profile = editing.staffProfile;
    try {
      if (profile) await updateStaffProfile(profile.id, input);
      else await createStaffProfile(editing.id, input);
      action.setNotice(profile ? `Updated ${fullName(editing)}’s staff profile.` : `Created a staff profile for ${fullName(editing)}.`);
      action.setError('');
      setEditing(null);
      void staff.reload();
    } catch (error) {
      action.setError(describeError(error));
    }
  }

  const profile = editing?.staffProfile;
  const summary = data?.summary;

  return (
    <div className="lp-page sa-page">
      <h1>Staff Management</h1>
      <LecturerHero
        eyebrow="STAFF DIRECTORY · LIVE"
        title="Every staff account, with its department and designation."
        copy="Staff profiles hold HR details. Sign-in access and roles stay on the Users page, so the two can change independently."
        action={
          <Link className="lp-primary" href={portalHref(role, 'Users')}>
            + New staff account
          </Link>
        }
      />
      <LecturerStats
        items={[
          ['Staff accounts', summary?.total ?? '…'],
          ['Active', summary?.ACTIVE ?? '…'],
          ['On leave', summary?.ON_LEAVE ?? '…'],
          ['Missing a profile', summary?.NO_PROFILE ?? '…'],
        ]}
      />
      <Banner
        notice={action.notice}
        error={action.error || staff.error}
        onClear={() => {
          action.setNotice('');
          action.setError('');
        }}
      />

      <div className="sa-grid">
        <section className="lp-panel">
          <div className="lp-panel-heading">
            <h2>Directory</h2>
            <span>
              {rows.length} of {data?.staff.length ?? 0}
            </span>
          </div>
          <div className="sa-toolbar">
            <label>
              Search
              <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, email, staff number…" />
            </label>
            <label>
              Department
              <select value={department} onChange={(event) => setDepartment(event.target.value)}>
                <option value="">All departments</option>
                {data?.departments.map((row) => (
                  <option key={row.name} value={row.name}>
                    {row.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Status
              <select value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="">All statuses</option>
                {Object.entries(STAFF_STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Role
              <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}>
                <option value="">All roles</option>
                {ALL_BACKEND_ROLES.filter((value) => value !== 'STUDENT').map((value) => (
                  <option key={value} value={value}>
                    {ROLE_LABELS[value]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {staff.loading && !data ? (
            <LoadingState />
          ) : rows.length ? (
            <LecturerTable headings={['Staff member', 'Role', 'Staff no.', 'Department', 'Status', 'Actions']}>
              {rows.map((member) => {
                const row = member.staffProfile;
                return (
                  <tr key={member.id}>
                    <td>
                      <strong>{fullName(member)}</strong>
                      <small>{member.email}</small>
                    </td>
                    <td>
                      {ROLE_LABELS[member.role]}
                      {!member.isActive && <small>account inactive</small>}
                    </td>
                    <td className="sa-mono">{row?.staffNumber ?? '—'}</td>
                    <td>
                      {row ? (
                        <>
                          {row.department}
                          <small>
                            {row.designation} · {EMPLOYMENT_LABELS[row.employmentType]}
                          </small>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>{row ? <StatusPill status={row.status} label={STAFF_STATUS_LABELS[row.status]} /> : <StatusPill status="NONE" label="No profile" />}</td>
                    <td>
                      <div className="ll-row-actions">
                        <button type="button" className="lp-link" onClick={() => { action.setError(''); setEditing(member); }}>
                          {row ? 'Edit' : 'Create profile'}
                        </button>
                        {row && (
                          <button
                            type="button"
                            className="lp-link ll-danger-link"
                            onClick={() =>
                              confirm({
                                title: 'Remove staff profile?',
                                body: (
                                  <p>
                                    This deletes {fullName(member)}’s staff details ({row.staffNumber}). Their user account and sign-in stay as they are.
                                  </p>
                                ),
                                confirmLabel: 'Remove profile',
                                danger: true,
                                onConfirm: async () => {
                                  const ok = await action.run(() => deleteStaffProfile(row.id), 'Staff profile removed.');
                                  if (ok) await staff.reload();
                                },
                              })
                            }
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </LecturerTable>
          ) : (
            <EmptyState title="No staff match these filters">Clear a filter or search for another name.</EmptyState>
          )}
        </section>

        <section className="lp-panel">
          <div className="lp-panel-heading">
            <h2>Departments</h2>
            <span>{data?.departments.length ?? 0}</span>
          </div>
          <LabelledBars
            rows={(data?.departments ?? []).map((row) => ({ label: row.name, value: row.count }))}
            empty="No staff profiles yet. Create one from the directory to group staff by department."
          />
        </section>
      </div>

      <LecturerNote title="Profiles and permissions are separate">
        A staff profile never grants access. What someone can do is decided by their role on the Users page; changing a department or
        status here does not change their sign-in.
      </LecturerNote>

      {editing && (
        <LecturerDialog label={profile ? 'Edit staff profile' : 'Create staff profile'} onClose={() => setEditing(null)}>
          <h2>{fullName(editing)}</h2>
          <p className="lp-muted">
            {editing.email} · {ROLE_LABELS[editing.role]}
          </p>
          <Banner error={action.error} />
          <form className="lp-form" onSubmit={save}>
            <div className="lp-form-grid">
              <label>
                Staff number
                <input name="staffNumber" maxLength={40} defaultValue={profile?.staffNumber} placeholder="Assigned automatically" />
              </label>
              <label>
                Department
                <input name="department" required minLength={2} maxLength={100} list="sa-departments" defaultValue={profile?.department} />
                <datalist id="sa-departments">
                  {departmentOptions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </label>
              <label>
                Designation
                <input name="designation" required minLength={2} maxLength={120} defaultValue={profile?.designation} placeholder="Senior Lecturer" />
              </label>
              <label>
                Employment
                <select name="employmentType" defaultValue={profile?.employmentType ?? 'FULL_TIME'}>
                  {Object.entries(EMPLOYMENT_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Status
                <select name="status" defaultValue={profile?.status ?? 'ACTIVE'}>
                  {(['ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'EXITED'] as StaffStatus[]).map((value) => (
                    <option key={value} value={value}>
                      {STAFF_STATUS_LABELS[value]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Start date
                <input name="startDate" type="date" defaultValue={profile?.startDate?.slice(0, 10)} />
              </label>
              <label>
                Office
                <input name="officeLocation" maxLength={120} defaultValue={profile?.officeLocation ?? ''} />
              </label>
              <label>
                Phone extension
                <input name="phoneExtension" maxLength={20} defaultValue={profile?.phoneExtension ?? ''} />
              </label>
            </div>
            <label>
              Notes
              <textarea name="notes" rows={3} maxLength={2000} defaultValue={profile?.notes ?? ''} />
            </label>
            <div className="lp-actions">
              <button className="lp-primary" type="submit">
                {profile ? 'Save changes' : 'Create profile'}
              </button>
              <button className="lp-outline" type="button" onClick={() => setEditing(null)}>
                Cancel
              </button>
            </div>
          </form>
        </LecturerDialog>
      )}
      {dialog}
    </div>
  );
}
