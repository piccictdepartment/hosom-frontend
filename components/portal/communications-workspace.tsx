'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import DOMPurify from 'dompurify';
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, FileText, MapPin, Paperclip, Pencil, UsersRound, X } from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { StudentModal } from '@/components/student/student-modal';
import {
  createAnnouncement,
  createRequisitionAnnouncement,
  downloadEventPaymentReceipt,
  createEvent,
  updateEvent,
  uploadEventAttachment,
  downloadEventAttachment,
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
import { ALL_BACKEND_ROLES, ROLE_LABELS } from '@/lib/system-admin-api';
import { notifyNotificationsChanged } from '@/lib/notification-nav';
import { roles, type RoleSlug } from '@/lib/demo-data';
import { RecordRichTextEditor, type RichTextEditorHandle } from './record-rich-text-editor';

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
  DRAFT: 'Needs scheduling',
  PENDING_DIRECTOR: 'Needs scheduling',
  DIRECTOR_RETURNED: 'Needs scheduling',
  PENDING_FINANCE: 'Needs scheduling',
  FINANCE_RETURNED: 'Needs scheduling',
  FINANCE_REVIEWED: 'Needs scheduling',
  SCHEDULED: 'Scheduled',
  PARTIALLY_PAID: 'Partially paid',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  REJECTED: 'Rejected',
};

const legacyEventsNeedingScheduling: EventStatus[] = [
  'DRAFT', 'PENDING_DIRECTOR', 'DIRECTOR_RETURNED', 'PENDING_FINANCE', 'FINANCE_RETURNED', 'FINANCE_REVIEWED',
];

function formatDate(value: string) {
  return new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function eventDay(value: string) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Blantyre', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function eventDateParts(value: string) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Blantyre', year: 'numeric', month: 'short', day: '2-digit' }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return { day: part('day'), month: part('month'), year: part('year') };
}

function eventTime(value: string) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Blantyre', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(value));
}

function eventLocalDateTime(value: string) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Blantyre', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`;
}

function eventInputToIso(value: string) {
  return new Date(`${value}+02:00`).toISOString();
}

function eventEditorHtml(description: string) {
  if (/<(?:p|h[1-6]|div|ul|ol|blockquote|span|strong|em|br)\b/i.test(description)) return description;
  return description.split(/\r?\n/).map((line) => `<p>${line.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;') || '<br>'}</p>`).join('');
}

function personName(person: { firstName: string; middleName?: string | null; surname: string }) {
  return [person.firstName, person.middleName, person.surname].filter(Boolean).join(' ');
}

function EventMessage({ text }: { text: string }) {
  if (/<(?:p|h[1-6]|div|ul|ol|blockquote|span|strong|em|br|b|i|u|s|a)\b/i.test(text)) {
    const cleanHtml = typeof window === 'undefined' ? '' : DOMPurify.sanitize(text, {
      ALLOWED_TAGS: ['p', 'br', 'h1', 'h2', 'h3', 'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'span', 'ul', 'ol', 'li', 'blockquote', 'a', 'div'],
      ALLOWED_ATTR: ['href', 'class', 'style', 'target', 'rel', 'data-list'],
    });
    return <div className="ql-editor communication-event-message communication-formatted-message" dangerouslySetInnerHTML={{ __html: cleanHtml }} />;
  }
  return <div className="communication-event-message">{text.split('\n').map((line, index) => <p key={index}>
    {line.split(/(@\[[^\]]+\]\(user:[^)]+\)|\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, position) => {
      const mention = part.match(/^@\[([^\]]+)\]\(user:[^)]+\)$/);
      if (mention) return <strong className="communication-mention" key={position}>@{mention[1]}</strong>;
      if (part.startsWith('**') && part.endsWith('**')) return <strong key={position}>{part.slice(2, -2)}</strong>;
      if (part.startsWith('*') && part.endsWith('*')) return <em key={position}>{part.slice(1, -1)}</em>;
      return part;
    })}
  </p>)}</div>;
}

function calendarDates(month: string) {
  const [year, number] = month.split('-').map(Number);
  const offset = (new Date(year, number - 1, 1).getDay() + 6) % 7;
  const count = new Date(year, number, 0).getDate();
  return Array.from({ length: Math.ceil((count + offset) / 7) * 7 }, (_, index) => {
    const day = index - offset + 1;
    return day > 0 && day <= count ? `${month}-${String(day).padStart(2, '0')}` : '';
  });
}

