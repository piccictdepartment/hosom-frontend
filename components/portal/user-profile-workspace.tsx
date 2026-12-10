'use client';

import Image from 'next/image';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import {
  getMyProfileImage,
  updateMyProfile,
  uploadMyProfileImage,
} from '@/lib/api';
import type { AuthUser, UserProfileInput } from '@/lib/api';

interface DetailRow {
  key: string;
  value: string;
  existing: boolean;
}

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

function detailsFromUser(user: AuthUser): DetailRow[] {
  return Object.entries(user.profileDetails ?? {}).map(([key, value]) => ({
    key,
    value,
    existing: isProvided(value),
  }));
}

export function UserProfileWorkspace() {
  const { user, token, refreshUser } = useAuth();
  const [form, setForm] = useState(() => user ? profileFormFromUser(user) : {
    firstName: '',
    middleName: '',
    surname: '',
    email: '',
    phone: '',
    jobTitle: '',
    department: '',
    officeLocation: '',
    bio: '',
  });
  const [details, setDetails] = useState<DetailRow[]>(() => user ? detailsFromUser(user) : []);
  const [imageUrl, setImageUrl] = useState('');
  const [imageRevision, setImageRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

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
    const newDetails = Object.fromEntries(
      details
        .filter((detail) => !detail.existing)
        .map(({ key, value }) => [key.trim(), value.trim()] as const)
        .filter(([key, value]) => key && value),
    );
    if (Object.keys(newDetails).length > 0) input.profileDetails = newDetails;
    if (Object.keys(input).length === 0) {
      setNotice('There is no missing profile information to save. You can still change your profile photo.');
      return;
    }

    setSaving(true);
    try {
      await updateMyProfile(input);
      const updatedUser = await refreshUser();
      if (updatedUser) {
        setForm(profileFormFromUser(updatedUser));
        setDetails(detailsFromUser(updatedUser));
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
      setNotice('Profile image updated.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to upload profile image.');
    } finally {
      setUploadingImage(false);
    }
  }

  function updateDetail(index: number, field: keyof DetailRow, value: string) {
    setDetails((current) => current.map((detail, rowIndex) => (
      rowIndex === index ? { ...detail, [field]: value } : detail
    )));
  }

  const canSaveMissingInformation = Boolean(user && (
    (!isProvided(user.firstName) && form.firstName.trim()) ||
    (!isProvided(user.middleName) && form.middleName.trim()) ||
    (!isProvided(user.surname) && form.surname.trim()) ||
    (!isProvided(user.email) && form.email.trim()) ||
    (!isProvided(user.phone) && form.phone.trim()) ||
    (!isProvided(user.jobTitle) && form.jobTitle.trim()) ||
    (!isProvided(user.department) && form.department.trim()) ||
    (!isProvided(user.officeLocation) && form.officeLocation.trim()) ||
    (!isProvided(user.bio) && form.bio.trim()) ||
    details.some((detail) => !detail.existing && detail.key.trim() && detail.value.trim())
  ));

  return (
    <section className="connected-workspace">
      <header className="connected-heading">
        <div>
          <p className="eyebrow">MY ACCOUNT · PERSONAL DETAILS</p>
          <h1>My Profile</h1>
          <p>Only add information that is currently missing. Existing details are locked; you can replace your profile photo.</p>
        </div>
      </header>
      {error && <div className="connected-error" role="alert">{error}</div>}
      {notice && <div className="connected-notice" role="status">{notice}</div>}
      {!user ? (
        <div className="connected-panel connected-empty">Sign in to manage your profile.</div>
      ) : (
        <>
          <section className="connected-panel profile-image-panel">
            <div className="profile-image-preview">
              {user.profileImageName && imageUrl ? (
                <Image src={imageUrl} alt="Your profile" width={88} height={88} unoptimized />
              ) : (
                <span>{user.firstName.slice(0, 1).toUpperCase()}</span>
              )}
            </div>
            <div>
              <h2>{[user.firstName, user.middleName, user.surname].filter(Boolean).join(' ')}</h2>
              <p>{user.role.replaceAll('_', ' ')}</p>
              <label className="connected-secondary profile-image-upload">
                {uploadingImage ? 'Updating…' : user.profileImageName ? 'Change photo' : 'Add profile photo'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploadingImage}
                  onChange={(event) => {
                    void uploadImage(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
              </label>
            </div>
          </section>

          <section className="connected-panel connected-form-panel">
            <div className="connected-panel-heading">
              <div><h2>Profile information</h2><span>Fields already filled are read-only. Add information only where a field is blank.</span></div>
            </div>
            <form className="connected-form" onSubmit={saveProfile}>
              <label>
                First name
                <input required maxLength={100} readOnly={isProvided(user.firstName)} className={isProvided(user.firstName) ? 'profile-field-readonly' : ''} value={form.firstName} onChange={(event) => setField('firstName', event.target.value)} />
              </label>
              <label>
                Middle name
                <input maxLength={100} readOnly={isProvided(user.middleName)} className={isProvided(user.middleName) ? 'profile-field-readonly' : ''} value={form.middleName} onChange={(event) => setField('middleName', event.target.value)} />
              </label>
              <label>
                Surname
                <input required maxLength={100} readOnly={isProvided(user.surname)} className={isProvided(user.surname) ? 'profile-field-readonly' : ''} value={form.surname} onChange={(event) => setField('surname', event.target.value)} />
              </label>
              <label>
                Email address
                <input required type="email" maxLength={254} readOnly={isProvided(user.email)} className={isProvided(user.email) ? 'profile-field-readonly' : ''} value={form.email} onChange={(event) => setField('email', event.target.value)} />
              </label>
              <label>
                Phone
                <input maxLength={30} readOnly={isProvided(user.phone)} className={isProvided(user.phone) ? 'profile-field-readonly' : ''} value={form.phone} onChange={(event) => setField('phone', event.target.value)} />
              </label>
              <label>
                Job title
                <input maxLength={120} readOnly={isProvided(user.jobTitle)} className={isProvided(user.jobTitle) ? 'profile-field-readonly' : ''} value={form.jobTitle} onChange={(event) => setField('jobTitle', event.target.value)} />
              </label>
              <label>
                Department
                <input maxLength={120} readOnly={isProvided(user.department)} className={isProvided(user.department) ? 'profile-field-readonly' : ''} value={form.department} onChange={(event) => setField('department', event.target.value)} />
              </label>
              <label>
                Office location
                <input maxLength={180} readOnly={isProvided(user.officeLocation)} className={isProvided(user.officeLocation) ? 'profile-field-readonly' : ''} value={form.officeLocation} onChange={(event) => setField('officeLocation', event.target.value)} />
              </label>
              <label className="connected-form-wide">
                About me
                <textarea rows={4} maxLength={2000} readOnly={isProvided(user.bio)} className={isProvided(user.bio) ? 'profile-field-readonly' : ''} value={form.bio} onChange={(event) => setField('bio', event.target.value)} />
              </label>
              <div className="connected-form-wide profile-custom-details">
                <div className="connected-panel-heading">
                  <div><h2>Additional details</h2><span>Add other details relevant to your role.</span></div>
                  <button className="connected-secondary" type="button" disabled={details.length >= 20} onClick={() => setDetails((current) => [...current, { key: '', value: '', existing: false }])}>Add detail</button>
                </div>
                {details.map((detail, index) => (
                  <div className="profile-detail-row" key={`detail-${index}`}>
                    <label>
                      Label
                      <input maxLength={80} readOnly={detail.existing} className={detail.existing ? 'profile-field-readonly' : ''} value={detail.key} onChange={(event) => updateDetail(index, 'key', event.target.value)} />
                    </label>
                    <label>
                      Value
                      <input maxLength={500} readOnly={detail.existing} className={detail.existing ? 'profile-field-readonly' : ''} value={detail.value} onChange={(event) => updateDetail(index, 'value', event.target.value)} />
                    </label>
                    {detail.existing ? (
                      <span className="profile-detail-locked">Saved</span>
                    ) : (
                      <button
                        className="connected-quiet"
                        type="button"
                        aria-label="Remove detail"
                        onClick={() => setDetails((current) => current.filter((_, rowIndex) => rowIndex !== index))}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="connected-form-actions connected-form-wide">
                <button className="connected-primary" type="submit" disabled={saving || !canSaveMissingInformation}>{saving ? 'Saving…' : 'Save missing information'}</button>
              </div>
            </form>
          </section>
        </>
      )}
    </section>
  );
}
