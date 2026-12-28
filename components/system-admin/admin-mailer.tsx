'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { LecturerDialog, LecturerHero, LecturerNote, LecturerStats, LecturerTable } from '@/components/lecturer/lecturer-pages';
import { Banner, EmptyState, LoadingState, StatusPill, useAction, useLoader } from '@/components/learning/shared';
import { fetchAdminUsers, type DirectoryUser } from '@/lib/admin-users-api';
import type { BackendRole } from '@/lib/api';
import { formatDateTime, fullName } from '@/lib/learning-api';
import {
  ALL_BACKEND_ROLES,
  createMailDraft,
  deleteMail,
  describeError,
  duplicateMail,
  getMail,
  getMailerStatus,
  listMail,
  previewMailAudience,
  ROLE_LABELS,
  sendMail,
  updateMailDraft,
  type MailMessage,
  type MailStatus,
} from '@/lib/system-admin-api';
import { useConfirm } from './admin-shared';

const STATUS_TABS: (MailStatus | 'ALL')[] = ['ALL', 'DRAFT', 'SENDING', 'SENT', 'PARTIAL', 'FAILED'];
const TAB_LABELS: Record<MailStatus | 'ALL', string> = {
  ALL: 'All',
  DRAFT: 'Drafts',
  SENDING: 'Sending',
  SENT: 'Sent',
  PARTIAL: 'Partly sent',
  FAILED: 'Failed',
};

type Picked = { id: string; name: string; email: string };