function adjacentCalendarMonth(month: string, offset: number) {
  const [year, number] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, number - 1 + offset, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function EntrySurface({ modal, onClose, children, label = 'Create operational event' }: { modal: boolean; onClose: () => void; children: ReactNode; label?: string }) {
  return modal ? <StudentModal label={label} onClose={onClose} className="communication-entry-dialog">{children}</StudentModal> : children;
}

function RecipientPicker({
  audience,
  onAudienceChange,
  selected,
  onSelectedChange,
  fixed = false,
}: {
  audience: CommunicationAudience;
  onAudienceChange: (audience: CommunicationAudience) => void;
  selected: RecipientRecord[];
  onSelectedChange: (recipients: RecipientRecord[]) => void;
  fixed?: boolean;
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
    <div className={`connected-field${fixed ? ' event-recipient-search' : ''}`}>
      {!fixed && <label>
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
      </label>}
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
          {fixed ? <div className="event-selected-recipients">
            <strong>Selected people <span>{selected.length}</span></strong>
            {selected.length ? <div>{selected.map((item) => <button key={item.id} type="button" onClick={() => toggle(item)} title={`Remove ${item.fullName || personName(item)}`}>
              {item.fullName || personName(item)} <X size={13} aria-hidden="true" />
            </button>)}</div> : <small>No people selected yet.</small>}
          </div> : <small>{selected.length} selected{selected.length ? `: ${selected.map((item) => `${item.fullName || personName(item)} (${item.email})`).join(', ')}` : ''}</small>}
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
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [viewingAnnouncement, setViewingAnnouncement] = useState<AnnouncementRecord | null>(null);
  const [editingAnnouncement, setEditingAnnouncement] = useState<AnnouncementRecord | null>(null);
  const [editingEvent, setEditingEvent] = useState<EventRecord | null>(null);
  const [linkedRequisitionId, setLinkedRequisitionId] = useState('');
  const [audience, setAudience] = useState<CommunicationAudience>('ALL_USERS');
  const [selectedRecipients, setSelectedRecipients] = useState<RecipientRecord[]>([]);
  const [announcementRecipientRoles, setAnnouncementRecipientRoles] = useState<BackendRole[]>([]);
  const [recipientsChanged, setRecipientsChanged] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [eventDescription, setEventDescription] = useState('');
  const [mentionQuery, setMentionQuery] = useState<string | undefined>();
  const [mentionPosition, setMentionPosition] = useState<{ top: number; left: number } | null>(null);
  const [mentionResultsQuery, setMentionResultsQuery] = useState<string | undefined>();
  const eventEditorRef = useRef<RichTextEditorHandle>(null);
  const [category, setCategory] = useState<AnnouncementCategory>('GENERAL');
  const [eventCategory, setEventCategory] = useState<EventCategory>('GENERAL');
  const [eventCategoryFilter, setEventCategoryFilter] = useState<EventCategory | ''>('');
  const [location, setLocation] = useState('');
  const [spocUser, setSpocUser] = useState<RecipientRecord | null>(null);
  const [spocSearch, setSpocSearch] = useState('');
  const [spocResults, setSpocResults] = useState<RecipientRecord[]>([]);
  const [recipientRoles, setRecipientRoles] = useState<BackendRole[]>([]);
  const [mentionResults, setMentionResults] = useState<RecipientRecord[]>([]);
  const [attachments, setAttachments] = useState<File[]>([]);
  const [calendarMonth, setCalendarMonth] = useState(() => eventDay(new Date().toISOString()).slice(0, 7));
  const [expandedCalendarDay, setExpandedCalendarDay] = useState<string | null>(null);
  const [selectedCalendarDay, setSelectedCalendarDay] = useState<string | null>(null);
  const [calendarJump, setCalendarJump] = useState<{ day: string } | null>(null);
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const eventEndBeforeStart = Boolean(startsAt && endsAt && new Date(endsAt) < new Date(startsAt));
  const [paymentEvent, setPaymentEvent] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('BANK_TRANSFER');
  const [paymentReference, setPaymentReference] = useState('');
  const [receipt, setReceipt] = useState<File | null>(null);
  const [busyReceipt, setBusyReceipt] = useState('');

  useEffect(() => {
    if (!calendarJump || calendarMonth !== calendarJump.day.slice(0, 7)) return;
    const dayButton = document.getElementById(`calendar-day-${calendarJump.day}`);
    dayButton?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    dayButton?.focus({ preventScroll: true });
  }, [calendarJump, calendarMonth]);

  function moveCalendarToDay(day: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    setCalendarMonth(day.slice(0, 7));
    setSelectedCalendarDay(day);
    setExpandedCalendarDay(day);
    setCalendarJump({ day });
  }

  function changeCalendarMonth(month: string) {
    if (!/^\d{4}-\d{2}$/.test(month)) return;
    setCalendarMonth(month);
    setSelectedCalendarDay(null);
    setExpandedCalendarDay(null);
    setCalendarJump(null);
  }

  const backendRole = (user?.role ?? '') as BackendRole;
  const announcementCategories =
    role === 'finance' ? financeAnnouncementCategories : categories;
  const canCreate = section === 'Announcements'
    ? ['secretariat', 'administration', 'system-admin', 'finance'].includes(role)
    : ['secretariat', 'administration', 'system-admin', 'head-of-hosom', 'director', 'finance', 'head-of-programs', 'lecturer'].includes(role);
  const isFinance = backendRole === 'FINANCE' || role === 'finance';
  useEffect(() => {
    if (section !== 'Events' || !showForm) return;
    let active = true;
    const timer = window.setTimeout(() => {
      searchCommunicationRecipients(spocSearch).then((items) => { if (active) setSpocResults(items); }).catch(() => { if (active) setSpocResults([]); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [section, showForm, spocSearch]);

  useEffect(() => {
    if (mentionQuery === undefined || !showForm) return;
    let active = true;
    const timer = window.setTimeout(() => {
      searchCommunicationRecipients(mentionQuery).then((items) => {
        if (active) { setMentionResults(items); setMentionResultsQuery(mentionQuery); }
      }).catch(() => {
        if (active) { setMentionResults([]); setMentionResultsQuery(mentionQuery); }
      });
    }, mentionQuery === '' ? 0 : 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [mentionQuery, showForm]);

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
    setError('');
    setTitle('');
    setBody('');
    setEventDescription('');
    setMentionQuery(undefined);
    setMentionPosition(null);
    setMentionResultsQuery(undefined);
    setCategory('GENERAL');
    setEventCategory('GENERAL');
    setAudience('ALL_USERS');
    setSelectedRecipients([]);
    setRecipientsChanged(false);
    setLocation('');
    setSpocUser(null);
    setSpocSearch('');
    setRecipientRoles([]);
    setAttachments([]);
    setStartsAt('');
    setEndsAt('');
    setLinkedRequisitionId('');
    setEditingAnnouncement(null);
    setEditingEvent(null);
    setShowForm(false);
    if (window.location.search) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }

  function startEditingEvent(item: EventRecord) {
    setError('');
    setNotice('');
    setEditingEvent(item);
    setTitle(item.title);
    setEventDescription(item.description);
    setEventCategory(item.category);
    setLocation(item.location);
    setSpocUser(item.spocUser ? { ...item.spocUser, fullName: personName(item.spocUser) } : null);
    setSpocSearch(item.spoc);
    setStartsAt(eventLocalDateTime(item.startsAt));
    setEndsAt(item.endsAt ? eventLocalDateTime(item.endsAt) : '');
    setAudience(item.audience);
    setSelectedRecipients(item.audience === 'SPECIFIC_USERS' ? item.recipients.map(({ user: recipient }) => ({ ...recipient, fullName: personName(recipient) })) : []);
    setRecipientRoles([]);
    setRecipientsChanged(false);
    setAttachments([]);
    setShowForm(true);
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
        audience: selectedRecipients.length || announcementRecipientRoles.length ? 'SPECIFIC_USERS' as const : audience,
        recipientIds: selectedRecipients.map((item) => item.id),
        recipientRoles: announcementRecipientRoles,
      };
      if (linkedRequisitionId) {
        await createRequisitionAnnouncement(linkedRequisitionId, input);
      } else if (editingAnnouncement) {
        throw new Error('Announcement editing is not connected yet.');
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
      if (eventEndBeforeStart) throw new Error('Event end must be after its start.');
      if (!spocUser) throw new Error('Select a user as the SPOC.');
      const descriptionText = new DOMParser().parseFromString(eventDescription, 'text/html').body.textContent?.trim() ?? '';
      if (descriptionText.length < 3) throw new Error('Write an event message of at least 3 characters.');
      if (eventDescription.length > 10000) throw new Error('The event message is too long.');
      if ((!editingEvent || editingEvent.audience === 'SPECIFIC_USERS') && !selectedRecipients.length && !recipientRoles.length) throw new Error('Select recipients or recipient roles.');
      const eventDetails = {
        title: title.trim(),
        description: eventDescription.trim(),
        location: location.trim(),
        spoc: spocUser.fullName || personName(spocUser),
        spocUserId: spocUser.id,
        startsAt: eventInputToIso(startsAt),
        category: eventCategory,
      };
      const saved = editingEvent
        ? await updateEvent(editingEvent.id, {
          ...eventDetails,
          endsAt: endsAt ? eventInputToIso(endsAt) : null,
          expectedUpdatedAt: editingEvent.updatedAt,
          ...(recipientsChanged ? { audience: 'SPECIFIC_USERS' as const, recipientIds: selectedRecipients.map((item) => item.id), recipientRoles } : {}),
        })
        : await createEvent({
          ...eventDetails,
          endsAt: endsAt ? eventInputToIso(endsAt) : undefined,
          audience: 'SPECIFIC_USERS',
          recipientIds: selectedRecipients.map((item) => item.id),
          recipientRoles,
        });
      const failedAttachments: string[] = [];
      for (const file of attachments) {
        try { await uploadEventAttachment(saved.id, file); }
        catch { failedAttachments.push(file.name); }
      }
      clearForm();
      await load();
      notifyNotificationsChanged();
      setNotice(editingEvent ? 'Event updated and recipients notified.' : 'Event created and recipients notified.');
      if (failedAttachments.length) setError(`Event saved, but these attachments did not upload: ${failedAttachments.join(', ')}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save event.');
    } finally {
      setSaving(false);
    }
  }

  async function performAction(
    id: string,
    action: 'schedule' | 'status',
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

  const calendarEventsByDay = new Map<string, EventRecord[]>();
  for (const item of loading ? [] : events) {
    const day = eventDay(item.startsAt);
    const onDay = calendarEventsByDay.get(day) ?? [];
    onDay.push(item);
    calendarEventsByDay.set(day, onDay);
  }
  const calendarEventCount = [...calendarEventsByDay.entries()].reduce((count, [day, onDay]) => count + (day.startsWith(calendarMonth) ? onDay.length : 0), 0);
  const today = eventDay(new Date().toISOString());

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
              : 'Plan operational events and notify the people involved.'}
          </p>
        </div>
        {canCreate && (
          <button className="connected-primary" type="button" onClick={() => { setError(''); setNotice(''); setShowForm(true); }}>
            {section === 'Announcements' ? 'New announcement' : 'New event'}
          </button>
        )}
      </header>

      {error && (!showForm || section === 'Announcements') && <div className="connected-error" role="alert">{error}</div>}
      {notice && !showForm && <div className="connected-notice" role="status">{notice}</div>}

      {showForm && (
        <EntrySurface modal label={section === 'Announcements' ? 'Publish announcement' : editingEvent ? 'Edit operational event' : 'Create operational event'} onClose={() => { if (!saving) clearForm(); }}>
        <form
          className="communication-modal-form communication-form"
          onSubmit={section === 'Announcements' ? saveAnnouncement : saveEvent}
        >
          <button type="button" className="communication-modal-close" onClick={clearForm} disabled={saving} aria-label="Close form"><X size={19} /></button>
          <div className={`connected-panel-heading${section === 'Events' ? ' event-modal-heading' : ' event-modal-heading announcement-modal-heading'}`}>
            <div>
              <p className="eyebrow">{section === 'Announcements' ? 'OPERATIONS / ANNOUNCEMENTS' : 'OPERATIONS / EVENTS'}</p>
              <h2>{section === 'Announcements' ? 'Publish announcement' : editingEvent ? 'Edit event' : 'Create an event'}</h2>
              <span>{section === 'Events' ? editingEvent ? 'Update the details and message for this event.' : 'Plan the details, write your message, and choose who should receive it.' : 'Write your announcement and choose people or roles to receive it.'}</span>
              {linkedRequisitionId && <span>Linked to approved requisition {linkedRequisitionId}.</span>}
            </div>
          </div>
          {error && <div className="connected-error" role="alert">{error}</div>}
          {section === 'Announcements' ? <div className="event-form-sections announcement-form-sections">
            <section className="event-form-section announcement-details-section" aria-labelledby="announcement-details-heading">
              <div className="event-section-heading"><span className="event-section-number">01</span><div><h3 id="announcement-details-heading">Announcement details</h3><p>Give the update a clear subject and category.</p></div><FileText size={19} aria-hidden="true" /></div>
              <div className="announcement-details-grid">
                <label className="event-field-wide">Subject<input required minLength={3} maxLength={180} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="What should people know?" autoFocus /></label>
                <label>Category<select value={category} onChange={(event) => setCategory(event.target.value as AnnouncementCategory)}>{announcementCategories.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select></label>
                <div className="announcement-body-field communication-event-editor">
                  <span className="communication-event-editor-label">Message</span>
                  <RecordRichTextEditor key={editingAnnouncement?.id ?? 'announcement-editor'} ref={eventEditorRef} initialHtml={editingAnnouncement ? eventEditorHtml(editingAnnouncement.body) : ''} onChange={setBody} onMentionQueryChange={setMentionQuery} onMentionPositionChange={setMentionPosition} label="Announcement message" placeholder="Write your announcement… Type @ to tag a person." showCopyHtml={false} />
                  <small>Type @ to find a person. Selecting them also adds them as a recipient.</small>
                  <small>{(typeof DOMParser === 'undefined' ? body : new DOMParser().parseFromString(body, 'text/html').body.textContent ?? '').length.toLocaleString()} / 10,000 characters</small>
                </div>
              </div>
            </section>
            <section className="event-form-section announcement-recipients-section" aria-labelledby="announcement-recipients-heading">
              <div className="event-section-heading"><span className="event-section-number">02</span><div><h3 id="announcement-recipients-heading">Recipients</h3><p>Choose individual people, whole roles, or both.</p></div><UsersRound size={19} aria-hidden="true" /></div>
              <div className="event-recipient-grid">
                <div className="event-recipient-pane"><div className="event-pane-heading"><strong>Individual people</strong><small>Search by name or email</small></div><RecipientPicker audience="SPECIFIC_USERS" onAudienceChange={setAudience} selected={selectedRecipients} onSelectedChange={(recipients) => { setSelectedRecipients(recipients); setAudience(recipients.length ? 'SPECIFIC_USERS' : 'ALL_USERS'); }} fixed /></div>
                <div className="event-role-picker"><div className="event-pane-heading"><strong>Recipient roles</strong><small>Everyone with a selected role</small></div><div className="event-role-options">{ALL_BACKEND_ROLES.map((recipientRole) => <label key={recipientRole} className={`event-role-option${announcementRecipientRoles.includes(recipientRole) ? ' is-selected' : ''}`}><input type="checkbox" checked={announcementRecipientRoles.includes(recipientRole)} onChange={(event) => setAnnouncementRecipientRoles((current) => event.target.checked ? [...current, recipientRole] : current.filter((value) => value !== recipientRole))} />{ROLE_LABELS[recipientRole]}</label>)}</div></div>
              </div>
            </section>
            {mentionQuery !== undefined && mentionPosition && typeof document !== 'undefined' && createPortal(
              <div className="communication-recipient-results event-mention-results" style={mentionPosition} aria-label="User suggestions">
                {mentionResultsQuery !== mentionQuery ? <div className="event-mention-status">Finding users…</div> : mentionResults.length === 0 ? <div className="event-mention-status">No users found</div> : mentionResults.map((person) => <button key={person.id} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => {
                  eventEditorRef.current?.insertMention(person.fullName || personName(person));
                  setSelectedRecipients((current) => current.some((item) => item.id === person.id) ? current : [...current, person]);
                  setMentionQuery(undefined);
                  setMentionPosition(null);
                }}>{person.fullName || personName(person)} <small>{person.email}</small></button>)}
              </div>, document.body,
            )}
          </div> : <div className="event-form-sections">
            <section className="event-form-section" aria-labelledby="event-details-heading">
              <div className="event-section-heading">
                <span className="event-section-number">01</span>
                <div><h3 id="event-details-heading">Event details</h3><p>Give people the essential details at a glance.</p></div>
                <CalendarDays size={19} aria-hidden="true" />
              </div>
              <div className="event-details-grid">
                <label className="event-field-wide">
                  Event title
                  <input required minLength={3} maxLength={180} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="What is happening?" autoFocus />
                </label>
                <label>
                  Category
                  <select value={eventCategory} onChange={(event) => setEventCategory(event.target.value as EventCategory)}>
                    {eventCategories.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}
                  </select>
                </label>
                <div className="event-spoc-field">
                  <label htmlFor="event-spoc">Person in charge</label>
                  <input id="event-spoc" required value={spocUser ? `${spocUser.fullName || personName(spocUser)} (${spocUser.email})` : spocSearch} onChange={(event) => { setSpocUser(null); setSpocSearch(event.target.value); }} placeholder="Search by name or email" autoComplete="off" />
                  {!spocUser && spocSearch.trim() && spocResults.length > 0 && <div className="communication-recipient-results event-spoc-results" aria-label="Person in charge suggestions">{spocResults.map((person) => <button key={person.id} type="button" onClick={() => setSpocUser(person)}>{person.fullName || personName(person)} <small>{person.email}</small></button>)}</div>}
                </div>
                <label>
                  Due date and time
                  <input required type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
                </label>
                <label>
                  <span>Ends <small className="event-optional">Optional</small></span>
                  <input type="datetime-local" min={startsAt || undefined} value={endsAt} onChange={(event) => setEndsAt(event.target.value)} aria-invalid={eventEndBeforeStart} aria-describedby={eventEndBeforeStart ? 'event-end-error' : undefined} />
                  {eventEndBeforeStart && <small id="event-end-error" className="event-date-error" role="alert">Choose an end date and time after the start.</small>}
                </label>
                <label className="event-field-wide">
                  Location
                  <input required value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Venue or meeting link" />
                </label>
              </div>
            </section>

            <section className="event-form-section" aria-labelledby="event-message-heading">
              <div className="event-section-heading">
                <span className="event-section-number">02</span>
                <div><h3 id="event-message-heading">Message and files</h3><p>Write the message recipients will see and add supporting documents.</p></div>
                <FileText size={19} aria-hidden="true" />
              </div>
              <div className="communication-event-editor">
                <span className="communication-event-editor-label">Event message</span>
                <RecordRichTextEditor
                  key={editingEvent?.id ?? 'new-event'}
                  ref={eventEditorRef}
                  initialHtml={editingEvent ? eventEditorHtml(editingEvent.description) : ''}
                  onChange={setEventDescription}
                  onMentionQueryChange={!editingEvent || editingEvent.audience === 'SPECIFIC_USERS' ? setMentionQuery : undefined}
                  onMentionPositionChange={!editingEvent || editingEvent.audience === 'SPECIFIC_USERS' ? setMentionPosition : undefined}
                  label="Event message"
                  placeholder="Write event details. Type @ to find a person."
                />
                {(!editingEvent || editingEvent.audience === 'SPECIFIC_USERS') && <small>Type @ to find a person. Selecting them also adds them as a recipient.</small>}
              </div>
              {section === 'Events' && mentionQuery !== undefined && mentionPosition && typeof document !== 'undefined' && createPortal(
                <div className="communication-recipient-results event-mention-results" style={mentionPosition} aria-label="User suggestions">
                  {mentionResultsQuery !== mentionQuery ? <div className="event-mention-status">Finding users…</div> : mentionResults.length === 0 ? <div className="event-mention-status">No users found</div> : mentionResults.map((person) => <button key={person.id} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => {
                    eventEditorRef.current?.insertMention(person.fullName || personName(person));
                    setSelectedRecipients((current) => current.some((item) => item.id === person.id) ? current : [...current, person]);
                    setRecipientsChanged(true);
                    setMentionQuery(undefined);
                    setMentionPosition(null);
                  }}>{person.fullName || personName(person)} <small>{person.email}</small></button>)}
                </div>, document.body,
              )}
              <label className="event-file-drop">
                <input className="event-file-input" type="file" multiple accept=".pdf,.doc,.docx,.txt,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.webp" onChange={(event) => { setAttachments(Array.from(event.target.files ?? []).slice(0, 10)); event.target.value = ''; }} />
                <Paperclip size={18} aria-hidden="true" />
                <span><strong>Attach documents</strong><small>PDF, Office files, or images · up to 10 files</small></span>
                <span className="event-file-browse">Browse files</span>
              </label>
              {!!editingEvent?.attachments?.length && <div className="event-existing-files"><strong>Current documents</strong><div className="communication-attachments">{editingEvent.attachments.map((attachment) => <button key={attachment.id} type="button" onClick={() => void downloadEventAttachment(editingEvent.id, attachment.id, attachment.originalName).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Unable to download document.'))}>{attachment.originalName}</button>)}</div></div>}
              {!!attachments.length && <div className="event-file-list" aria-label="Attached documents">{attachments.map((file, index) => <span key={`${file.name}-${index}`}>{file.name}<button type="button" aria-label={`Remove ${file.name}`} onClick={() => setAttachments((current) => current.filter((_, itemIndex) => itemIndex !== index))}><X size={14} /></button></span>)}</div>}
            </section>

            <section className="event-form-section" aria-labelledby="event-recipients-heading">
              <div className="event-section-heading">
                <span className="event-section-number">03</span>
                <div><h3 id="event-recipients-heading">Recipients</h3><p>Choose individual people, whole roles, or both.</p></div>
                <UsersRound size={19} aria-hidden="true" />
              </div>
              {editingEvent && editingEvent.audience !== 'SPECIFIC_USERS' ? <p className="event-existing-audience">Audience: {audienceLabel[editingEvent.audience]}. This audience will stay the same.</p> : <div className="event-recipient-grid">
                <div className="event-recipient-pane">
                  <div className="event-pane-heading"><strong>Individual people</strong><small>Search by name or email</small></div>
                  <RecipientPicker audience="SPECIFIC_USERS" onAudienceChange={setAudience} selected={selectedRecipients} onSelectedChange={(recipients) => { setSelectedRecipients(recipients); setRecipientsChanged(true); }} fixed />
                </div>
                <div className="event-role-picker">
                  <div className="event-pane-heading"><strong>Recipient roles</strong><small>Everyone with a selected role</small></div>
                  <div className="event-role-options">{ALL_BACKEND_ROLES.map((recipientRole) => <label key={recipientRole} className={`event-role-option${recipientRoles.includes(recipientRole) ? ' is-selected' : ''}`}><input type="checkbox" checked={recipientRoles.includes(recipientRole)} onChange={(event) => { setRecipientsChanged(true); setRecipientRoles((current) => event.target.checked ? [...current, recipientRole] : current.filter((value) => value !== recipientRole)); }} />{ROLE_LABELS[recipientRole]}</label>)}</div>
                </div>
              </div>}
            </section>

          </div>}
          <div className="communication-form-actions">
            <div className="event-action-summary">
              <strong>{section === 'Announcements' ? 'Ready to publish' : editingEvent ? 'Ready to update' : 'Ready to schedule'}</strong>
              <span>Recipients will be notified when you {section === 'Announcements' ? 'publish' : editingEvent ? 'save changes' : 'create it'}.</span>
            </div>
            <button type="button" className="connected-secondary" onClick={clearForm} disabled={saving}>Cancel</button>
            <button type="submit" className="connected-primary" disabled={saving}>
              {saving ? 'Saving…' : section === 'Announcements' ? 'Publish now' : editingEvent ? 'Save changes' : 'Create event'}
            </button>
          </div>
        </form>
        </EntrySurface>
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
          announcements.length ? (
            <div className="communication-list">
              {announcements.map((announcement) => (
                <article className="communication-card" key={announcement.id}>
                  <div className="communication-card-heading">
                    <div>
                      <span className="communication-badge">{categories.find((item) => item.value === announcement.category)?.label}</span>
                      <h3>{announcement.title}</h3>
                    </div>
                    <time>{formatDate(announcement.publishedAt)}</time>
                  </div>
                  <div className="announcement-card-message"><EventMessage text={announcement.body} /></div>
                  <small>
                    To {audienceLabel[announcement.audience]} · {announcement._count.recipients} recipients
                    {announcement.requisition ? ` · ${announcement.requisition.requestNumber}` : ''}
                  </small>
                  <div className="announcement-card-actions"><button type="button" className="connected-secondary" onClick={() => setViewingAnnouncement(announcement)}>View announcement</button>{canCreate && !announcement.requisition && <button type="button" className="connected-secondary" onClick={() => { setEditingAnnouncement(announcement); setTitle(announcement.title); setBody(announcement.body); setCategory(announcement.category); setAudience(announcement.audience); setSelectedRecipients([]); setShowForm(true); }}>Edit</button>}</div>
                </article>
              ))}
            </div>
          ) : <p className="connected-empty">No announcements have been published yet.</p>
        ) : (
          events.length ? (
            <div className="communication-list">
              {events.map((item) => (
                <article className="communication-card event-list-card" key={item.id} id={`event-${item.id}`}>
                  <div className="event-list-header">
                    <time className="event-list-date" dateTime={item.startsAt}>
                      <span>{eventDateParts(item.startsAt).month}</span>
                      <strong>{eventDateParts(item.startsAt).day}</strong>
                      <small>{eventDateParts(item.startsAt).year}</small>
                    </time>
                    <div className="event-list-heading">
                      <div className="event-list-badges">
                        <span className="communication-badge">{eventCategories.find((category) => category.value === item.category)?.label ?? item.category}</span>
                        <span className={`communication-badge status-${item.status.toLowerCase()}`}>{statusLabel[item.status]}</span>
                        {item.editedAt && <span className="communication-badge event-edited-badge" title={`Last edited ${formatDate(item.editedAt)}`}>Edited</span>}
                      </div>
                      <h3>{item.title}</h3>
                      <div className="event-list-time"><Clock3 size={15} aria-hidden="true" /><time dateTime={item.startsAt}>{eventTime(item.startsAt)}</time>{item.endsAt && <><span aria-hidden="true">–</span><time dateTime={item.endsAt}>{eventDay(item.endsAt) === eventDay(item.startsAt) ? eventTime(item.endsAt) : `${eventDateParts(item.endsAt).day} ${eventDateParts(item.endsAt).month}, ${eventTime(item.endsAt)}`}</time></>}</div>
                    </div>
                  </div>
                  <div className="event-list-message"><EventMessage text={item.description} /></div>
                  <div className="event-list-meta">
                    <span><MapPin size={15} aria-hidden="true" />{item.location}</span>
                    <span><UsersRound size={15} aria-hidden="true" />{item.recipients.length} {item.recipients.length === 1 ? 'recipient' : 'recipients'}</span>
                    <span>Person in charge: <strong>{item.spoc}</strong></span>
                    {item.requiresPayment && <span>MWK {Number(item.amountPaid).toLocaleString()} / {Number(item.amount).toLocaleString()} paid</span>}
                    <button className="event-list-calendar-link" type="button" onClick={() => moveCalendarToDay(eventDay(item.startsAt))}><CalendarDays size={15} aria-hidden="true" />View on calendar</button>
                    {canCreate && (item.createdById === user?.id || ['secretariat', 'administration', 'system-admin'].includes(role)) && <button className="event-list-edit-link" type="button" onClick={() => startEditingEvent(item)}><Pencil size={14} aria-hidden="true" />Edit event</button>}
                  </div>
                  {!!item.attachments?.length && <div className="communication-attachments">{item.attachments.map((attachment) => <button type="button" key={attachment.id} onClick={() => void downloadEventAttachment(item.id, attachment.id, attachment.originalName).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Unable to download document.'))}>📎 {attachment.originalName}</button>)}</div>}
                  {item.approvalLogs.length > 0 && (
                    <details className="communication-history">
                      <summary>Event history ({item.approvalLogs.length})</summary>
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
                  {canCreate && (item.createdById === user?.id || ['secretariat', 'administration', 'system-admin'].includes(role)) && legacyEventsNeedingScheduling.includes(item.status) && (
                    <div className="communication-actions">
                      <button className="connected-primary" disabled={saving} onClick={() => void performAction(item.id, 'schedule')}>Schedule event</button>
                    </div>
                  )}
                  {isFinance && item.requiresPayment && ['SCHEDULED', 'PARTIALLY_PAID'].includes(item.status) && Number(item.amountPaid) < Number(item.amount) && (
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
                  {canCreate && (item.createdById === user?.id || ['secretariat', 'administration', 'system-admin'].includes(role)) && item.status === 'SCHEDULED' && (
                    <div className="communication-actions">
                      <button className="connected-secondary" disabled={saving} onClick={() => void performAction(item.id, 'status', { status: 'COMPLETED' })}>Mark completed</button>
                      <button className="connected-danger" disabled={saving} onClick={() => void performAction(item.id, 'status', { status: 'CANCELLED' })}>Cancel event</button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          ) : <p className="connected-empty">{eventCategoryFilter ? 'No events match this category.' : 'No events are available for this workspace.'}</p>
        )}
      </div>
      {section === 'Events' && <section className="connected-panel communication-calendar" aria-label="Operational events calendar">
        <div className="connected-panel-heading event-calendar-heading">
          <div><h2>Operational events calendar</h2><span>Browse events by date. Times are in Malawi time (CAT).</span></div>
          <span className="event-calendar-count">{loading ? 'Loading events…' : `${calendarEventCount} ${calendarEventCount === 1 ? 'event' : 'events'} this month`}</span>
        </div>
        <div className="event-calendar-controls" aria-label="Calendar navigation">
          <div className="event-calendar-month-controls">
            <button type="button" aria-label="Previous month" onClick={() => changeCalendarMonth(adjacentCalendarMonth(calendarMonth, -1))}><ChevronLeft size={17} aria-hidden="true" /></button>
            <input type="month" aria-label="Calendar month" value={calendarMonth} onChange={(event) => changeCalendarMonth(event.target.value)} />
            <button type="button" aria-label="Next month" onClick={() => changeCalendarMonth(adjacentCalendarMonth(calendarMonth, 1))}><ChevronRight size={17} aria-hidden="true" /></button>
          </div>
          <button className="event-calendar-today" type="button" onClick={() => moveCalendarToDay(today)}>Today</button>
          <label className="event-calendar-date-jump">Jump to date<input type="date" aria-label="Jump to calendar date" value={selectedCalendarDay ?? ''} onChange={(event) => moveCalendarToDay(event.target.value)} /></label>
        </div>
        <div className="event-calendar-scroll">
          <div className="communication-calendar-grid">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => <strong className="event-calendar-weekday" key={day}>{day}</strong>)}
            {calendarDates(calendarMonth).map((day, index) => {
              const onDay = day ? calendarEventsByDay.get(day) ?? [] : [];
              const expanded = expandedCalendarDay === day;
              return <div key={day || `blank-${index}`} className={`communication-calendar-day${day === today ? ' is-today' : ''}${day === selectedCalendarDay ? ' is-selected' : ''}${!day ? ' is-outside' : ''}`}>
                {day && <>
                  <div className="event-calendar-day-heading"><button id={`calendar-day-${day}`} type="button" aria-label={`Select ${new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', dateStyle: 'long' }).format(new Date(`${day}T00:00:00Z`))}`} aria-pressed={day === selectedCalendarDay} onClick={() => { setSelectedCalendarDay(day); setCalendarJump(null); }}>{Number(day.slice(-2))}</button>{onDay.length > 0 && <small>{onDay.length}</small>}</div>
                  <div className="event-calendar-day-events">
                    {(expanded ? onDay : onDay.slice(0, 2)).map((item) => <a className={`event-calendar-entry status-${item.status.toLowerCase()}`} key={item.id} href={`#event-${item.id}`} title={`${item.title} · ${eventTime(item.startsAt)} · ${statusLabel[item.status]}${item.editedAt ? ' · Edited' : ''}`} aria-label={`${item.title}, ${eventTime(item.startsAt)}, ${statusLabel[item.status]}${item.editedAt ? ', edited' : ''}`}><span>{eventTime(item.startsAt)}</span><strong>{item.title}</strong>{item.editedAt && <em className="event-calendar-edited">Edited</em>}</a>)}
                    {onDay.length > 2 && <button className="event-calendar-more" type="button" aria-expanded={expanded} onClick={() => setExpandedCalendarDay(expanded ? null : day)}>{expanded ? 'Show less' : `+${onDay.length - 2} more`}</button>}
                  </div>
                </>}
              </div>;
            })}
          </div>
        </div>
        {!calendarEventCount && !loading && <p className="event-calendar-empty">No events in this month. Choose another month to browse the register.</p>}
      </section>}
      {viewingAnnouncement && <StudentModal label="View announcement" onClose={() => setViewingAnnouncement(null)} className="communication-entry-dialog">
        <section className="communication-modal-form announcement-view-modal">
          <button type="button" className="communication-modal-close" onClick={() => setViewingAnnouncement(null)} aria-label="Close announcement"><X size={19} /></button>
          <header className="connected-panel-heading event-modal-heading announcement-modal-heading"><div><p className="eyebrow">{categories.find((item) => item.value === viewingAnnouncement.category)?.label ?? 'ANNOUNCEMENT'}</p><h2>{viewingAnnouncement.title}</h2><span>Published {formatDate(viewingAnnouncement.publishedAt)}</span></div></header>
          <div className="announcement-view-body"><EventMessage text={viewingAnnouncement.body} /></div>
          <footer className="announcement-view-footer">To {audienceLabel[viewingAnnouncement.audience]} · {viewingAnnouncement._count.recipients} recipients{viewingAnnouncement.requisition ? ` · ${viewingAnnouncement.requisition.requestNumber}` : ''}</footer>
        </section>
      </StudentModal>}
    </section>
  );
}
