'use client';

import { Fragment, useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileCheck2,
  FileText,
  RotateCcw,
  X,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  downloadRecordDocument,
  listRecords,
  reviewRecordAsDirector,
  reviewRecordAsHeadOfHosom,
  type RecordCategory,
  type RecordItem,
  type RecordStatus,
} from '@/lib/records-api';

interface AdministrationApprovalsSectionProps {
  roleLabel: 'Administration' | 'Head of HOSOM' | 'Director / Chancellor';
}

const APPROVAL_STAGES = [
  {
    step: 1,
    actor: 'Administrator',
    action: 'Create & Send',
    alt: 'Receives reverted records',
  },
  {
    step: 2,
    actor: 'Head of HOSOM',
    action: 'Review / Revert',
    alt: 'Forwards to Director or reverts to Administrator',
  },
  {
    step: 3,
    actor: 'Chancellor / Director',
    action: 'Approve / Reject / Revert',
    alt: 'Final decision or reverts to Head of HOSOM',
  },
];

const STATUS_LABELS: Record<RecordStatus, string> = {
  DRAFT: 'Draft',
  PENDING_HEAD_OF_HOSOM: 'Pending Head of HOSOM',
  REVERTED_TO_ADMIN: 'Reverted to Admin',
  PENDING_DIRECTOR: 'Pending Director',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
};

const CATEGORY_LABELS: Record<RecordCategory, string> = {
  BOARD_DECISIONS: 'Board-Decisions',
  POLICY: 'Policy',
  SYLLABUS: 'Syllabus',
  MINUTES: 'Minutes',
  OTHER: 'Other',
};

type ReviewAction =
  | { role: 'HEAD_OF_HOSOM'; action: 'FORWARD_TO_DIRECTOR' | 'REVERT_TO_ADMIN'; label: string }
  | {
      role: 'DIRECTOR';
      action: 'APPROVE' | 'REJECT' | 'REVERT_TO_HEAD_OF_HOSOM';
      label: string;
    };

