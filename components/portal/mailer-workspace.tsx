'use client';

import { RecordTable, RecordName } from './secretariat-records';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Building2, Mail, Paperclip, Plus, Search, Send, Trash2, Users } from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import {
  createMailerContact,
  deleteMailerContact,
  listMailerContacts,
  listMailerMessages,
  sendMailerMessage,
  type MailerContactRecord,
  type MailerMessageRecord,
} from '@/lib/mailer-api';
import { roles, type RoleSlug } from '@/lib/demo-data';

function formatDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function MailerWorkspace({ role }: { role: RoleSlug }) {
  const { token, demoMode } = useAuth();
  const [contacts, setContacts] = useState<MailerContactRecord[]>([]);
  const [messages, setMessages] = useState<MailerMessageRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [directoryQuery, setDirectoryQuery] = useState('');
  const [messageQuery, setMessageQuery] = useState('');
  const [adding, setAdding] = useState(false);

  const [newContact, setNewContact] = useState({
    name: '',
    email: '',
    contactName: '',
    phone: '',
    address: '',
  });

  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const [contactRows, messageRows] = await Promise.all([
        listMailerContacts(),
        listMailerMessages(),
      ]);
      setContacts(contactRows);
      setMessages(messageRows);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load Mailer records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token || demoMode) {
      setLoading(false);
      return;
    }
    const timer = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(timer);
  }, [demoMode, loadData, token]);

  const filteredContacts = useMemo(() => {
    const q = directoryQuery.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.contactName?.toLowerCase().includes(q) ?? false),
    );
  }, [contacts, directoryQuery]);

  const filteredMessages = useMemo(() => {
    const q = messageQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        m.subject.toLowerCase().includes(q) ||
        m.body.toLowerCase().includes(q) ||
        m.recipientNames.toLowerCase().includes(q) ||
        m.recipientEmails.toLowerCase().includes(q),
    );
  }, [messageQuery, messages]);

  const selectedContacts = useMemo(
    () => contacts.filter((c) => selectedIds.includes(c.id)),
    [contacts, selectedIds],
  );

  async function handleAddContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const created = await createMailerContact({
        name: newContact.name,
        email: newContact.email,
        contactName: newContact.contactName || undefined,
        phone: newContact.phone || undefined,
        address: newContact.address || undefined,
      });
      setNewContact({ name: '', email: '', contactName: '', phone: '', address: '' });
      setAdding(false);
      setSelectedIds((current) => [...current, created.id]);
      setNotice(`Added ${created.name} to the directory.`);
      await loadData();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to add contact.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteContact(contact: MailerContactRecord) {
    setBusy(true);
    setError('');
    try {
      await deleteMailerContact(contact.id);
      setSelectedIds((current) => current.filter((id) => id !== contact.id));
      setNotice(`Removed ${contact.name} from directory.`);
      await loadData();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to remove contact.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selectedContacts.length === 0) {
      setError('Select at least one recipient organisation or contact.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await sendMailerMessage({
        subject,
        body,
        recipientEmails: selectedContacts.map((c) => c.email),
        recipientNames: selectedContacts.map((c) => c.name),
        attachmentName: attachmentName.trim() || undefined,
      });
      setSubject('');
      setBody('');
      setAttachmentName('');
      setNotice(`Correspondence sent and logged for ${selectedContacts.length} recipient(s).`);
      await loadData();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to send correspondence.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="workflow-page fee-accounts-dashboard">
      <header className="fee-accounts-header reports-header-divider">
        <div className="fee-accounts-title">
          <span className="balances-title-icon">
            <Mail aria-hidden="true" />
          </span>
          <div>
            <p className="eyebrow">{roles[role].label.toUpperCase()} · EXTERNAL COMMUNICATIONS</p>
            <h1>Mailer</h1>
            <p>Manage partner contacts and record outgoing institutional correspondence.</p>
          </div>
        </div>
      </header>

      {(demoMode || !token) && (
        <p className="flow-hint" role="status">
          Sign in to manage contacts and send correspondence through the backend.
        </p>
      )}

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

      <section className="fee-account-metrics" aria-label="Mailer summary">
        <article className="fee-account-metric fee-metric-blue">
          <span>
            <Building2 aria-hidden="true" />
          </span>
          <div>
            <small>Directory Contacts</small>
            <strong>{loading ? '…' : contacts.length}</strong>
            <em>Saved partners &amp; offices</em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-green">
          <span>
            <Send aria-hidden="true" />
          </span>
          <div>
            <small>Messages Sent</small>
            <strong>{loading ? '…' : messages.length}</strong>
            <em>Recorded correspondence</em>
          </div>
        </article>

        <article className="fee-account-metric fee-metric-purple">
          <span>
            <Users aria-hidden="true" />
          </span>
          <div>
            <small>Selected Recipients</small>
            <strong>{selectedContacts.length}</strong>
            <em>Ready to compose</em>
          </div>
        </article>
      </section>

      <div className="receipts-workspace-grid">
        <section className="fee-account-panel" aria-label="Compose correspondence">
          <div className="fee-account-panel-heading">
            <div>
              <h2>
                <Send aria-hidden="true" />
                Compose Correspondence
              </h2>
              <p>Select contacts on the right, then write and log outgoing correspondence.</p>
            </div>
          </div>

          <form className="flow-form" style={{ margin: 0, display: 'grid', gap: '0.85rem' }} onSubmit={handleSend}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#36506d' }}>To:</span>
              {selectedContacts.length === 0 ? (
                <span style={{ fontSize: '11px', color: '#7c8ea3' }}>No recipients selected</span>
              ) : (
                selectedContacts.map((c) => (
                  <span key={c.id} className="reports-category-pill is-collections">
                    {c.name} ({c.email})
                  </span>
                ))
              )}
            </div>

            <label>
              Subject
              <input
                required
                minLength={2}
                maxLength={220}
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                placeholder="e.g. Semester 2 Academic Schedule & Fee Circular"
              />
            </label>

            <label>
              Message Body
              <textarea
                required
                minLength={2}
                rows={5}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder="Write the correspondence details…"
              />
            </label>

            <label>
              Attachment Reference (optional)
              <div className="balances-search-input-wrap">
                <Paperclip aria-hidden="true" />
                <input
                  type="text"
                  value={attachmentName}
                  onChange={(event) => setAttachmentName(event.target.value)}
                  placeholder="e.g. Official-Circular-2026.pdf"
                />
              </div>
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="submit"
                className="fee-header-button fee-header-primary"
                disabled={demoMode || !token || busy || selectedContacts.length === 0}
              >
                <Send size={14} aria-hidden="true" />
                {busy ? 'Sending…' : 'Send Correspondence'}
              </button>
            </div>
          </form>
        </section>

        <aside className="fee-account-panel" aria-label="Partner directory">
          <div className="fee-account-panel-heading">
            <div>
              <h2>
                <Building2 aria-hidden="true" />
                Directory
              </h2>
            </div>
            <button
              type="button"
              className="fee-header-button fee-header-secondary"
              disabled={demoMode || !token}
              onClick={() => setAdding((v) => !v)}
            >
              <Plus size={14} aria-hidden="true" />
              {adding ? 'Close' : 'Add Contact'}
            </button>
          </div>

          {adding && (
            <form
              className="flow-form"
              style={{ marginBottom: '1rem', display: 'grid', gap: '0.6rem', padding: '0.85rem', background: '#f8fafd', borderRadius: '10px', border: '1px solid #dce5f1' }}
              onSubmit={handleAddContact}
            >
              <input
                required
                placeholder="Organisation / Partner name *"
                value={newContact.name}
                onChange={(e) => setNewContact({ ...newContact, name: e.target.value })}
              />
              <input
                required
                type="email"
                placeholder="Email address *"
                value={newContact.email}
                onChange={(e) => setNewContact({ ...newContact, email: e.target.value })}
              />
              <input
                placeholder="Contact person"
                value={newContact.contactName}
                onChange={(e) => setNewContact({ ...newContact, contactName: e.target.value })}
              />
              <input
                placeholder="Phone"
                value={newContact.phone}
                onChange={(e) => setNewContact({ ...newContact, phone: e.target.value })}
              />
              <button type="submit" className="fee-header-button fee-header-primary" disabled={busy}>
                Save Contact
              </button>
            </form>
          )}

          <div className="balances-search-input-wrap" style={{ marginBottom: '0.75rem' }}>
            <Search aria-hidden="true" />
            <input
              type="search"
              placeholder="Filter contacts…"
              value={directoryQuery}
              onChange={(e) => setDirectoryQuery(e.target.value)}
            />
          </div>

          <div style={{ display: 'grid', gap: '0.5rem', maxHeight: 340, overflowY: 'auto' }}>
            {loading ? (
              <p className="fee-table-empty">Loading contacts…</p>
            ) : filteredContacts.length === 0 ? (
              <p className="fee-table-empty">No saved contacts yet. Add one above.</p>
            ) : (
              role==='secretariat' ? <RecordTable label="Contacts" rows={filteredContacts} rowKey={r=>r.id}
                columns={[{title:'Contact',value:r=>r.name,render:r=><label className="sr-contact">
                  <input type="checkbox" checked={selectedIds.includes(r.id)} onChange={e=>{
                    const checked=e.target.checked;
                    setSelectedIds(ids=>checked?[...ids,r.id]:ids.filter(id=>id!==r.id));
                  }}/><RecordName title={r.name} note={r.email}/></label>}]}
                action={r=><button className="receipts-icon-btn" aria-label={'Remove '+r.name} disabled={busy} onClick={()=>void handleDeleteContact(r)}><Trash2 size={15}/></button>}/> :
              filteredContacts.map((contact) => {
                const checked = selectedIds.includes(contact.id);
                return (
                  <div
                    key={contact.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      padding: '0.6rem 0.75rem',
                      borderRadius: '9px',
                      border: `1px solid ${checked ? '#1762c8' : '#e1e9f2'}`,
                      background: checked ? '#f2f7ff' : '#fff',
                    }}
                  >
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer', flex: 1, minWidth: 0 }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedIds((current) =>
                            checked ? current.filter((id) => id !== contact.id) : [...current, contact.id],
                          )
                        }
                      />
                      <div style={{ minWidth: 0 }}>
                        <strong style={{ display: 'block', fontSize: '11.5px', color: '#142f4f' }}>{contact.name}</strong>
                        <small style={{ display: 'block', fontSize: '10px', color: '#637a96', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {contact.email}
                        </small>
                      </div>
                    </label>
                    <button
                      type="button"
                      className="receipts-icon-btn"
                      title="Remove contact"
                      disabled={busy}
                      onClick={() => void handleDeleteContact(contact)}
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>

      <section className="fee-account-panel" style={{ marginTop: 14 }} aria-label="Sent correspondence log">
        <div className="fee-account-panel-heading">
          <div>
            <h2>
              <Mail aria-hidden="true" />
              Sent Correspondence
            </h2>
          </div>
          <div className="balances-search-input-wrap" style={{ minWidth: 220 }}>
            <Search aria-hidden="true" />
            <input
              type="search"
              placeholder="Search sent messages…"
              value={messageQuery}
              onChange={(e) => setMessageQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="receipts-table-wrap">
          <table className="payments-table">
            <thead>
              <tr>
                <th>Subject</th>
                <th>Recipients</th>
                <th>Sent By</th>
                <th>Sent At</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} className="fee-table-empty">Loading correspondence…</td>
                </tr>
              ) : filteredMessages.length === 0 ? (
                <tr>
                  <td colSpan={4} className="fee-table-empty">No outgoing messages recorded yet.</td>
                </tr>
              ) : (
                filteredMessages.map((msg) => (
                  <tr key={msg.id}>
                    <td>
                      <strong style={{ display: 'block', color: '#142f4f' }}>{msg.subject}</strong>
                      <small style={{ color: '#637a96' }}>{msg.body.slice(0, 80)}{msg.body.length > 80 ? '…' : ''}</small>
                    </td>
                    <td>
                      <span style={{ display: 'block' }}>{msg.recipientNames}</span>
                      <small style={{ color: '#637a96' }}>{msg.recipientEmails}</small>
                    </td>
                    <td>{msg.sender.firstName} {msg.sender.surname}</td>
                    <td>{formatDate(msg.sentAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
