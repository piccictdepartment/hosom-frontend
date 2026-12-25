'use client';

import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FolderOpen,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Send,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { type BackendRole } from '@/lib/api';
import {
  createRecord,
  deleteRecord,
  listRecords,
  keepRecordDocuments,
  sendRecord,
  updateRecord,
  type RecordCategory,
  type RecordItem,
  type RecordStatus,
} from '@/lib/records-api';
import { RecordDocumentAction } from './record-document-action';

const CATEGORY_OPTIONS: { value: RecordCategory; label: string }[] = [
  { value: 'BOARD_DECISIONS', label: 'Board-Decisions' },
  { value: 'POLICY', label: 'Policy' },
  { value: 'SYLLABUS', label: 'Syllabus' },
  { value: 'MINUTES', label: 'Minutes' },
  { value: 'OTHER', label: 'Other' },
];

const DEPARTMENT_OPTIONS: { value: BackendRole; label: string }[] = [
  { value: 'ADMINISTRATION', label: 'Administration' },
  { value: 'HEAD_OF_HOSOM', label: 'Head of HOSOM' },
  { value: 'DIRECTOR', label: 'Director' },
  { value: 'HEAD_OF_PROGRAMS', label: 'Head of Programs' },
  { value: 'SECRETARIAT', label: 'Secretariat' },
  { value: 'FINANCE', label: 'Finance' },
  { value: 'LECTURER', label: 'Lecturer' },
  { value: 'MEDIA', label: 'Media' },
  { value: 'STUDENT', label: 'Student' },
  { value: 'SYSTEM_ADMIN', label: 'System Admin' },
];

function formatCategoryLabel(category: RecordCategory, otherCategory?: string | null): string {
  if (category === 'OTHER' && otherCategory) return otherCategory;
  return CATEGORY_OPTIONS.find((c) => c.value === category)?.label ?? category;
}

function formatRoleLabel(role: BackendRole): string {
  return DEPARTMENT_OPTIONS.find((d) => d.value === role)?.label ?? role;
}

const STATUS_LABELS: Record<RecordStatus, string> = {
  DRAFT: 'Draft',
  PENDING_HEAD_OF_HOSOM: 'Pending Head of HOSOM',
  REVERTED_TO_ADMIN: 'Reverted to Admin',
  PENDING_DIRECTOR: 'Pending Director',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
};