export function AdministrationApprovalsSection({
  roleLabel,
}: AdministrationApprovalsSectionProps) {
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [reviewTarget, setReviewTarget] = useState<{
    record: RecordItem;
    review: ReviewAction;
  } | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadApprovals = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await listRecords({ limit: 50 });
      setRecords(data.items.filter((item) => item.status !== 'DRAFT'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load approvals');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadApprovals();
  }, [loadApprovals]);

  function openReviewModal(record: RecordItem, review: ReviewAction) {
    setReviewTarget({ record, review });
    setReviewNote('');
    setReviewError(null);
  }

  function isNoteRequired(review: ReviewAction): boolean {
    return (
      review.action === 'REVERT_TO_ADMIN' ||
      review.action === 'REJECT' ||
      review.action === 'REVERT_TO_HEAD_OF_HOSOM'
    );
  }

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewTarget) return;

    const { record, review } = reviewTarget;
    if (isNoteRequired(review) && !reviewNote.trim()) {
      setReviewError('Please add a note explaining this action.');
      return;
    }

    try {
      setSubmitting(true);
      setReviewError(null);
      if (review.role === 'HEAD_OF_HOSOM') {
        await reviewRecordAsHeadOfHosom(record.id, review.action, reviewNote);
      } else {
        await reviewRecordAsDirector(record.id, review.action, reviewNote);
      }
      setReviewTarget(null);
      setReviewNote('');
      await loadApprovals();
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Failed to submit review');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Approvals</h1>
        <p className="text-sm text-muted-foreground">
          {roleLabel} approval queue for incoming records and institutional documents.
        </p>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base font-semibold">
                Administration Approvals
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Records sent from Administration follow this sequential review and approval chain.
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-3 md:grid-cols-3">
            {APPROVAL_STAGES.map((stage, index) => (
              <div
                key={stage.step}
                className="relative flex flex-col justify-between rounded-lg border bg-muted/20 p-4"
              >
                <div className="flex items-center justify-between">
                  <Badge variant="secondary" className="text-xs">
                    Step {stage.step}
                  </Badge>
                  {index < APPROVAL_STAGES.length - 1 && (
                    <ArrowRight className="hidden h-4 w-4 text-muted-foreground md:block" />
                  )}
                </div>
                <div className="mt-3">
                  <div className="text-sm font-semibold">{stage.actor}</div>
                  <div className="mt-0.5 flex items-center gap-1 text-xs font-medium text-primary">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{stage.action}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                    <RotateCcw className="h-3 w-3 shrink-0" />
                    <span>{stage.alt}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {error && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              Loading approvals...
            </div>
          ) : records.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <FileCheck2 className="mb-2 h-9 w-9 text-muted-foreground/60" />
              <p className="text-sm font-medium">No administration approvals yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Records sent from Administration will appear here for review.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8" />
                  <TableHead>Record Title</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Submitted By</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.map((record) => {
                  const isExpanded = expandedId === record.id;
                  return (
                    <Fragment key={record.id}>
                      <TableRow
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
                        <TableCell className="font-medium">{record.title}</TableCell>
                        <TableCell>
                          <Badge variant="secondary">
                            {record.category === 'OTHER' && record.otherCategory
                              ? record.otherCategory
                              : CATEGORY_LABELS[record.category]}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {record.createdBy.firstName} {record.createdBy.surname}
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
                        <TableCell
                          className="text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {roleLabel === 'Head of HOSOM' &&
                              record.status === 'PENDING_HEAD_OF_HOSOM' && (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    onClick={() =>
                                      openReviewModal(record, {
                                        role: 'HEAD_OF_HOSOM',
                                        action: 'FORWARD_TO_DIRECTOR',
                                        label: 'Forward to Director',
                                      })
                                    }
                                  >
                                    <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                                    Forward
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      openReviewModal(record, {
                                        role: 'HEAD_OF_HOSOM',
                                        action: 'REVERT_TO_ADMIN',
                                        label: 'Revert to Administration',
                                      })
                                    }
                                  >
                                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                                    Revert
                                  </Button>
                                </>
                              )}

                            {roleLabel === 'Director / Chancellor' &&
                              record.status === 'PENDING_DIRECTOR' && (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    onClick={() =>
                                      openReviewModal(record, {
                                        role: 'DIRECTOR',
                                        action: 'APPROVE',
                                        label: 'Approve Record',
                                      })
                                    }
                                  >
                                    <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                                    Approve
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      openReviewModal(record, {
                                        role: 'DIRECTOR',
                                        action: 'REVERT_TO_HEAD_OF_HOSOM',
                                        label: 'Revert to Head of HOSOM',
                                      })
                                    }
                                  >
                                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                                    Revert
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="destructive"
                                    onClick={() =>
                                      openReviewModal(record, {
                                        role: 'DIRECTOR',
                                        action: 'REJECT',
                                        label: 'Reject Record',
                                      })
                                    }
                                  >
                                    <XCircle className="mr-1.5 h-3.5 w-3.5" />
                                    Reject
                                  </Button>
                                </>
                              )}
                          </div>
                        </TableCell>
                      </TableRow>

                      {isExpanded && (
                        <TableRow className="bg-muted/20">
                          <TableCell colSpan={6} className="p-4">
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
                                    Attached Documents
                                  </div>
                                  {record.documents.length === 0 ? (
                                    <span className="text-xs text-muted-foreground">
                                      No documents attached
                                    </span>
                                  ) : (
                                    <div className="flex flex-col gap-1">
                                      {record.documents.map((doc) => (
                                        <button
                                          key={doc.id}
                                          type="button"
                                          onClick={() => { void downloadRecordDocument(doc).catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to download document')); }}
                                          className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
                                        >
                                          <FileText className="h-3.5 w-3.5 shrink-0" />
                                          <span>{doc.originalName}</span>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>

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
                              </div>

                              <div>
                                <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                  Approval &amp; Notes History
                                </div>
                                {record.approvalLogs.length === 0 ? (
                                  <span className="text-xs text-muted-foreground">
                                    No review notes yet.
                                  </span>
                                ) : (
                                  <div className="space-y-2">
                                    {record.approvalLogs.map((log) => (
                                      <div
                                        key={log.id}
                                        className="rounded-md border bg-background p-2.5 text-xs"
                                      >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <span className="font-medium">
                                            {log.actor.firstName} {log.actor.surname} (
                                            {log.actorRole.replace(/_/g, ' ')}) &mdash;{' '}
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
                                )}
                              </div>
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

      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-lg border bg-background p-6 shadow-lg">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold">{reviewTarget.review.label}</h2>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setReviewTarget(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <p className="mb-4 text-xs text-muted-foreground">
              Record:{' '}
              <span className="font-medium text-foreground">{reviewTarget.record.title}</span>
            </p>
            {reviewError && (
              <div className="mb-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {reviewError}
              </div>
            )}
            <form onSubmit={handleSubmitReview} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="review-note">
                  Note {isNoteRequired(reviewTarget.review) ? '(Required)' : '(Optional)'}
                </Label>
                <textarea
                  id="review-note"
                  rows={3}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Add a note for this action..."
                  required={isNoteRequired(reviewTarget.review)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setReviewTarget(null)}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Submitting...' : 'Confirm'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