function Composer({
  message,
  maxRecipients,
  onClose,
  onSaved,
}: {
  message: (MailMessage & { picked: Picked[] }) | null;
  maxRecipients: number;
  onClose: () => void;
  onSaved: (message: MailMessage, notice: string) => void;
}) {
  const [subject, setSubject] = useState(message?.subject ?? '');
  const [body, setBody] = useState(message?.body ?? '');
  const [roles, setRoles] = useState<BackendRole[]>(message?.roles ?? []);
  const [picked, setPicked] = useState<Picked[]>(message?.picked ?? []);
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<DirectoryUser[]>([]);
  const [count, setCount] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const userIds = picked.map((row) => row.id);
  const audienceKey = `${roles.join(',')}|${userIds.join(',')}`;

  // Live recipient count, after a short pause in editing.
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const [roleText, idText] = audienceKey.split('|');
      const audience = {
        roles: (roleText ? roleText.split(',') : []) as BackendRole[],
        userIds: idText ? idText.split(',') : [],
        activeOnly: true,
      };
      if (!audience.roles.length && !audience.userIds.length) {
        if (!cancelled) setCount(0);
        return;
      }
      previewMailAudience(audience).then(
        (result) => !cancelled && setCount(result.count),
        () => !cancelled && setCount(null),
      );
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [audienceKey]);

  useEffect(() => {
    const term = search.trim();
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (term.length < 2) {
        if (!cancelled) setResults([]);
        return;
      }
      fetchAdminUsers({ search: term, limit: 8 }).then(
        (result) => !cancelled && setResults(result.users),
        () => !cancelled && setResults([]),
      );
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [search]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const input = { subject, body, roles, userIds, activeOnly: true };
      const saved = message ? await updateMailDraft(message.id, input) : await createMailDraft(input);
      onSaved(saved, message ? 'Draft updated.' : 'Draft saved. Review it, then send when ready.');
    } catch (err) {
      setError(describeError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <LecturerDialog label={message ? 'Edit draft' : 'New message'} onClose={onClose} wide>
      <h2>{message ? 'Edit draft' : 'New message'}</h2>
      <Banner error={error} />
      <form className="lp-form" onSubmit={save}>
        <label>
          Subject
          <input required minLength={2} maxLength={200} value={subject} onChange={(event) => setSubject(event.target.value)} />
        </label>
        <label>
          Message
          <textarea required minLength={2} maxLength={20000} rows={9} value={body} onChange={(event) => setBody(event.target.value)} />
        </label>
        <fieldset className="lp-form" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="lp-kicker">SEND TO EVERYONE WITH THESE ROLES</legend>
          <div className="sa-role-checks">
            {ALL_BACKEND_ROLES.map((role) => (
              <label key={role}>
                <input
                  type="checkbox"
                  checked={roles.includes(role)}
                  onChange={(event) => setRoles((current) => (event.target.checked ? [...current, role] : current.filter((value) => value !== role)))}
                />
                {ROLE_LABELS[role]}
              </label>
            ))}
          </div>
        </fieldset>
        <label>
          Add individual people
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name or email" />
        </label>
        {results.length > 0 && (
          <ul className="sa-feed">
            {results.map((row) => (
              <li key={row.id}>
                <span />
                <div>
                  <strong>{row.fullName}</strong>
                  <small>
                    {row.email} · {row.roleLabel}
                  </small>
                </div>
                <button
                  type="button"
                  className="lp-link"
                  disabled={userIds.includes(row.id)}
                  onClick={() => setPicked((current) => [...current, { id: row.id, name: row.fullName, email: row.email }])}
                >
                  {userIds.includes(row.id) ? 'Added' : 'Add'}
                </button>
              </li>
            ))}
          </ul>
        )}
        {picked.length > 0 && (
          <ul className="ll-chips">
            {picked.map((row) => (
              <li key={row.id}>
                {row.name}
                <button type="button" aria-label={`Remove ${row.name}`} onClick={() => setPicked((current) => current.filter((item) => item.id !== row.id))}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="lp-muted">
          {count === null ? 'Counting recipients…' : `${count} active recipient${count === 1 ? '' : 's'}`} · limit {maxRecipients}. Deactivated accounts are left out.
        </p>
        <div className="lp-actions">
          <button className="lp-primary" type="submit" disabled={saving || !count || (count ?? 0) > maxRecipients}>
            {saving ? 'Saving…' : 'Save draft'}
          </button>
          <button className="lp-outline" type="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </LecturerDialog>
  );
}

function MessageView({ id, onClose }: { id: string; onClose: () => void }) {
  const detail = useLoader(() => getMail(id), [id]);
  const data = detail.data;
  const reload = detail.reload;

  useEffect(() => {
    if (data?.status !== 'SENDING') return;
    const timer = window.setTimeout(() => void reload(), 2000);
    return () => window.clearTimeout(timer);
  }, [data, reload]);

  return (
    <LecturerDialog label="Message" onClose={onClose} wide>
      {!data ? (
        detail.error ? <Banner error={detail.error} /> : <LoadingState />
      ) : (
        <>
          <h2>{data.subject}</h2>
          <p className="lp-muted">
            <StatusPill status={data.status} label={TAB_LABELS[data.status]} /> · {data._count.recipients} recipients
            {data.sentAt ? ` · sent ${formatDateTime(data.sentAt)}` : ''}
            {data.createdBy ? ` · by ${fullName(data.createdBy)}` : ''}
          </p>
          <div className="sa-mail-body">{data.body}</div>
          <h3>Recipients</h3>
          <LecturerTable headings={['Name', 'Email', 'Delivery']}>
            {data.recipients.map((row) => (
              <tr key={row.id}>
                <td>{row.name ?? '—'}</td>
                <td>{row.email}</td>
                <td>
                  <StatusPill status={row.status} />
                  {row.error && <small>{row.error}</small>}
                </td>
              </tr>
            ))}
          </LecturerTable>
        </>
      )}
    </LecturerDialog>
  );
}

export function MailerLive() {
  const [tab, setTab] = useState<MailStatus | 'ALL'>('ALL');
  const mail = useLoader(() => listMail(tab === 'ALL' ? undefined : tab), [tab]);
  const status = useLoader(getMailerStatus);
  const action = useAction();
  const { confirm, dialog } = useConfirm();
  const [composer, setComposer] = useState<(MailMessage & { picked: Picked[] }) | 'new' | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);

  const messages = mail.data?.messages ?? [];
  const counts = mail.data?.counts ?? {};
  const sending = messages.some((row) => row.status === 'SENDING');
  const reload = mail.reload;

  useEffect(() => {
    if (!sending) return;
    const timer = window.setTimeout(() => void reload(), 2500);
    return () => window.clearTimeout(timer);
  }, [sending, reload, mail.data]);

  async function openDraft(row: MailMessage) {
    await action.run(async () => {
      const detail = await getMail(row.id);
      setComposer({ ...detail, picked: detail.individuals });
    });
  }

  const configured = status.data?.emailConfigured;

  return (
    <div className="lp-page sa-page">
      <h1>Mailer</h1>
      <LecturerHero
        eyebrow="INSTITUTIONAL EMAIL · LIVE"
        title="Write to staff and students by role."
        copy={
          configured
            ? `Messages go out from ${status.data?.fromName} <${status.data?.fromAddress}> with the HOSOM letterhead. Each delivery is tracked.`
            : 'Email delivery is not configured on the server. You can write and keep drafts; sending is available once SMTP is set up.'
        }
        action={
          <button className="lp-primary" onClick={() => setComposer('new')}>
            + New message
          </button>
        }
      />
      <LecturerStats
        items={[
          ['Drafts', counts.DRAFT ?? 0],
          ['Sent', counts.SENT ?? 0],
          ['Partly sent / failed', (counts.PARTIAL ?? 0) + (counts.FAILED ?? 0)],
          ['Email delivery', status.data ? (configured ? 'Ready' : 'Not configured') : '…'],
        ]}
      />
      <Banner
        notice={action.notice}
        error={action.error || mail.error || status.error}
        onClear={() => {
          action.setNotice('');
          action.setError('');
        }}
      />

      <section className="lp-panel">
        <div className="ll-tabs" role="tablist">
          {STATUS_TABS.map((value) => (
            <button key={value} type="button" role="tab" aria-selected={tab === value} className={tab === value ? 'active' : ''} onClick={() => setTab(value)}>
              {TAB_LABELS[value]}
              <em>{value === 'ALL' ? '' : counts[value] || ''}</em>
            </button>
          ))}
        </div>
        {mail.loading && !mail.data ? (
          <LoadingState />
        ) : messages.length ? (
          <LecturerTable headings={['Subject', 'Audience', 'Status', 'Delivery', 'Updated', 'Actions']}>
            {messages.map((row) => (
              <tr key={row.id}>
                <td>
                  <button type="button" className="ll-text-button" onClick={() => setViewing(row.id)}>
                    <strong>{row.subject}</strong>
                    <small>{row.body.slice(0, 80)}</small>
                  </button>
                </td>
                <td>
                  {row._count.recipients} recipient{row._count.recipients === 1 ? '' : 's'}
                  <small>{row.roles.map((role) => ROLE_LABELS[role]).join(', ') || 'individuals'}</small>
                </td>
                <td>
                  <StatusPill status={row.status} label={TAB_LABELS[row.status]} />
                </td>
                <td>{row.status === 'DRAFT' ? '—' : `${row.sentCount} sent · ${row.failedCount} failed`}</td>
                <td>
                  {formatDateTime(row.updatedAt)}
                  {row.createdBy && <small>{fullName(row.createdBy)}</small>}
                </td>
                <td>
                  <div className="ll-row-actions">
                    {row.status === 'DRAFT' && (
                      <button type="button" className="lp-link" onClick={() => void openDraft(row)}>
                        Edit
                      </button>
                    )}
                    {['DRAFT', 'PARTIAL', 'FAILED'].includes(row.status) && (
                      <button
                        type="button"
                        className="lp-link"
                        disabled={!configured}
                        title={configured ? undefined : 'Email delivery is not configured'}
                        onClick={() =>
                          confirm({
                            title: row.status === 'DRAFT' ? 'Send this message?' : 'Retry unsent recipients?',
                            body: (
                              <>
                                <p>
                                  <strong>{row.subject}</strong>
                                </p>
                                <p>
                                  {row.status === 'DRAFT'
                                    ? `This emails ${row._count.recipients} people now. Sent email cannot be recalled.`
                                    : `This retries the ${row.failedCount} recipient${row.failedCount === 1 ? '' : 's'} who did not receive it.`}
                                </p>
                              </>
                            ),
                            confirmLabel: row.status === 'DRAFT' ? `Send to ${row._count.recipients}` : 'Retry',
                            onConfirm: async () => {
                              const ok = await action.run(() => sendMail(row.id), 'Sending started. Delivery updates appear here.');
                              if (ok) await mail.reload();
                            },
                          })
                        }
                      >
                        {row.status === 'DRAFT' ? 'Send' : 'Retry'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="lp-link"
                      onClick={async () => {
                        const ok = await action.run(() => duplicateMail(row.id), 'Copied to a new draft.');
                        if (ok) void mail.reload();
                      }}
                    >
                      Duplicate
                    </button>
                    {row.status !== 'SENDING' && (
                      <button
                        type="button"
                        className="lp-link ll-danger-link"
                        onClick={() =>
                          confirm({
                            title: 'Delete this message?',
                            body: <p>“{row.subject}” and its delivery record are permanently deleted. Emails already delivered are not affected.</p>,
                            confirmLabel: 'Delete',
                            danger: true,
                            onConfirm: async () => {
                              const ok = await action.run(() => deleteMail(row.id), 'Message deleted.');
                              if (ok) await mail.reload();
                            },
                          })
                        }
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </LecturerTable>
        ) : (
          <EmptyState
            title={tab === 'ALL' ? 'No messages yet' : `No ${TAB_LABELS[tab].toLowerCase()} messages`}
            action={
              <button className="lp-primary" onClick={() => setComposer('new')}>
                Write a message
              </button>
            }
          >
            Messages are saved as drafts first, so you can check recipients before sending.
          </EmptyState>
        )}
      </section>

      <LecturerNote title="How sending works">
        Each recipient gets an individual email addressed to them, so nobody sees the rest of the list. If some deliveries fail, Retry
        sends only to those recipients. Deactivated accounts are never included.
      </LecturerNote>

      {composer && (
        <Composer
          message={composer === 'new' ? null : composer}
          maxRecipients={status.data?.maxRecipients ?? 500}
          onClose={() => setComposer(null)}
          onSaved={(_saved, notice) => {
            setComposer(null);
            action.setNotice(notice);
            void mail.reload();
          }}
        />
      )}
      {viewing && <MessageView id={viewing} onClose={() => setViewing(null)} />}
      {dialog}
    </div>
  );
}
