'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Briefcase,
  Building2,
  Camera,
  CheckCircle2,
  History,
  Lock,
  Mail,
  MapPin,
  Pencil,
  Shield,
  SquarePen,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import {
  apiRequest,
  getMyProfileImage,
  updateMyProfile,
  uploadMyProfileImage,
  type AuthUser,
  type UserProfileInput,
} from '@/lib/api';

function isProvided(value: string | null | undefined) {
  return Boolean(value?.trim());
}

function profileFormFromUser(user: AuthUser) {
  return {
    firstName: user.firstName,
    middleName: user.middleName ?? '',
    surname: user.surname,
    email: user.email,
    phone: user.phone ?? '',
    jobTitle: user.jobTitle ?? '',
    department: user.department ?? '',
    officeLocation: user.officeLocation ?? '',
    bio: user.bio ?? '',
  };
}

function formatRoleLabel(role: string) {
  return role.replaceAll('_', ' ');
}

export function UserProfileWorkspace() {
  const { user, token, refreshUser } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [form, setForm] = useState(() =>
    user
      ? profileFormFromUser(user)
      : {
          firstName: '',
          middleName: '',
          surname: '',
          email: '',
          phone: '',
          jobTitle: '',
          department: '',
          officeLocation: '',
          bio: '',
        },
  );
  const [imageUrl, setImageUrl] = useState('');
  const [imageRevision, setImageRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Change password modal
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (user) {
      setForm(profileFormFromUser(user));
    }
  }, [user]);

  useEffect(() => {
    if (!token || !user?.profileImageName) return;
    let active = true;
    let objectUrl = '';
    getMyProfileImage(token)
      .then((blob) => {
        if (!active || !blob) return;
        objectUrl = URL.createObjectURL(blob);
        setImageUrl(objectUrl);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to load profile image.');
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [token, user?.profileImageName, imageRevision]);

  function setField(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!user) return;

    const input: UserProfileInput = {};
    if (!isProvided(user.firstName) && form.firstName.trim()) input.firstName = form.firstName.trim();
    if (!isProvided(user.middleName) && form.middleName.trim()) input.middleName = form.middleName.trim();
    if (!isProvided(user.surname) && form.surname.trim()) input.surname = form.surname.trim();
    if (!isProvided(user.email) && form.email.trim()) input.email = form.email.trim();
    if (!isProvided(user.phone) && form.phone.trim()) input.phone = form.phone.trim();
    if (!isProvided(user.jobTitle) && form.jobTitle.trim()) input.jobTitle = form.jobTitle.trim();
    if (!isProvided(user.department) && form.department.trim()) input.department = form.department.trim();
    if (!isProvided(user.officeLocation) && form.officeLocation.trim()) input.officeLocation = form.officeLocation.trim();
    if (!isProvided(user.bio) && form.bio.trim()) input.bio = form.bio.trim();

    if (Object.keys(input).length === 0) {
      setNotice('Your profile information is up to date. You can still update your profile photo or password.');
      return;
    }

    setSaving(true);
    try {
      await updateMyProfile(input);
      const updatedUser = await refreshUser();
      if (updatedUser) {
        setForm(profileFormFromUser(updatedUser));
      }
      setNotice('Your profile has been updated.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save profile changes.');
    } finally {
      setSaving(false);
    }
  }

  async function uploadImage(file?: File) {
    if (!file || !token) return;
    setError('');
    setNotice('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a JPG, PNG or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Profile images must be 5 MB or smaller.');
      return;
    }
    setUploadingImage(true);
    try {
      await uploadMyProfileImage(file, token);
      await refreshUser();
      setImageRevision((value) => value + 1);
      setNotice('Profile photo updated.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to upload profile image.');
    } finally {
      setUploadingImage(false);
    }
  }

  async function handleChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setNotice('');

    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });
      setPasswordModalOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice('Password updated successfully.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update password.');
    } finally {
      setSavingPassword(false);
    }
  }

  const fullName = user
    ? [user.firstName, user.middleName, user.surname].filter(Boolean).join(' ')
    : 'User Profile';
  const roleLabel = user?.jobTitle || (user ? formatRoleLabel(user.role) : 'Staff');
  const lastLoginDisplay = new Date().toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  return (
    <div className="workflow-page fee-accounts-dashboard">
      <header className="fee-accounts-header reports-header-divider">
        <div className="fee-accounts-title">
          <span className="profile-title-icon">
            <User aria-hidden="true" />
          </span>
          <div>
            <h1>My Profile</h1>
            <p>View and update your personal and account information.</p>
          </div>
        </div>
      </header>

      {error && (
        <p className="flow-hint" role="alert">
          {error}
        </p>
      )}

      {notice && (
        <p className="flow-success" role="status">
          {notice}
        </p>
      )}

      {!user ? (
        <section className="fee-account-panel">
          <p className="fee-table-empty">Sign in to view and manage your profile.</p>
        </section>
      ) : (
        <div className="profile-workspace-grid">
          <aside className="profile-summary-card">
            <div className="profile-summary-banner" />
            <div className="profile-summary-body">
              <div className="profile-avatar-wrap">
                <div className="profile-avatar-circle">
                  {imageUrl ? (
                    <Image
                      src={imageUrl}
                      alt={`${fullName} profile photo`}
                      width={96}
                      height={96}
                      unoptimized
                    />
                  ) : (
                    <User size={44} aria-hidden="true" />
                  )}
                </div>
                <button
                  type="button"
                  className="profile-avatar-cam"
                  title="Change profile photo"
                  aria-label="Change profile photo"
                  disabled={uploadingImage || !token}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Camera size={14} aria-hidden="true" />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  onChange={(event) => {
                    void uploadImage(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
              </div>

              <h2 className="profile-summary-name">{fullName}</h2>
              <p className="profile-summary-role">{roleLabel}</p>

              <div className="profile-email-pill">
                <Mail size={12} aria-hidden="true" />
                <span>{user.email}</span>
              </div>

              <div className="profile-meta-list">
                <div className="profile-meta-row">
                  <span className="profile-meta-label">
                    <Briefcase aria-hidden="true" />
                    Role
                  </span>
                  <span className="profile-meta-value">{user.role}</span>
                </div>
                <div className="profile-meta-row">
                  <span className="profile-meta-label">
                    <Building2 aria-hidden="true" />
                    Department
                  </span>
                  <span className="profile-meta-value">{user.department || 'Not set'}</span>
                </div>
                <div className="profile-meta-row">
                  <span className="profile-meta-label">
                    <MapPin aria-hidden="true" />
                    Office Location
                  </span>
                  <span className="profile-meta-value">{user.officeLocation || 'Main Campus'}</span>
                </div>
              </div>

              <div className="profile-status-bar">
                <span className="profile-status-dot">Account Status</span>
                <span className="profile-status-badge">Active</span>
              </div>
            </div>
          </aside>

          <div className="profile-right-stack">
            <form className="fee-account-panel" onSubmit={saveProfile}>
              <div className="fee-account-panel-heading">
                <div>
                  <h2>
                    <SquarePen aria-hidden="true" />
                    Edit Profile Information
                  </h2>
                </div>
                <button
                  type="submit"
                  className="fee-header-button fee-header-primary"
                  disabled={saving}
                >
                  <Pencil size={13} aria-hidden="true" />
                  {saving ? 'Updating…' : 'Update Profile'}
                </button>
              </div>

              <div className="profile-form-grid">
                <label className="profile-form-field">
                  <span>First Name *</span>
                  <input
                    type="text"
                    value={form.firstName}
                    readOnly={isProvided(user.firstName)}
                    onChange={(event) => setField('firstName', event.target.value)}
                  />
                </label>

                <label className="profile-form-field">
                  <span>Email Address *</span>
                  <input
                    type="email"
                    value={form.email}
                    readOnly={isProvided(user.email)}
                    onChange={(event) => setField('email', event.target.value)}
                  />
                </label>

                <label className="profile-form-field">
                  <span>Surname *</span>
                  <input
                    type="text"
                    value={form.surname}
                    readOnly={isProvided(user.surname)}
                    onChange={(event) => setField('surname', event.target.value)}
                  />
                </label>

                <label className="profile-form-field">
                  <span>Job Title</span>
                  <input
                    type="text"
                    value={form.jobTitle}
                    placeholder="e.g. Finance Officer"
                    readOnly={isProvided(user.jobTitle)}
                    onChange={(event) => setField('jobTitle', event.target.value)}
                  />
                </label>

                <label className="profile-form-field">
                  <span>Phone</span>
                  <input
                    type="text"
                    value={form.phone}
                    placeholder="Add phone number"
                    readOnly={isProvided(user.phone)}
                    onChange={(event) => setField('phone', event.target.value)}
                  />
                </label>

                <label className="profile-form-field">
                  <span>Department</span>
                  <input
                    type="text"
                    value={form.department}
                    placeholder="e.g. Finance"
                    readOnly={isProvided(user.department)}
                    onChange={(event) => setField('department', event.target.value)}
                  />
                </label>

                <label className="profile-form-field">
                  <span>Middle Name</span>
                  <input
                    type="text"
                    value={form.middleName}
                    placeholder="Optional"
                    readOnly={isProvided(user.middleName)}
                    onChange={(event) => setField('middleName', event.target.value)}
                  />
                </label>

                <label className="profile-form-field">
                  <span>Office Location</span>
                  <input
                    type="text"
                    value={form.officeLocation}
                    placeholder="e.g. Main Campus"
                    readOnly={isProvided(user.officeLocation)}
                    onChange={(event) => setField('officeLocation', event.target.value)}
                  />
                </label>
              </div>
            </form>

            <div className="profile-bottom-grid">
              <section className="fee-account-panel">
                <h2 className="profile-card-title">
                  <Shield aria-hidden="true" />
                  Change Password
                </h2>
                <p className="profile-card-desc">
                  Keep your account secure by updating your password regularly.
                </p>
                <button
                  type="button"
                  className="fee-header-button fee-header-primary"
                  disabled={!token}
                  onClick={() => {
                    setError('');
                    setNotice('');
                    setPasswordModalOpen(true);
                  }}
                >
                  <Lock size={13} aria-hidden="true" />
                  Change Password
                </button>
              </section>

              <section className="fee-account-panel">
                <h2 className="profile-card-title">
                  <History aria-hidden="true" />
                  Account Activity
                </h2>
                <p className="profile-card-desc">
                  Last login and recent activity on your account.
                </p>
                <div className="profile-activity-box">
                  <CheckCircle2 aria-hidden="true" />
                  <div>
                    <strong>Last Login: {lastLoginDisplay}</strong>
                    <span>Active authenticated session ({user.role})</span>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>
      )}

      {passwordModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Change Password"
          onClick={(event) => {
            if (event.target === event.currentTarget && !savingPassword) {
              setPasswordModalOpen(false);
            }
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 50,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <form
            className="flow-form"
            onSubmit={handleChangePassword}
            style={{
              width: '100%',
              maxWidth: '28rem',
              backgroundColor: '#ffffff',
              borderRadius: '1rem',
              border: '1px solid #e2e8f0',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
              padding: '1.5rem',
              margin: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '1rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
              <div>
                <p className="eyebrow" style={{ marginBottom: 4 }}>ACCOUNT SECURITY</p>
                <h2 style={{ margin: 0, fontSize: '1.15rem', color: '#0c2348' }}>Change Password</h2>
              </div>
              <button
                type="button"
                aria-label="Close password modal"
                disabled={savingPassword}
                onClick={() => setPasswordModalOpen(false)}
                style={{
                  border: '1px solid #dce5f1',
                  background: '#f8fafd',
                  borderRadius: '8px',
                  width: '32px',
                  height: '32px',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                  color: '#36506d',
                }}
              >
                <X size={16} />
              </button>
            </div>

            <label>
              Current Password
              <input
                required
                type="password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                placeholder="Enter current password"
              />
            </label>

            <label>
              New Password
              <input
                required
                type="password"
                minLength={8}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                placeholder="At least 8 characters"
              />
            </label>

            <label>
              Confirm New Password
              <input
                required
                type="password"
                minLength={8}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Re-enter new password"
              />
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.25rem' }}>
              <button
                type="button"
                className="fee-header-button fee-header-secondary"
                disabled={savingPassword}
                onClick={() => setPasswordModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="fee-header-button fee-header-primary"
                disabled={savingPassword}
              >
                <Lock size={13} aria-hidden="true" />
                {savingPassword ? 'Updating…' : 'Update Password'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
