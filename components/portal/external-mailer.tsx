'use client';

import { useState, type FormEvent } from 'react';
import { LecturerDialog } from '@/components/lecturer/lecturer-pages';
import { Banner, LoadingState, useAction, useLoader } from '@/components/learning/shared';
import { errorMessage } from '@/lib/learning-api';
import {
  createOrganisation,
  deleteOrganisation,
  downloadExternalMailAttachment,
  getExternalMailStatus,
  listExternalMail,
  listOrganisations,
  sendExternalMail,
  updateOrganisation,
  type ExternalMailMessage,
  type ExternalOrganisation,
  type OrganisationInput,
} from '@/lib/external-mail-api';
import './external-mailer.css';

const blankOrganisation: OrganisationInput = { name: '', email: '', contact: '', phone: '', address: '', notes: '' };
const formatDate = (value: string) => new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const splitAddresses = (value: string) => value.split(/[,;\n]+/).map((item) => item.trim()).filter(Boolean);

export function ExternalMailer() {
  const directory = useLoader(listOrganisations);
  const history = useLoader(listExternalMail);
  const delivery = useLoader(getExternalMailStatus);
  const organisationAction = useAction();
  const [editing, setEditing] = useState<ExternalOrganisation | 'new' | null>(null);
  const [orgInput, setOrgInput] = useState<OrganisationInput>(blankOrganisation);
  const [orgSearch, setOrgSearch] = useState('');
  const [mailSearch, setMailSearch] = useState('');
  const [organisationFilter, setOrganisationFilter] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [cc, setCc] = useState('');
  const [bcc, setBcc] = useState('');
  const [attachments, setAttachments] = useState<File[]>([]);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [viewing, setViewing] = useState<ExternalMailMessage | null>(null);
  const [viewingOrganisation, setViewingOrganisation] = useState<ExternalOrganisation | null>(null);
  const [composing, setComposing] = useState(false);
  const [confirmSend, setConfirmSend] = useState(false);
  const [deleting, setDeleting] = useState<ExternalOrganisation | null>(null);
  const [sendBusy, setSendBusy] = useState(false);
  const [sendNotice, setSendNotice] = useState('');
  const [sendError, setSendError] = useState('');

  const organisations = directory.data ?? [];
  const messages = history.data ?? [];
  const orgResults = organisations.filter((row) => `${row.name} ${row.email} ${row.contact ?? ''}`.toLowerCase().includes(orgSearch.toLowerCase()));
  const mailResults = messages.filter((row) =>
    (!organisationFilter || row.recipients.some((recipient) => recipient.organisationId === organisationFilter))
    && `${row.subject} ${row.body} ${row.recipients.map((recipient) => `${recipient.name ?? ''} ${recipient.email}`).join(' ')}`.toLowerCase().includes(mailSearch.toLowerCase()),
  );

  function startOrganisation(row: ExternalOrganisation | 'new') {
    setEditing(row);
    setOrgInput(row === 'new' ? blankOrganisation : {
      name: row.name, email: row.email, contact: row.contact ?? '', phone: row.phone ?? '', address: row.address ?? '', notes: row.notes ?? '',
    });
    organisationAction.setError('');
  }

  async function saveOrganisation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const ok = await organisationAction.run(
      () => editing === 'new' ? createOrganisation(orgInput) : updateOrganisation((editing as ExternalOrganisation).id, orgInput),
      editing === 'new' ? 'Organisation added.' : 'Organisation updated.',
    );
    if (ok) {
      setEditing(null);
      await directory.reload();
    }
  }

  async function removeOrganisation(row: ExternalOrganisation) {
    const ok = await organisationAction.run(() => deleteOrganisation(row.id), 'Organisation deleted.');
    if (ok) {
      setDeleting(null);
      setSelected((current) => current.filter((id) => id !== row.id));
      await directory.reload();
    }
  }

  function requestSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected.length) { setSendError('Select at least one organisation.'); return; }
    setSendError('');
    setConfirmSend(true);
  }

  async function send() {
    setSendBusy(true);
    setSendError('');
    setSendNotice('');
    try {
      const saved = await sendExternalMail({ organisationIds: selected, cc: splitAddresses(cc), bcc: splitAddresses(bcc), subject, body, attachments });
      setSendNotice(saved.status === 'SENT' ? 'Email sent and recorded.' : saved.status === 'PARTIAL' ? 'Some addresses were rejected. Check the activity record.' : 'Sending failed. Check the activity record for details.');
      if (saved.status === 'SENT' || saved.status === 'PARTIAL') {
        setSelected([]);
        setSubject('');
        setBody('');
        setCc('');
        setBcc('');
        setAttachments([]);
        setFileInputKey((key) => key + 1);
      }
      await history.reload();
      setConfirmSend(false);
      setComposing(false);
      setViewing(saved);
    } catch (error) {
      setConfirmSend(false);
      setSendError(`${errorMessage(error)} Check sent activity before trying again, as delivery may have occurred.`);
    } finally {
      setSendBusy(false);
    }
  }

  function chooseFiles(input: HTMLInputElement) {
    const next = Array.from(input.files ?? []);
    if (next.length > 5 || next.reduce((total, file) => total + file.size, 0) > 2 * 1024 * 1024) {
      setSendError('Attach up to 5 files, 2 MB total.');
      input.value = '';
      setAttachments([]);
      return;
    }
    setSendError('');
    setAttachments(next);
  }

  return (
    <div className="external-mailer-live">
      <header className="em-header">
        <div><p className="eyebrow">EXTERNAL COMMUNICATIONS</p><h1>Mailer</h1><p>Write to frequently contacted organisations and keep a shared record of outgoing email.</p></div>
        <span className={`em-connection ${delivery.data?.emailConfigured ? 'ready' : ''}`}>{delivery.loading ? 'Checking email…' : delivery.data?.emailConfigured ? 'SMTP configured' : 'Email delivery not configured'}</span>
      </header>
      <Banner notice={sendNotice || organisationAction.notice} error={sendError || organisationAction.error || directory.error || history.error || delivery.error} onClear={() => { setSendNotice(''); setSendError(''); organisationAction.setNotice(''); organisationAction.setError(''); }} />

      <section className="em-panel">
        <div className="em-panel-title"><div><h2>Compose email</h2><p>Select organisations from the shared directory and write your message.</p></div><button type="button" className="em-outline" onClick={() => setComposing(true)}>+ New email{selected.length ? ` · ${selected.length} selected` : ''}</button></div>
      </section>

      {composing && <LecturerDialog label="Compose email" onClose={() => { if (!sendBusy) { setConfirmSend(false); setComposing(false); } }} wide>
        <h2>{confirmSend ? 'Confirm email' : 'Compose email'}</h2>
        <Banner error={sendError} onClear={() => setSendError('')} />
        {confirmSend ? <div className="em-confirm">
          <p>Send <strong>{subject}</strong> to {selected.length} organisation{selected.length === 1 ? '' : 's'}?</p>
          <ul>{organisations.filter((row) => selected.includes(row.id)).map((row) => <li key={row.id}>{row.name} · {row.email}</li>)}</ul>
          {(cc || bcc) && <p>{cc && `CC: ${cc}`}{cc && bcc && ' · '}{bcc && `BCC: ${bcc}`}</p>}
          <p>{attachments.length} attachment{attachments.length === 1 ? '' : 's'}. Sent email cannot be recalled.</p>
          <div className="em-actions"><button type="button" disabled={sendBusy} onClick={() => void send()}>{sendBusy ? 'Sending…' : 'Send email'}</button><button type="button" className="em-outline" disabled={sendBusy} onClick={() => setConfirmSend(false)}>Back to email</button></div>
        </div> : <form onSubmit={requestSend} className="em-form">
          <label>To organisations <span className="em-hint">Required</span><input type="search" value={orgSearch} onChange={(event) => setOrgSearch(event.target.value)} placeholder="Find an organisation by name or email" /></label>
          <div className="em-recipient-grid" role="group" aria-label="Organisations">
            {orgResults.map((row) => <label key={row.id} className={selected.includes(row.id) ? 'chosen' : ''}>
              <input type="checkbox" checked={selected.includes(row.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, row.id] : current.filter((id) => id !== row.id))} />
              <span><strong>{row.name}</strong><small>{row.email}</small></span>
            </label>)}
            {!directory.loading && !orgResults.length && <p className="em-empty">No organisations found. Add one in the directory below.</p>}
          </div>
          <div className="em-two-col"><label>CC <span className="em-hint">Optional, separate addresses with commas</span><input type="text" value={cc} onChange={(event) => setCc(event.target.value)} placeholder="person@example.org" /></label><label>BCC <span className="em-hint">Optional, hidden from recipients</span><input type="text" value={bcc} onChange={(event) => setBcc(event.target.value)} placeholder="person@example.org" /></label></div>
          <label>Subject<input required minLength={2} maxLength={200} value={subject} onChange={(event) => setSubject(event.target.value)} /></label>
          <label>Message<textarea required minLength={2} maxLength={20000} rows={8} value={body} onChange={(event) => setBody(event.target.value)} /></label>
          <label>Attachments <span className="em-hint">Up to 5 files, 2 MB total</span><input key={fileInputKey} type="file" multiple onChange={(event) => chooseFiles(event.currentTarget)} /></label>
          {attachments.length > 0 && <ul className="em-file-list">{attachments.map((file, index) => <li key={`${file.name}-${index}`}>{file.name} <small>({Math.ceil(file.size / 1024)} KB)</small></li>)}</ul>}
          <div className="em-actions"><button type="submit" disabled={sendBusy || !delivery.data?.emailConfigured || !selected.length}>Review email</button><button type="button" className="em-outline" onClick={() => setComposing(false)}>Cancel</button>{!delivery.data?.emailConfigured && <span>SMTP must be configured before sending.</span>}</div>
        </form>}
      </LecturerDialog>}

      <section className="em-panel">
        <div className="em-panel-title"><div><h2>Sent activity</h2><p>{messages.length} email records shared across these offices.</p></div><div className="em-history-filters"><select aria-label="Filter sent activity by organisation" value={organisationFilter} onChange={(event) => setOrganisationFilter(event.target.value)}><option value="">All organisations</option>{organisations.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select><input type="search" value={mailSearch} onChange={(event) => setMailSearch(event.target.value)} placeholder="Search subject or recipient" aria-label="Search sent activity" /></div></div>
        {history.loading && !history.data ? <LoadingState /> : <div className="em-history">
          {mailResults.map((row) => <button type="button" key={row.id} onClick={() => setViewing(row)} className="em-history-row">
            <span><strong>{row.subject}</strong><small>To: {row.recipients.filter((recipient) => recipient.kind === 'TO').map((recipient) => recipient.name ?? recipient.email).join(', ')}</small><small>{row.createdBy ? `${row.createdBy.firstName} ${row.createdBy.surname}` : 'Former user'} · {formatDate(row.createdAt)}</small></span>
            <span className={`em-status ${row.status.toLowerCase()}`}>{row.status === 'PARTIAL' ? 'Partly sent' : row.status.toLowerCase()}</span>
          </button>)}
          {!mailResults.length && <p className="em-empty">{messages.length ? 'No email records match your search.' : 'No emails have been sent yet.'}</p>}
        </div>}
      </section>

      <section className="em-panel">
        <div className="em-panel-title"><div><h2>Organisation directory</h2><p>Contacts are available to all staff portals.</p></div><button type="button" className="em-outline" onClick={() => startOrganisation('new')}>+ Add organisation</button></div>
        {directory.loading && !directory.data ? <LoadingState /> : <div className="em-org-grid">
          {organisations.map((row) => <article key={row.id} className="em-org-card"><h3>{row.name}</h3><a href={`mailto:${row.email}`}>{row.email}</a><p>{row.contact || 'No contact person'}{row.phone ? ` · ${row.phone}` : ''}</p>{row.address && <small>{row.address}</small>}<div className="em-card-actions"><button type="button" onClick={() => { setSelected((current) => current.includes(row.id) ? current : [...current, row.id]); setComposing(true); }}>Compose</button><button type="button" onClick={() => setViewingOrganisation(row)}>View</button><button type="button" onClick={() => startOrganisation(row)}>Edit</button><button type="button" className="danger" onClick={() => { organisationAction.setError(''); setDeleting(row); }}>Delete</button></div></article>)}
          {!organisations.length && <p className="em-empty">No organisations saved yet.</p>}
        </div>}
      </section>

      {viewingOrganisation && <LecturerDialog label="Organisation details" onClose={() => setViewingOrganisation(null)} wide>
        <h2>{viewingOrganisation.name}</h2>
        <dl className="em-org-details">{([['Email', viewingOrganisation.email], ['Contact person', viewingOrganisation.contact], ['Phone', viewingOrganisation.phone], ['Address', viewingOrganisation.address], ['Notes', viewingOrganisation.notes]] as const).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl>
        <div className="em-card-actions"><button type="button" onClick={() => { const row = viewingOrganisation; setViewingOrganisation(null); startOrganisation(row); }}>Edit organisation</button><button type="button" onClick={() => { setSelected((current) => current.includes(viewingOrganisation.id) ? current : [...current, viewingOrganisation.id]); setViewingOrganisation(null); setComposing(true); }}>Compose email</button></div>
      </LecturerDialog>}

      {deleting && <LecturerDialog label="Delete organisation" onClose={() => { if (!organisationAction.busy) setDeleting(null); }}>
        <h2>Delete {deleting.name}?</h2>
        <p>Remove this organisation from the shared directory? Sent email records will remain.</p>
        <Banner error={organisationAction.error} onClear={() => organisationAction.setError('')} />
        <div className="em-actions"><button type="button" disabled={organisationAction.busy} onClick={() => void removeOrganisation(deleting)}>{organisationAction.busy ? 'Deleting…' : 'Delete organisation'}</button><button type="button" className="em-outline" disabled={organisationAction.busy} onClick={() => setDeleting(null)}>Cancel</button></div>
      </LecturerDialog>}

      {editing && <LecturerDialog label={editing === 'new' ? 'Add organisation' : 'Edit organisation'} onClose={() => setEditing(null)} wide>
        <h2>{editing === 'new' ? 'Add organisation' : 'Edit organisation'}</h2>
        <Banner error={organisationAction.error} />
        <form className="em-form" onSubmit={saveOrganisation}>
          <div className="em-two-col"><label>Organisation name<input required maxLength={150} value={orgInput.name} onChange={(event) => setOrgInput({ ...orgInput, name: event.target.value })} /></label><label>Email<input required type="email" maxLength={254} value={orgInput.email} onChange={(event) => setOrgInput({ ...orgInput, email: event.target.value })} /></label></div>
          <div className="em-two-col"><label>Contact person<input maxLength={120} value={orgInput.contact} onChange={(event) => setOrgInput({ ...orgInput, contact: event.target.value })} /></label><label>Phone<input type="tel" maxLength={60} value={orgInput.phone} onChange={(event) => setOrgInput({ ...orgInput, phone: event.target.value })} /></label></div>
          <label>Address<input maxLength={300} value={orgInput.address} onChange={(event) => setOrgInput({ ...orgInput, address: event.target.value })} /></label>
          <label>Notes<textarea rows={3} maxLength={2000} value={orgInput.notes} onChange={(event) => setOrgInput({ ...orgInput, notes: event.target.value })} /></label>
          <div className="em-actions"><button type="submit" disabled={organisationAction.busy}>{organisationAction.busy ? 'Saving…' : 'Save organisation'}</button><button type="button" className="em-outline" onClick={() => setEditing(null)}>Cancel</button></div>
        </form>
      </LecturerDialog>}

      {viewing && <LecturerDialog label="Email record" onClose={() => setViewing(null)} wide>
        <h2>{viewing.subject}</h2><p className="em-record-meta">{formatDate(viewing.createdAt)} · {viewing.createdBy ? `${viewing.createdBy.firstName} ${viewing.createdBy.surname}` : 'Former user'} · <span className={`em-status ${viewing.status.toLowerCase()}`}>{viewing.status.toLowerCase()}</span></p>
        {viewing.error && <Banner error={viewing.error} />}
        <div className="em-record-recipients">{(['TO', 'CC', 'BCC'] as const).map((kind) => { const rows = viewing.recipients.filter((row) => row.kind === kind); return rows.length ? <p key={kind}><strong>{kind}:</strong> {rows.map((row) => `${row.name ? `${row.name} <${row.email}>` : row.email} (${row.status.toLowerCase()})`).join('; ')}</p> : null; })}</div>
        <div className="em-record-body">{viewing.body}</div>
        <h3>Attachments</h3>{viewing.attachments.length ? <ul className="em-file-list">{viewing.attachments.map((file) => <li key={file.id}><button type="button" className="em-link" onClick={() => void downloadExternalMailAttachment(viewing.id, file.id, file.fileName).catch((error) => setSendError(errorMessage(error)))}>{file.fileName}</button> <small>({Math.ceil(file.sizeBytes / 1024)} KB)</small></li>)}</ul> : <p className="em-empty">No attachments.</p>}
      </LecturerDialog>}
    </div>
  );
}