export function AdministrationRecordsView() {
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<RecordCategory | ''>('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<RecordItem | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [keepingId, setKeepingId] = useState<string | null>(null);
  const [sendTarget, setSendTarget] = useState<RecordItem | null>(null);
  const [sendNote, setSendNote] = useState('');
  const [sending, setSending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<RecordCategory>('BOARD_DECISIONS');
  const [otherCategory, setOtherCategory] = useState('');
  const [departments, setDepartments] = useState<BackendRole[]>([]);
  const [descriptionHtml, setDescriptionHtml] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [documents, setDocuments] = useState<File[]>([]);

  const editorRef = useRef<HTMLDivElement>(null);

  const loadRecords = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await listRecords({
        category: categoryFilter || undefined,
        search: search.trim() || undefined,
      });
      setRecords(data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load records');
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, search]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  function resetForm() {
    setEditingRecord(null);
    setTitle('');
    setCategory('BOARD_DECISIONS');
    setOtherCategory('');
    setDepartments([]);
    setDescriptionHtml('');
    setTagInput('');
    setTags([]);
    setDocuments([]);
    setFormError(null);
    if (editorRef.current) {
      editorRef.current.innerHTML = '';
    }
  }

  function openEditModal(record: RecordItem) {
    setEditingRecord(record);
    setTitle(record.title);
    setCategory(record.category);
    setOtherCategory(record.otherCategory ?? '');
    setDepartments(record.departments);
    setDescriptionHtml(record.description);
    setTagInput('');
    setTags(record.tags);
    setDocuments([]);
    setFormError(null);
    setIsModalOpen(true);
    setTimeout(() => {
      if (editorRef.current) {
        editorRef.current.innerHTML = record.description;
      }
    }, 0);
  }

  async function handleDelete(record: RecordItem) {
    if (!window.confirm(`Delete record "${record.title}"? Kept documents will remain in Documents. Other attachments will be deleted. This cannot be undone.`)) {
      return;
    }
    try {
      setDeletingId(record.id);
      await deleteRecord(record.id);
      if (expandedId === record.id) {
        setExpandedId(null);
      }
      await loadRecords();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete record');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleKeep(record: RecordItem) {
    try {
      setKeepingId(record.id);
      setError(null);
      await keepRecordDocuments(record.id);
      await loadRecords();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to keep documents');
    } finally {
      setKeepingId(null);
    }
  }

  async function handleConfirmSend(e: React.FormEvent) {
    e.preventDefault();
    if (!sendTarget) return;
    try {
      setSending(true);
      await sendRecord(sendTarget.id, sendNote);
      setSendTarget(null);
      setSendNote('');
      await loadRecords();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send record');
    } finally {
      setSending(false);
    }
  }

  function toggleDepartment(role: BackendRole) {
    setDepartments((prev) =>
      prev.includes(role) ? prev.filter((item) => item !== role) : [...prev, role],
    );
  }

  function addTag() {
    const trimmed = tagInput.trim();
    if (!trimmed) return;
    if (!tags.includes(trimmed)) {
      setTags((prev) => [...prev, trimmed]);
    }
    setTagInput('');
  }

  function removeTag(tagToRemove: string) {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  }

  function applyFormat(command: string) {
    document.execCommand(command, false);
    if (editorRef.current) {
      setDescriptionHtml(editorRef.current.innerHTML);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(e.target.files ?? []);
    if (selected.length > 0) {
      setDocuments((prev) => [...prev, ...selected]);
    }
    e.target.value = '';
  }

  function removeDocument(index: number) {
    setDocuments((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const html = editorRef.current?.innerHTML ?? descriptionHtml;
    const plainText = editorRef.current?.innerText?.trim() ?? '';

    if (!title.trim()) {
      setFormError('Title is required.');
      return;
    }
    if (category === 'OTHER' && !otherCategory.trim()) {
      setFormError('Please specify the category name.');
      return;
    }
    if (departments.length === 0) {
      setFormError('Please select at least one department.');
      return;
    }
    if (!plainText) {
      setFormError('Description is required.');
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        title: title.trim(),
        category,
        otherCategory: category === 'OTHER' ? otherCategory.trim() : undefined,
        departments,
        description: html,
        tags,
        documents,
      };
      if (editingRecord) {
        await updateRecord(editingRecord.id, payload);
      } else {
        await createRecord(payload);
      }
      setIsModalOpen(false);
      resetForm();
      await loadRecords();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save record');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Records</h1>
          <p className="text-sm text-muted-foreground">
            Create and manage institutional records, policies, board decisions, and minutes.
          </p>
        </div>
        <Button
          onClick={() => {
            resetForm();
            setIsModalOpen(true);
          }}
        >
          <Plus className="mr-2 h-4 w-4" />
          Add Record
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="text-base font-semibold">Saved Records</CardTitle>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search records..."
                  className="pl-8 sm:w-64"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as RecordCategory | '')}
                className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">All Categories</option>
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {error && (
            <div className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              Loading records...
            </div>
          ) : records.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <FolderOpen className="mb-2 h-10 w-10 text-muted-foreground/60" />
              <p className="text-sm font-medium">No records found</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Click &ldquo;Add Record&rdquo; to create your first record.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8" />
                  <TableHead>Title</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Departments</TableHead>
                  <TableHead>Documents</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.map((record) => {
                  const isExpanded = expandedId === record.id;
                  return (
                    <Fragment key={record.id}>
                      <TableRow
                        key={record.id}
                        className="cursor-pointer hover:bg-muted/40"
                        onClick={() => setExpandedId(isExpanded ? null : record.id)}
                      >
                        <TableCell className="w-8 pr-0">
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 text-muted-foreground" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                          )}
                        </TableCell>
                        <TableCell className="font-medium">
                          <div>{record.title}</div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">
                            {formatCategoryLabel(record.category, record.otherCategory)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              record.status === 'APPROVED'
                                ? 'default'
                                : record.status === 'REJECTED' ||
                                    record.status === 'REVERTED_TO_ADMIN'
                                  ? 'destructive'
                                  : 'outline'
                            }
                            className="text-xs"
                          >
                            {STATUS_LABELS[record.status]}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {record.departments.map((dept) => (
                              <Badge key={dept} variant="outline" className="text-xs">
                                {formatRoleLabel(dept)}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell>
                          {record.documents.length === 0 ? (
                            <span className="text-xs text-muted-foreground">None</span>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              {record.documents.length} file{record.documents.length > 1 ? 's' : ''}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {new Date(record.createdAt).toLocaleDateString()}
                        </TableCell>
                        <TableCell
                          className="text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              title="Edit record"
                              disabled={
                                record.status !== 'DRAFT' &&
                                record.status !== 'REVERTED_TO_ADMIN'
                              }
                              onClick={() => openEditModal(record)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              title="Delete record"
                              disabled={
                                deletingId === record.id ||
                                (record.status !== 'DRAFT' &&
                                  record.status !== 'REVERTED_TO_ADMIN')
                              }
                              onClick={() => handleDelete(record)}
                              className="text-destructive hover:text-destructive"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={keepingId === record.id || !record.documents.some((doc) => !doc.kept)}
                              onClick={() => void handleKeep(record)}
                              title="Keep attached documents in Administration Documents"
                            >
                              {keepingId === record.id ? 'Keeping…' : record.documents.length > 0 && record.documents.every((doc) => doc.kept) ? 'Kept' : 'Keep doc(s)'}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={
                                record.status !== 'DRAFT' &&
                                record.status !== 'REVERTED_TO_ADMIN'
                              }
                              onClick={() => {
                                setSendNote('');
                                setSendTarget(record);
                              }}
                              title="Send to Head of HOSOM for review"
                            >
                              <Send className="mr-1.5 h-3.5 w-3.5" />
                              Send
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                      {isExpanded && (
                        <TableRow key={`${record.id}-expanded`} className="bg-muted/20">
                          <TableCell colSpan={8} className="p-4">
                            <div className="space-y-4">
                              <div>
                                <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                  Description
                                </div>
                                <div
                                  className="prose prose-sm max-w-none rounded-md border bg-background p-3 text-sm"
                                  dangerouslySetInnerHTML={{ __html: record.description }}
                                />
                              </div>

                              <div className="grid gap-4 sm:grid-cols-2">
                                <div>
                                  <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                    Tags
                                  </div>
                                  {record.tags.length === 0 ? (
                                    <span className="text-xs text-muted-foreground">No tags</span>
                                  ) : (
                                    <div className="flex flex-wrap gap-1">
                                      {record.tags.map((tag) => (
                                        <Badge key={tag} variant="secondary" className="text-xs">
                                          {tag}
                                        </Badge>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                <div>
                                  <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                    Attached Documents
                                  </div>
                                  {record.documents.length === 0 ? (
                                    <span className="text-xs text-muted-foreground">
                                      No documents attached
                                    </span>
                                  ) : (
                                    <div className="flex flex-col gap-1">
                                      {record.documents.map((doc) => (
                                        <RecordDocumentAction key={doc.id} document={doc} onError={setError} />
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className="text-xs text-muted-foreground">
                                Created by {record.createdBy.firstName} {record.createdBy.surname} (
                                {record.createdBy.email}) on{' '}
                                {new Date(record.createdAt).toLocaleString()}
                              </div>

                              {record.approvalLogs && record.approvalLogs.length > 0 && (
                                <div>
                                  <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                    Approval &amp; Notes History
                                  </div>
                                  <div className="space-y-2">
                                    {record.approvalLogs.map((log) => (
                                      <div
                                        key={log.id}
                                        className="rounded-md border bg-background p-2.5 text-xs"
                                      >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <span className="font-medium">
                                            {log.actor.firstName} {log.actor.surname} (
                                            {formatRoleLabel(log.actorRole)}) &mdash;{' '}
                                            {log.action.replace(/_/g, ' ')}
                                          </span>
                                          <span className="text-muted-foreground">
                                            {new Date(log.createdAt).toLocaleString()}
                                          </span>
                                        </div>
                                        {log.note && (
                                          <p className="mt-1 text-muted-foreground">
                                            Note: {log.note}
                                          </p>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border bg-background p-6 shadow-lg">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">
                  {editingRecord ? 'Edit Record' : 'Add Record'}
                </h2>
                <p className="text-xs text-muted-foreground">
                  Fill in the record details and optionally attach documents.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setIsModalOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {formError && (
              <div className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="record-title">Title</Label>
                <Input
                  id="record-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter record title"
                  required
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="record-category">Category</Label>
                  <select
                    id="record-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as RecordCategory)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {category === 'OTHER' && (
                  <div className="space-y-1.5">
                    <Label htmlFor="record-other-category">Specify Category</Label>
                    <Input
                      id="record-other-category"
                      value={otherCategory}
                      onChange={(e) => setOtherCategory(e.target.value)}
                      placeholder="Enter custom category"
                      required
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Department (Tag User Types)</Label>
                <div className="flex flex-wrap gap-2 rounded-md border p-3">
                  {DEPARTMENT_OPTIONS.map((dept) => {
                    const selected = departments.includes(dept.value);
                    return (
                      <button
                        key={dept.value}
                        type="button"
                        onClick={() => toggleDepartment(dept.value)}
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                          selected
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-input bg-background text-foreground hover:bg-muted'
                        }`}
                      >
                        {dept.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Description (Rich Text)</Label>
                <div className="rounded-md border">
                  <div className="flex flex-wrap gap-1 border-b bg-muted/40 px-2 py-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs font-bold"
                      onClick={() => applyFormat('bold')}
                    >
                      B
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs italic"
                      onClick={() => applyFormat('italic')}
                    >
                      I
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs underline"
                      onClick={() => applyFormat('underline')}
                    >
                      U
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => applyFormat('insertUnorderedList')}
                    >
                      • List
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => applyFormat('insertOrderedList')}
                    >
                      1. List
                    </Button>
                  </div>
                  <div
                    ref={editorRef}
                    contentEditable
                    onInput={(e) => setDescriptionHtml(e.currentTarget.innerHTML)}
                    className="min-h-[120px] p-3 text-sm focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="record-tags">Tags</Label>
                <div className="flex gap-2">
                  <Input
                    id="record-tags"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addTag();
                      }
                    }}
                    placeholder="Type a tag and press Enter"
                  />
                  <Button type="button" variant="outline" onClick={addTag}>
                    <Tag className="mr-1.5 h-3.5 w-3.5" />
                    Add
                  </Button>
                </div>
                {tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {tags.map((tag) => (
                      <Badge key={tag} variant="secondary" className="gap-1">
                        {tag}
                        <button
                          type="button"
                          onClick={() => removeTag(tag)}
                          className="ml-1 hover:text-destructive"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="record-documents">Documents (Optional)</Label>
                <div className="rounded-md border border-dashed p-3">
                  <label
                    htmlFor="record-documents"
                    className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
                  >
                    <Paperclip className="h-4 w-4" />
                    <span>Click to attach documents (PDF, Word, Excel, PowerPoint, Images)</span>
                  </label>
                  <input
                    id="record-documents"
                    type="file"
                    multiple
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  {documents.length > 0 && (
                    <ul className="mt-3 space-y-1.5">
                      {documents.map((file, index) => (
                        <li
                          key={`${file.name}-${index}`}
                          className="flex items-center justify-between rounded bg-muted/50 px-2.5 py-1.5 text-xs"
                        >
                          <span className="truncate">{file.name}</span>
                          <button
                            type="button"
                            onClick={() => removeDocument(index)}
                            className="ml-2 text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsModalOpen(false)}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Saving...' : 'Save Record'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {sendTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-lg border bg-background p-6 shadow-lg">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold">Send Record for Review</h2>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setSendTarget(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <p className="mb-4 text-xs text-muted-foreground">
              Send <span className="font-medium text-foreground">{sendTarget.title}</span> to{' '}
              <span className="font-medium text-foreground">Head of HOSOM</span> for review.
            </p>
            <form onSubmit={handleConfirmSend} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="send-note">Note (Optional)</Label>
                <textarea
                  id="send-note"
                  rows={3}
                  value={sendNote}
                  onChange={(e) => setSendNote(e.target.value)}
                  placeholder="Add a note for Head of HOSOM..."
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSendTarget(null)}
                  disabled={sending}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={sending}>
                  {sending ? 'Sending...' : 'Send to Head of HOSOM'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
