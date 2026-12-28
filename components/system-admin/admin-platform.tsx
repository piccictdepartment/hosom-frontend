'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { LecturerDialog, LecturerHero, LecturerNote, LecturerStats, LecturerTable } from '@/components/lecturer/lecturer-pages';
import { Banner, EmptyState, LoadingState, StatusPill, useAction, useLoader, useNow } from '@/components/learning/shared';
import { formatDateTime, fullName, relativeTime } from '@/lib/learning-api';
import {
  checkIntegration,
  createBackup,
  createIntegration,
  deleteBackup,
  deleteIntegration,
  describeError,
  downloadBackup,
  formatBytes,
  getSettings,
  listBackups,
  listIntegrations,
  resetSetting,
  saveSettings,
  updateIntegration,
  verifyBackup,
  type IntegrationCategory,
  type IntegrationInput,
  type IntegrationRecord,
  type IntegrationStatus,
  type SettingValue,
  type SystemSetting,
} from '@/lib/system-admin-api';
import { KeyValueList, useConfirm } from './admin-shared';

// ---------------------------------------------------------------- Settings

const CATEGORY_ORDER = ['Institution', 'Regional', 'Academic', 'Security', 'Communication', 'Maintenance'];

function SettingControl({
  setting,
  value,
  onChange,
}: {
  setting: SystemSetting;
  value: SettingValue;
  onChange: (value: SettingValue) => void;
}) {
  const id = `setting-${setting.key}`;
  if (setting.type === 'boolean') {
    return (
      <label className="sa-switch" htmlFor={id}>
        <input id={id} type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} />
        {value ? 'On' : 'Off'}
      </label>
    );
  }
  if (setting.type === 'select') {
    return (
      <select id={id} value={String(value)} onChange={(event) => onChange(event.target.value)}>
        {setting.options?.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    );
  }
  if (setting.type === 'text') {
    return <textarea id={id} rows={2} maxLength={2000} value={String(value)} onChange={(event) => onChange(event.target.value)} />;
  }
  if (setting.type === 'number') {
    return (
      <input
        id={id}
        type="number"
        min={setting.min}
        max={setting.max}
        value={String(value)}
        onChange={(event) => onChange(event.target.value === '' ? '' : Number(event.target.value))}
      />
    );
  }
  return (
    <input
      id={id}
      type={setting.type === 'email' ? 'email' : setting.type === 'url' ? 'url' : 'text'}
      maxLength={2000}
      value={String(value)}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

export function SystemSettingsLive() {
  const settings = useLoader(getSettings);
  const action = useAction();
  const { confirm, dialog } = useConfirm();
  const [edits, setEdits] = useState<Record<string, SettingValue>>({});

  const data = settings.data;
  const groups = useMemo(() => {
    const byCategory = new Map<string, SystemSetting[]>();
    for (const setting of data?.settings ?? []) byCategory.set(setting.category, [...(byCategory.get(setting.category) ?? []), setting]);
    return CATEGORY_ORDER.filter((category) => byCategory.has(category)).map((category) => [category, byCategory.get(category)!] as const);
  }, [data]);

  const dirty = Object.keys(edits).filter((key) => data?.settings.find((setting) => setting.key === key)?.value !== edits[key]);

  async function persist() {
    const values = Object.fromEntries(dirty.map((key) => [key, edits[key]!]));
    await action.run(async () => {
      const next = await saveSettings(values);
      settings.setData(next);
      setEdits({});
    }, `Saved ${dirty.length} setting${dirty.length === 1 ? '' : 's'}.`);
  }

  function save() {
    if (edits['maintenance.enabled'] === true && dirty.includes('maintenance.enabled')) {
      confirm({
        title: 'Turn on maintenance mode?',
        body: (
          <p>
            Everyone except system administrators will be unable to make changes until you turn it off. Signing in and viewing still
            work.
          </p>
        ),
        confirmLabel: 'Save and turn on',
        danger: true,
        onConfirm: persist,
      });
      return;
    }
    void persist();
  }

  return (
    <div className="lp-page sa-page">
      <h1>System Settings</h1>
      <LecturerHero
        eyebrow="PLATFORM CONFIGURATION · LIVE"
        title="Institution details, policies and maintenance."
        copy="Changes take effect within 30 seconds. Values marked “default” have never been changed."
      />
      <Banner
        notice={action.notice}
        error={action.error || settings.error}
        onClear={() => {
          action.setNotice('');
          action.setError('');
        }}
      />
      {settings.loading && !data ? (
        <LoadingState />
      ) : (
        <>
          {groups.map(([category, rows]) => (
            <section className="lp-panel" key={category}>
              <div className="lp-panel-heading">
                <h2>{category}</h2>
              </div>
              <div className="sa-settings">
                {rows.map((setting) => {
                  const value = setting.key in edits ? edits[setting.key]! : setting.value;
                  const changed = dirty.includes(setting.key);
                  return (
                    <div className={`sa-setting${changed ? ' changed' : ''}`} key={setting.key}>
                      <div>
                        <label htmlFor={`setting-${setting.key}`}>{setting.label}</label>
                        <p>{setting.description}</p>
                      </div>
                      <div className="sa-setting-control">
                        <SettingControl setting={setting} value={value} onChange={(next) => setEdits((current) => ({ ...current, [setting.key]: next }))} />
                        <div className="sa-setting-meta">
                          {changed ? (
                            <span>Unsaved</span>
                          ) : setting.isDefault ? (
                            <span>Default</span>
                          ) : (
                            <>
                              <span>
                                Changed {setting.updatedAt ? formatDateTime(setting.updatedAt) : ''}
                                {setting.updatedBy ? ` by ${fullName(setting.updatedBy)}` : ''}
                              </span>
                              <button
                                type="button"
                                className="lp-link"
                                disabled={action.busy}
                                onClick={async () => {
                                  await action.run(async () => settings.setData(await resetSetting(setting.key)), `${setting.label} reset to default.`);
                                }}
                              >
                                Reset
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}

          <section className="lp-panel">
            <div className="lp-panel-heading">
              <div>
                <h2>Server environment</h2>
                <p className="lp-muted">Read from the server’s environment variables. These change only when the API is redeployed.</p>
              </div>
            </div>
            <KeyValueList items={(data?.environment ?? []).map((row) => [row.label, row.value])} />
          </section>
        </>
      )}

      {dirty.length > 0 && (
        <div className="sa-savebar" role="region" aria-label="Unsaved changes">
          <span>
            {dirty.length} unsaved change{dirty.length === 1 ? '' : 's'}
          </span>
          <div className="lp-actions">
            <button type="button" className="lp-outline" onClick={() => setEdits({})} disabled={action.busy}>
              Discard
            </button>
            <button type="button" className="lp-primary" onClick={save} disabled={action.busy}>
              {action.busy ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </div>
      )}
      {dialog}
    </div>
  );
}

// ---------------------------------------------------------------- Integrations

const CATEGORY_LABELS: Record<IntegrationCategory, string> = {
  EMAIL: 'Email',
  PAYMENTS: 'Payments',
  VIDEO: 'Live classes / video',
  STORAGE: 'Storage',
  SMS: 'SMS',
  IDENTITY: 'Identity / sign-in',
  OTHER: 'Other',
};
const STATUS_LABELS: Record<IntegrationStatus, string> = {
  PLANNED: 'Planned',
  CONFIGURED: 'Configured',
  CONNECTED: 'Connected',
  DISABLED: 'Disabled',
  ERROR: 'Error',
};

export function IntegrationsLive() {
  const integrations = useLoader(listIntegrations);
  const action = useAction();
  const { confirm, dialog } = useConfirm();
  const now = useNow(60_000);
  const [editor, setEditor] = useState<IntegrationRecord | 'new' | null>(null);
  const [checking, setChecking] = useState<string | null>(null);

  const data = integrations.data;
  const editing = editor && editor !== 'new' ? editor : null;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '').trim();
    const input: IntegrationInput = {
      name: text('name'),
      category: text('category') as IntegrationCategory,
      provider: text('provider') || null,
      status: text('status') as IntegrationStatus,
      endpointUrl: text('endpointUrl') || null,
      owner: text('owner') || null,
      notes: text('notes') || null,
      ...(editing ? {} : { key: text('key') }),
    };
    try {
      if (editing) await updateIntegration(editing.id, input);
      else await createIntegration(input);
      action.setError('');
      action.setNotice(editing ? `${input.name} updated.` : `${input.name} added to the register.`);
      setEditor(null);
      void integrations.reload();
    } catch (error) {
      action.setError(describeError(error));
    }
  }

  async function runCheck(row: IntegrationRecord) {
    setChecking(row.id);
    const ok = await action.run(async () => {
      const updated = await checkIntegration(row.id);
      action.setNotice(`${row.name}: ${updated.lastCheckMessage ?? 'checked'}.`);
    });
    setChecking(null);
    if (ok) void integrations.reload();
  }

  const registered = data?.registered ?? [];

  return (
    <div className="lp-page sa-page">
      <h1>Integrations</h1>
      <LecturerHero
        eyebrow="SERVICE CONNECTIONS · LIVE"
        title="The services HOSOM depends on."
        copy="Built-in services are detected from the running server. Add external providers to the register to track owners, status and reachability."
        action={
          <button className="lp-primary" onClick={() => { action.setError(''); setEditor('new'); }}>
            + Add integration
          </button>
        }
      />
      <LecturerStats
        items={[
          ['Registered', registered.length],
          ['Connected', registered.filter((row) => row.status === 'CONNECTED').length],
          ['Errors', registered.filter((row) => row.status === 'ERROR' || row.lastCheckOk === false).length],
          ['Planned', registered.filter((row) => row.status === 'PLANNED').length],
        ]}
      />
      <Banner
        notice={action.notice}
        error={action.error || integrations.error}
        onClear={() => {
          action.setNotice('');
          action.setError('');
        }}
      />

      <section className="lp-panel">
        <div className="lp-panel-heading">
          <h2>Built-in services</h2>
          <button type="button" className="lp-link" onClick={() => void integrations.reload()}>
            Re-check
          </button>
        </div>
        {integrations.loading && !data ? (
          <LoadingState />
        ) : (
          <div className="sa-cards">
            {data?.services.map((service) => (
              <article className="sa-card" key={service.key}>
                <header>
                  <strong>{service.name}</strong>
                  <StatusPill status={service.status} label={STATUS_LABELS[service.status]} />
                </header>
                <p>{service.detail}</p>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="lp-panel">
        <div className="lp-panel-heading">
          <h2>Integration register</h2>
          <span>{registered.length}</span>
        </div>
        {registered.length ? (
          <LecturerTable headings={['Service', 'Category', 'Status', 'Last check', 'Owner', 'Actions']}>
            {registered.map((row) => (
              <tr key={row.id}>
                <td>
                  <strong>{row.name}</strong>
                  <small>
                    {row.provider ?? '—'}
                    {row.endpointUrl ? ` · ${row.endpointUrl}` : ''}
                  </small>
                </td>
                <td>{CATEGORY_LABELS[row.category]}</td>
                <td>
                  <StatusPill status={row.status} label={STATUS_LABELS[row.status]} />
                </td>
                <td>
                  {row.lastCheckedAt ? (
                    <>
                      <StatusPill status={row.lastCheckOk ? 'SUCCESS' : 'FAILURE'} label={row.lastCheckOk ? 'reachable' : 'failed'} />
                      <small>
                        {row.lastCheckMessage} · {now ? relativeTime(row.lastCheckedAt, now) : ''}
                      </small>
                    </>
                  ) : (
                    'Never'
                  )}
                </td>
                <td>{row.owner ?? '—'}</td>
                <td>
                  <div className="ll-row-actions">
                    <button type="button" className="lp-link" disabled={checking === row.id} onClick={() => void runCheck(row)}>
                      {checking === row.id ? 'Checking…' : 'Check'}
                    </button>
                    <button type="button" className="lp-link" onClick={() => { action.setError(''); setEditor(row); }}>
                      Edit
                    </button>
                    <button
                      type="button"
                      className="lp-link ll-danger-link"
                      onClick={() =>
                        confirm({
                          title: `Remove ${row.name}?`,
                          body: <p>This removes the register entry only. Nothing changes on the provider’s side.</p>,
                          confirmLabel: 'Remove',
                          danger: true,
                          onConfirm: async () => {
                            const ok = await action.run(() => deleteIntegration(row.id), `${row.name} removed.`);
                            if (ok) await integrations.reload();
                          },
                        })
                      }
                    >
                      Remove
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </LecturerTable>
        ) : (
          <EmptyState
            title="No external integrations registered"
            action={
              <button className="lp-primary" onClick={() => setEditor('new')}>
                Add the first integration
              </button>
            }
          >
            Track providers such as the live-class platform, mobile money or SMS gateway, with an owner and a reachability check.
          </EmptyState>
        )}
      </section>

      <LecturerNote title="Credentials stay on the server">
        API keys and passwords belong in the server’s environment variables, never in this register. Notes that look like credentials
        are refused. Reachability checks only call public https addresses.
      </LecturerNote>

      {editor && (
        <LecturerDialog label={editing ? 'Edit integration' : 'Add integration'} onClose={() => setEditor(null)}>
          <h2>{editing ? editing.name : 'Add integration'}</h2>
          <Banner error={action.error} />
          <form className="lp-form" onSubmit={save}>
            <div className="lp-form-grid">
              <label>
                Name
                <input name="name" required minLength={2} maxLength={120} defaultValue={editing?.name} placeholder="Zoom live classes" />
              </label>
              <label>
                Key
                <input
                  name="key"
                  required={!editing}
                  disabled={Boolean(editing)}
                  pattern="[a-z0-9][a-z0-9\-]{1,58}"
                  defaultValue={editing?.key}
                  placeholder="zoom"
                  title="Lowercase letters, numbers and dashes"
                />
              </label>
              <label>
                Category
                <select name="category" defaultValue={editing?.category ?? 'VIDEO'}>
                  {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Status
                <select name="status" defaultValue={editing?.status ?? 'PLANNED'}>
                  {Object.entries(STATUS_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Provider
                <input name="provider" maxLength={120} defaultValue={editing?.provider ?? ''} placeholder="Zoom Video Communications" />
              </label>
              <label>
                Owner
                <input name="owner" maxLength={120} defaultValue={editing?.owner ?? ''} placeholder="ICT department" />
              </label>
            </div>
            <label>
              Endpoint for reachability checks (https)
              <input name="endpointUrl" type="url" pattern="https://.*" maxLength={255} defaultValue={editing?.endpointUrl ?? ''} placeholder="https://api.example.com/health" />
            </label>
            <label>
              Notes
              <textarea name="notes" rows={3} maxLength={2000} defaultValue={editing?.notes ?? ''} placeholder="Contract, contact person, renewal date… (no credentials)" />
            </label>
            <div className="lp-actions">
              <button className="lp-primary" type="submit">
                {editing ? 'Save changes' : 'Add integration'}
              </button>
              <button className="lp-outline" type="button" onClick={() => setEditor(null)}>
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

// ---------------------------------------------------------------- Backups

export function BackupsLive() {
  const backups = useLoader(listBackups);
  const action = useAction();
  const { confirm, dialog } = useConfirm();
  const now = useNow(30_000);
  const [note, setNote] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const data = backups.data;
  const running = data?.backups.some((backup) => backup.status === 'RUNNING');
  const reload = backups.reload;

  // Poll while a backup is being written.
  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => void reload(), 1500);
    return () => window.clearTimeout(timer);
  }, [running, reload, data]);

  async function start() {
    const ok = await action.run(() => createBackup(note.trim() || null), 'Backup started. It appears below when finished.');
    if (ok) {
      setNote('');
      void backups.reload();
    }
  }

  return (
    <div className="lp-page sa-page">
      <h1>Backups</h1>
      <LecturerHero
        eyebrow="RECOVERY · LIVE"
        title="Full database backups you can verify and download."
        copy="Each backup is a compressed export of every table, with a SHA-256 checksum. Download copies and keep them somewhere other than this server."
      />
      <LecturerStats
        items={[
          ['Backups on server', data?.summary.completed ?? '…'],
          ['Space used', data ? formatBytes(data.summary.totalBytes) : '…'],
          ['Latest', data?.summary.latestAt ? (now ? relativeTime(data.summary.latestAt, now) : '…') : 'Never'],
          ['Failed', data?.summary.failed ?? '…'],
        ]}
      />
      <Banner
        notice={action.notice}
        error={action.error || backups.error}
        onClear={() => {
          action.setNotice('');
          action.setError('');
        }}
      />

      <section className="lp-panel">
        <div className="lp-panel-heading">
          <h2>Create a backup</h2>
        </div>
        <div className="sa-toolbar">
          <label style={{ flex: 1 }}>
            Note (optional)
            <input value={note} maxLength={255} onChange={(event) => setNote(event.target.value)} placeholder="Before semester 2 enrolment" />
          </label>
          <button type="button" className="lp-primary" onClick={() => void start()} disabled={action.busy || running}>
            {running ? 'Backup running…' : 'Back up now'}
          </button>
        </div>
      </section>

      <section className="lp-panel">
        <div className="lp-panel-heading">
          <h2>Backup history</h2>
          <span>Stored in {data?.summary.directory ?? 'backups/'} on the API server</span>
        </div>
        {backups.loading && !data ? (
          <LoadingState />
        ) : data?.backups.length ? (
          <LecturerTable headings={['Created', 'Status', 'Contents', 'Size', 'Verified', 'Actions']}>
            {data.backups.map((backup) => (
              <tr key={backup.id}>
                <td>
                  <strong>{formatDateTime(backup.createdAt)}</strong>
                  <small>
                    {backup.createdBy ? fullName(backup.createdBy) : 'System'}
                    {backup.note ? ` · ${backup.note}` : ''}
                  </small>
                </td>
                <td>
                  <StatusPill status={backup.status} />
                  {backup.errorMessage && <small>{backup.errorMessage}</small>}
                </td>
                <td>{backup.status === 'COMPLETED' ? `${backup.tableCount} tables · ${backup.rowCount} rows` : '—'}</td>
                <td>{backup.status === 'COMPLETED' ? formatBytes(backup.sizeBytes) : '—'}</td>
                <td>
                  {backup.verifiedAt ? (
                    <>
                      <StatusPill status={backup.verifiedOk ? 'SUCCESS' : 'FAILURE'} label={backup.verifiedOk ? 'passed' : 'failed'} />
                      <small>{formatDateTime(backup.verifiedAt)}</small>
                    </>
                  ) : (
                    'Not yet'
                  )}
                </td>
                <td>
                  {backup.status !== 'RUNNING' && (
                    <div className="ll-row-actions">
                      {backup.status === 'COMPLETED' && (
                        <>
                          <button
                            type="button"
                            className="lp-link"
                            disabled={busyId === backup.id}
                            onClick={async () => {
                              setBusyId(backup.id);
                              await action.run(async () => {
                                const result = await verifyBackup(backup.id);
                                if (result.ok) action.setNotice(result.message);
                                else action.setError(`Verification failed: ${result.message}`);
                              });
                              setBusyId(null);
                              void backups.reload();
                            }}
                          >
                            {busyId === backup.id ? 'Verifying…' : 'Verify'}
                          </button>
                          <button type="button" className="lp-link" onClick={() => void action.run(() => downloadBackup(backup))}>
                            Download
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className="lp-link ll-danger-link"
                        onClick={() =>
                          confirm({
                            title: 'Delete this backup?',
                            body: (
                              <p>
                                The backup from {formatDateTime(backup.createdAt)} and its file are permanently deleted from the server. Downloaded copies
                                are not affected. This cannot be undone.
                              </p>
                            ),
                            confirmLabel: 'Delete backup',
                            danger: true,
                            onConfirm: async () => {
                              const ok = await action.run(() => deleteBackup(backup.id), 'Backup deleted.');
                              if (ok) await backups.reload();
                            },
                          })
                        }
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </LecturerTable>
        ) : (
          <EmptyState title="No backups yet">Create the first backup above, then download a copy for safekeeping.</EmptyState>
        )}
      </section>

      <LecturerNote title="Restoring">
        Restores are deliberately not available from the browser. To restore, an administrator loads a downloaded file into a separate
        database on the server, checks it, then switches over. Verify regularly to confirm the files are intact. Backups contain
        password hashes and personal data, so store downloads securely.
      </LecturerNote>
      {dialog}
    </div>
  );
}
