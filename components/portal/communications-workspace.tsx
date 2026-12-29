'use client';

import { RecordTable, RecordName } from './secretariat-records';
import { WorkDialog } from './work-dialog';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import {
  createAnnouncement,
  createRequisitionAnnouncement,
  downloadEventPaymentReceipt,
  createEvent,
  eventAction,
  listAnnouncements,
  listEvents,
  recordEventPayment,
  searchCommunicationRecipients,
  type AnnouncementCategory,
  type AnnouncementRecord,
  type CommunicationAudience,
  type EventCategory,
  type EventRecord,
  type EventStatus,
  type RecipientRecord,
} from '@/lib/communications-api';
import type { BackendRole } from '@/lib/api';
import { roles, type RoleSlug } from '@/lib/demo-data';

const categories: { value: AnnouncementCategory; label: string }[] = [
  { value: 'ACADEMIC_RESULTS', label: 'Academic results' },
  { value: 'ACADEMIC_CALENDAR', label: 'Academic calendar' },
  { value: 'POLICY_CHANGE', label: 'Policy change' },
  { value: 'GENERAL', label: 'General' },
  { value: 'STAFF', label: 'Staff' },
  { value: 'GRADUATION', label: 'Graduation' },
  { value: 'FINANCE', label: 'Finance' },
  { value: 'OTHER', label: 'Other' },
];

const financeAnnouncementCategories: { value: AnnouncementCategory; label: string }[] = [
  { value: 'FINANCE', label: 'Finance' },
  { value: 'GENERAL', label: 'General' },
];

const eventCategories: { value: EventCategory; label: string }[] = [
  { value: 'ACADEMIC', label: 'Academic' },
  { value: 'STUDENT', label: 'Student' },
  { value: 'STAFF', label: 'Staff' },
  { value: 'GRADUATION', label: 'Graduation' },
  { value: 'GENERAL', label: 'General' },
  { value: 'OTHER', label: 'Other' },
];

const audienceLabel: Record<CommunicationAudience, string> = {
  ALL_USERS: 'Staff and students',
  STUDENTS: 'Students',
  STAFF: 'Staff',
  SPECIFIC_USERS: 'Selected users',
};

const statusLabel: Record<EventStatus, string> = {
  DRAFT: 'Draft',
  PENDING_DIRECTOR: 'Awaiting Director',
  DIRECTOR_RETURNED: 'Returned by Director',
  PENDING_FINANCE: 'Awaiting Finance',
  FINANCE_RETURNED: 'Returned by Finance',
  FINANCE_REVIEWED: 'Finance approved',
  SCHEDULED: 'Scheduled',
  PARTIALLY_PAID: 'Partially paid',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  REJECTED: 'Rejected',
};

function formatDate(value: string) {
  return new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function personName(person: { firstName: string; middleName?: string | null; surname: string }) {
  return [person.firstName, person.middleName, person.surname].filter(Boolean).join(' ');
}

function RecipientPicker({
  audience,
  onAudienceChange,
  selected,
  onSelectedChange,
}: {
  audience: CommunicationAudience;
  onAudienceChange: (audience: CommunicationAudience) => void;
  selected: RecipientRecord[];
  onSelectedChange: (recipients: RecipientRecord[]) => void;
}) {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<RecipientRecord[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (audience !== 'SPECIFIC_USERS') return;
    let active = true;
    const timer = window.setTimeout(() => {
      searchCommunicationRecipients(search.trim())
        .then((items) => {
          if (active) {
            setResults(items);
            setError('');
          }
        })
        .catch((reason: unknown) => {
          if (active) setError(reason instanceof Error ? reason.message : 'Unable to search users.');
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [audience, search]);

  function toggle(recipient: RecipientRecord) {
    const exists = selected.some((item) => item.id === recipient.id);
    onSelectedChange(
      exists ? selected.filter((item) => item.id !== recipient.id) : [...selected, recipient],
    );
  }

  return (
    <div className="connected-field">
      <label>
        Audience
        <select
          value={audience}
          onChange={(event) => {
            onAudienceChange(event.target.value as CommunicationAudience);
            onSelectedChange([]);
          }}
        >
          <option value="ALL_USERS">All staff and students</option>
          <option value="STUDENTS">Students</option>
          <option value="STAFF">Staff</option>
          <option value="SPECIFIC_USERS">Specific users</option>
        </select>
      </label>
      {audience === 'SPECIFIC_USERS' && (
        <div className="communication-recipient-picker">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name or email"
            aria-label="Search users"
          />
          {error && <p className="connected-error">{error}</p>}
          <div className="communication-recipient-results">
            {results.map((recipient) => (
              <label key={recipient.id} className="communication-recipient-option">
                <input
                  type="checkbox"
                  checked={selected.some((item) => item.id === recipient.id)}
                  onChange={() => toggle(recipient)}
                />
                <span>
                  {recipient.fullName}
                  <small>{recipient.email} · {recipient.role.replaceAll('_', ' ')}</small>
                </span>
              </label>
            ))}
            {results.length === 0 && !error && <small>Search for active users to select.</small>}
          </div>
          <small>{selected.length} selected</small>
        </div>
      )}
    </div>
  );
}

export function CommunicationsWorkspace({
  role,
  section,
}: {
  role: RoleSlug;
  section: 'Announcements' | 'Events';
}) {
  const { user, token, demoMode } = useAuth();
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [recordSearch, setRecordSearch] = useState('');
  const [recordFilter,setRecordFilter] = useState('');
  const query = role === 'secretariat' ? recordSearch.trim().toLowerCase() : '';
  const visibleEvents = events.filter(item => (!recordFilter || item.status === recordFilter) && [item.title,item.description,item.location,item.spoc,statusLabel[item.status]].join(' ').toLowerCase().includes(query));
  const visibleAnnouncements = announcements.filter(item => (!recordFilter || item.category === recordFilter) && [item.title,item.body,item.category].join(' ').toLowerCase().includes(query));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [linkedRequisitionId, setLinkedRequisitionId] = useState('');
  const [audience, setAudience] = useState<CommunicationAudience>('ALL_USERS');
  const [selectedRecipients, setSelectedRecipients] = useState<RecipientRecord[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<AnnouncementCategory>('GENERAL');
  const [eventCategory, setEventCategory] = useState<EventCategory>('GENERAL');
  const [eventCategoryFilter, setEventCategoryFilter] = useState<EventCategory | ''>('');
  const [location, setLocation] = useState('');
  const [spoc, setSpoc] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [requiresDirectorApproval, setRequiresDirectorApproval] = useState(true);
  const [requiresPayment, setRequiresPayment] = useState(false);
  const [amount, setAmount] = useState('');
  const [beneficiaryName, setBeneficiaryName] = useState('');
  const [destinationAccount, setDestinationAccount] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [paymentEvent, setPaymentEvent] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('BANK_TRANSFER');
  const [paymentReference, setPaymentReference] = useState('');
  const [receipt, setReceipt] = useState<File | null>(null);
  const [busyReceipt, setBusyReceipt] = useState('');

  const backendRole = (user?.role ?? '') as BackendRole;
  const announcementCategories =
    role === 'finance' ? financeAnnouncementCategories : categories;
  const canCreate = section === 'Announcements'
    ? ['secretariat', 'administration', 'system-admin', 'finance'].includes(role)
    : ['secretariat', 'administration', 'system-admin'].includes(role);
  const isDirector = backendRole === 'DIRECTOR' || role === 'director';
  const isFinance = backendRole === 'FINANCE' || role === 'finance';

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (section === 'Announcements') {
        const result = await listAnnouncements({ limit: 100 });
        setAnnouncements(result.items);
      } else {
        const result = await listEvents({
          category: eventCategoryFilter || undefined,
          limit: 100,
        });
        setEvents(result.items);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : `Unable to load ${section.toLowerCase()}.`);
    } finally {
      setLoading(false);
    }
  }, [eventCategoryFilter, section]);

  useEffect(() => {
    if (section !== 'Announcements' || !canCreate) return;
    const requisitionId = new URLSearchParams(window.location.search).get('requisitionId');
    if (!requisitionId) return;
    const timer = window.setTimeout(() => {
      setLinkedRequisitionId(requisitionId);
      setShowForm(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [canCreate, section]);

  useEffect(() => {
    if (!token || demoMode) return;
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [demoMode, load, token]);

  function clearForm() {
    setTitle('');
    setBody('');
    setCategory('GENERAL');
    setEventCategory('GENERAL');
    setAudience('ALL_USERS');
    setSelectedRecipients([]);
    setLocation('');
    setSpoc('');
    setStartsAt('');
    setEndsAt('');
    setRequiresDirectorApproval(true);
    setRequiresPayment(false);
    setAmount('');
    setBeneficiaryName('');
    setDestinationAccount('');
    setLinkedRequisitionId('');
    setShowForm(false);
    if (window.location.search) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }

  async function saveAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const input = {
        title: title.trim(),
        body: body.trim(),
        category,
        audience,
        recipientIds: selectedRecipients.map((item) => item.id),
      };
      if (linkedRequisitionId) {
        await createRequisitionAnnouncement(linkedRequisitionId, input);
      } else {
        await createAnnouncement(input);
      }
      clearForm();
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to publish announcement.');
    } finally {
      setSaving(false);
    }
  }

  async function saveEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await createEvent({
        title: title.trim(),
        description: body.trim(),
        location: location.trim(),
        spoc: spoc.trim(),
        startsAt: new Date(startsAt).toISOString(),
        endsAt: endsAt ? new Date(endsAt).toISOString() : undefined,
        category: eventCategory,
        audience,
        recipientIds: selectedRecipients.map((item) => item.id),
        requiresDirectorApproval,
        requiresPayment,
        amount: requiresPayment ? Number(amount) : 0,
        beneficiaryName: requiresPayment ? beneficiaryName.trim() : undefined,
        destinationAccount: requiresPayment ? destinationAccount.trim() : undefined,
      });
      clearForm();
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to create event.');
    } finally {
      setSaving(false);
    }
  }

  async function performAction(
    id: string,
    action: 'submit' | 'director-review' | 'finance-review' | 'status',
    values: Record<string, unknown> = {},
  ) {
    setSaving(true);
    setError('');
    try {
      await eventAction(id, action, values);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update event.');
    } finally {
      setSaving(false);
    }
  }

  async function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!receipt || !paymentEvent) return;
    setSaving(true);
    setError('');
    try {
      await recordEventPayment(paymentEvent, {
        amount: Number(paymentAmount),
        method: paymentMethod,
        reference: paymentReference || undefined,
        receipt,
      });
      setPaymentEvent('');
      setPaymentAmount('');
      setPaymentReference('');
      setReceipt(null);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to record event payment.');
    } finally {
      setSaving(false);
    }
  }

  async function downloadReceipt(item: EventRecord, payment: EventRecord['payments'][number]) {
    setBusyReceipt(payment.id);
    setError('');
    try {
      await downloadEventPaymentReceipt(item.id, payment.id, payment.receiptOriginalName);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to download receipt.');
    } finally {
      setBusyReceipt('');
    }
  }

  const renderEvent = (item: EventRecord) => (
                <article className="communication-card" key={item.id}>
                  <div className="communication-card-heading">
                    <div>
                      <span className="communication-badge">{eventCategories.find((category) => category.value === item.category)?.label ?? item.category}</span>
                      <span className={`communication-badge status-${item.status.toLowerCase()}`}>{statusLabel[item.status]}</span>
                      <h3>{item.title}</h3>
                    </div>
                    <time>{formatDate(item.startsAt)}</time>
                  </div>
                  <p>{item.description}</p>
                  <small>
                    {item.location} · SPOC: {item.spoc} · {audienceLabel[item.audience]}
                    {item.requiresPayment ? ` · MWK ${Number(item.amountPaid).toLocaleString()} / ${Number(item.amount).toLocaleString()} paid` : ''}
                  </small>
                  {item.approvalLogs.length > 0 && (
                    <details className="communication-history">
                      <summary>Review history ({item.approvalLogs.length})</summary>
                      {item.approvalLogs.map((log) => (
                        <p key={log.id}>{log.action.replaceAll('_', ' ')} · {personName(log.actor)} · {formatDate(log.createdAt)}{log.note ? ` — ${log.note}` : ''}</p>
                      ))}
                    </details>
                  )}
                  {item.payments.length > 0 && (
                    <details className="communication-history">
                      <summary>Finance receipts ({item.payments.length})</summary>
                      {item.payments.map((payment) => (
                        <p key={payment.id}>
                          MWK {Number(payment.amount).toLocaleString()} · {payment.method.replaceAll('_', ' ')}
                          {payment.reference ? ` · ${payment.reference}` : ''}
                          {' · '}{payment.receiptOriginalName}
                          {' · '}
                          <button
                            className="connected-quiet"
                            type="button"
                            disabled={busyReceipt === payment.id}
                            onClick={() => void downloadReceipt(item, payment)}
                          >
                            {busyReceipt === payment.id ? 'Preparing…' : 'Download receipt'}
                          </button>
                        </p>
                      ))}
                    </details>
                  )}
                  {canCreate && ['DRAFT', 'DIRECTOR_RETURNED', 'FINANCE_RETURNED'].includes(item.status) && (
                    <div className="communication-actions">
                      <button className="connected-primary" disabled={saving} onClick={() => void performAction(item.id, 'submit')}>Submit for review</button>
                    </div>
                  )}
                  {isDirector && item.status === 'PENDING_DIRECTOR' && (
                    <div className="communication-actions">
                      <input aria-label="Review note" placeholder="Note required to return or reject" value={notes[item.id] ?? ''} onChange={(e) => setNotes({ ...notes, [item.id]: e.target.value })} />
                      <button className="connected-primary" disabled={saving} onClick={() => void performAction(item.id, 'director-review', { action: 'APPROVE' })}>Approve</button>
                      <button className="connected-secondary" disabled={saving || !notes[item.id]?.trim()} onClick={() => void performAction(item.id, 'director-review', { action: 'RETURN', note: notes[item.id] })}>Return</button>
                      <button className="connected-danger" disabled={saving || !notes[item.id]?.trim()} onClick={() => void performAction(item.id, 'director-review', { action: 'REJECT', note: notes[item.id] })}>Reject</button>
                    </div>
                  )}
                  {isFinance && item.status === 'PENDING_FINANCE' && (
                    <div className="communication-actions">
                      <input aria-label="Finance review note" placeholder="Note required to return" value={notes[item.id] ?? ''} onChange={(e) => setNotes({ ...notes, [item.id]: e.target.value })} />
                      <button className="connected-primary" disabled={saving} onClick={() => void performAction(item.id, 'finance-review', { action: 'APPROVE_PAYMENT' })}>Approve payment</button>
                      <button className="connected-secondary" disabled={saving || !notes[item.id]?.trim()} onClick={() => void performAction(item.id, 'finance-review', { action: 'RETURN', note: notes[item.id] })}>Return</button>
                    </div>
                  )}
                  {isFinance && ['FINANCE_REVIEWED', 'PARTIALLY_PAID'].includes(item.status) && (
                    <form className="communication-actions payment-form" onSubmit={submitPayment}>
                      <input aria-label="Payment amount" type="number" min="0.01" step="0.01" placeholder="Amount (MWK)" required value={paymentEvent === item.id ? paymentAmount : ''} onChange={(e) => { setPaymentEvent(item.id); setPaymentAmount(e.target.value); }} />
                      <select aria-label="Payment method" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                        {['BANK_TRANSFER', 'CASH', 'AIRTEL_MONEY', 'TNM_MPAMBA', 'OTHER'].map((method) => <option key={method} value={method}>{method.replaceAll('_', ' ')}</option>)}
                      </select>
                      <input aria-label="Payment reference" placeholder="Transfer reference" value={paymentEvent === item.id ? paymentReference : ''} onChange={(e) => { setPaymentEvent(item.id); setPaymentReference(e.target.value); }} />
                      <input aria-label="Transfer receipt" type="file" accept=".pdf,.png,.jpg,.jpeg" required onChange={(e) => { setPaymentEvent(item.id); setReceipt(e.target.files?.[0] ?? null); }} />
                      <button className="connected-primary" type="submit" disabled={saving || paymentEvent !== item.id || !receipt}>Record external payment</button>
                    </form>
                  )}
                  {canCreate && item.status === 'SCHEDULED' && (
                    <div className="communication-actions">
                      <button className="connected-secondary" disabled={saving} onClick={() => void performAction(item.id, 'status', { status: 'COMPLETED' })}>Mark completed</button>
                      <button className="connected-danger" disabled={saving} onClick={() => void performAction(item.id, 'status', { status: 'CANCELLED' })}>Cancel event</button>
                    </div>
                  )}
                </article>
  );
  const renderAnnouncement = (announcement: AnnouncementRecord) => (
                <article className="communication-card" key={announcement.id}>
                  <div className="communication-card-heading">
                    <div>
                      <span className="communication-badge">{categories.find((item) => item.value === announcement.category)?.label}</span>
                      <h3>{announcement.title}</h3>
                    </div>
                    <time>{formatDate(announcement.publishedAt)}</time>
                  </div>
                  <p>{announcement.body}</p>
                  <small>
                    To {audienceLabel[announcement.audience]} · {announcement._count.recipients} recipients
                    {announcement.requisition ? ` · ${announcement.requisition.requestNumber}` : ''}
                  </small>
                </article>
  );
  if (!token || demoMode) {
    return (
      <section className="connected-workspace">
        <header className="connected-heading">
          <div>
            <p className="eyebrow">{roles[role].label.toUpperCase()} · COMMUNICATION</p>
            <h1>{section}</h1>
            <p>Sign in to connect to the live institutional records.</p>
          </div>
        </header>
        <div className="connected-panel">Live {section.toLowerCase()} are available after signing in.</div>
      </section>
    );
  }

  return (
    <section className="connected-workspace communications-workspace">
      <header className="connected-heading">
        <div>
          <p className="eyebrow">{roles[role].label.toUpperCase()} · COMMUNICATION</p>
          <h1>{section}</h1>
          <p>
            {section === 'Announcements'
              ? 'Publish categorized institutional updates to staff, students or selected users.'
              : 'Plan events, route approvals and record Finance review in one place.'}
          </p>
        </div>
        {canCreate && (
          <button className="connected-primary" type="button" onClick={() => { setError(""); setShowForm(true); }}>
            {section === 'Announcements' ? 'New announcement' : 'Plan event'}
          </button>
        )}
      </header>

      {error && <div className="connected-error" role="alert">{error}</div>}

      {showForm && (
        <WorkDialog enabled={role === 'secretariat'} title={section === 'Announcements' ? 'New announcement' : 'Plan event'} busy={saving} error={error} onDismiss={clearForm}>
        <form
          className="connected-panel communication-form"
          onSubmit={section === 'Announcements' ? saveAnnouncement : saveEvent}
        >
          <div className="connected-panel-heading">
            <div>
              <h2>{section === 'Announcements' ? 'Publish announcement' : 'Plan an event'}</h2>
              <span>Recipients and workflow actions are saved to the institutional record.</span>
              {linkedRequisitionId && <span>Linked to approved requisition {linkedRequisitionId}.</span>}
            </div>
          </div>
          <div className="communication-form-grid">
            <label>
              Title
              <input required minLength={3} maxLength={180} value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            {section === 'Announcements' && (
              <label>
                Category
                <select value={category} onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}>
                  {announcementCategories.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}
                </select>
              </label>
            )}
            {section === 'Events' && (
              <>
                <label>
                  Event category
                  <select value={eventCategory} onChange={(e) => setEventCategory(e.target.value as EventCategory)}>
                    {eventCategories.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}
                  </select>
                </label>
                <label>
                  Single point of contact
                  <input required value={spoc} onChange={(e) => setSpoc(e.target.value)} />
                </label>
                <label>
                  Starts
                  <input required type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
                </label>
                <label>
                  Ends (optional)
                  <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
                </label>
                <label>
                  Location
                  <input required value={location} onChange={(e) => setLocation(e.target.value)} />
                </label>
              </>
            )}
          </div>
          <label>
            {section === 'Announcements' ? 'Announcement' : 'Event details'}
            <textarea required rows={5} value={body} onChange={(e) => setBody(e.target.value)} />
          </label>
          <RecipientPicker
            audience={audience}
            onAudienceChange={setAudience}
            selected={selectedRecipients}
            onSelectedChange={setSelectedRecipients}
          />
          {section === 'Events' && (
            <div className="communication-options">
              <label className="communication-checkbox">
                <input type="checkbox" checked={requiresDirectorApproval} onChange={(e) => setRequiresDirectorApproval(e.target.checked)} />
                Director approval required
              </label>
              <label className="communication-checkbox">
                <input type="checkbox" checked={requiresPayment} onChange={(e) => setRequiresPayment(e.target.checked)} />
                Finance processing required
              </label>
              {requiresPayment && (
                <div className="communication-form-grid">
                  <label>
                    Approved budget (MWK)
                    <input type="number" min="0.01" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
                  </label>
                  <label>
                    Beneficiary
                    <input required value={beneficiaryName} onChange={(e) => setBeneficiaryName(e.target.value)} />
                  </label>
                  <label>
                    Destination account
                    <input required value={destinationAccount} onChange={(e) => setDestinationAccount(e.target.value)} />
                  </label>
                </div>
              )}
            </div>
          )}
          <div className="communication-form-actions">
            <button type="button" className="connected-secondary" disabled={saving} onClick={clearForm}>Cancel</button>
            <button type="submit" className="connected-primary" disabled={saving}>
              {saving ? 'Saving…' : section === 'Announcements' ? 'Publish now' : 'Save draft'}
            </button>
          </div>
        </form>
        </WorkDialog>
      )}

      <div className="connected-panel">
        <div className="connected-panel-heading">
          <div>
            <h2>{section === 'Announcements' ? 'Published announcements' : 'Event register'}</h2>
            <span>{section === 'Announcements' ? visibleAnnouncements.length : visibleEvents.length} records</span>
          </div>
          {role === 'secretariat' && <input className="sw-search" type="search" aria-label={'Search ' + section}
            placeholder={'Search ' + section.toLowerCase() + '...'} value={recordSearch} onChange={e=>setRecordSearch(e.target.value)}/>}
          {role==='secretariat' && <select aria-label="Filter records" value={recordFilter} onChange={e=>setRecordFilter(e.target.value)}>
            <option value="">{section==='Events'?'All statuses':'All categories'}</option>
            {section==='Events' ? Object.entries(statusLabel).map(([key,label])=><option key={key} value={key}>{label}</option>) :
              categories.map(c=><option key={c.value} value={c.value}>{c.label}</option>)}
          </select>}
          {section === 'Events' && (
            <label>
              Category
              <select
                aria-label="Filter events by category"
                value={eventCategoryFilter}
                onChange={(event) => setEventCategoryFilter(event.target.value as EventCategory | '')}
              >
                <option value="">All event categories</option>
                {eventCategories.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}
              </select>
            </label>
          )}
        </div>
        {loading ? (
          <p className="connected-empty">Loading live records…</p>
        ) : section === 'Announcements' ? (
          visibleAnnouncements.length ? (
            role==='secretariat' ? <RecordTable key={recordSearch+recordFilter} label="Announcements" rows={visibleAnnouncements} rowKey={r=>r.id}
              columns={[
                {title:'Announcement',value:r=>r.title,render:r=><RecordName title={r.title} note={r.requisition?.requestNumber}/>},
                {title:'Audience',value:r=>audienceLabel[r.audience],render:r=><RecordName title={audienceLabel[r.audience]} note={r._count.recipients+' recipients'}/>},
                {title:'Published',value:r=>r.publishedAt,render:r=>formatDate(r.publishedAt)},
                {title:'Category',value:r=>r.category,render:r=><span className="sr-pill">{categories.find(c=>c.value===r.category)?.label || r.category}</span>},
              ]} details={renderAnnouncement}/> : (
              <div className="communication-list">{visibleAnnouncements.map(renderAnnouncement)}</div>
            )
          ) : <p className="connected-empty">No announcements to display.</p>
        ) : (
          visibleEvents.length ? (
            role==='secretariat' ? <RecordTable key={recordSearch+recordFilter+eventCategoryFilter} label="Events" rows={visibleEvents} rowKey={r=>r.id}
              columns={[
                {title:'Event',value:r=>r.title,render:r=><RecordName title={r.title} note={eventCategories.find(c=>c.value===r.category)?.label}/>},
                {title:'Location',value:r=>r.location,render:r=><RecordName title={r.location} note={r.spoc}/>},
                {title:'Starts',value:r=>r.startsAt,render:r=>formatDate(r.startsAt)},
                {title:'Status',value:r=>statusLabel[r.status],render:r=><span className="sr-pill" data-status={r.status}>{statusLabel[r.status]}</span>},
              ]} details={renderEvent}/> : (
              <div className="communication-list">{visibleEvents.map(renderEvent)}</div>
            )
          ) : <p className="connected-empty">No events are available for this workspace.</p>
        )}
      </div>
    </section>
  );
}
