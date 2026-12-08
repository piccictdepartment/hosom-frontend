'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createFeeStructure,
  deleteFeeStructure,
  generateFeeAccounts,
  listAcademicPeriods,
  listFeeAccounts,
  listFeeStructures,
  listPrograms,
  recordFeePayment,
  updateFeeStructure,
  type AcademicPeriodRecord,
  type FeeAccountRecord,
  type FeeAccountStatus,
  type FeePaymentInput,
  type FeePaymentMethod,
  type FeePaymentRecord,
  type FeeStructureInput,
  type FeeStructureRecord,
  type FeeStructureStatus,
  type GenerateFeeAccountsResult,
  type ProgramRecord,
} from '@/lib/api';

const money = (value: number | string) =>
  `MWK ${Number(value || 0).toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const date = (value: string | null | undefined) => {
  if (!value) return 'Not set';

  const parsed = new Date(value);

  return Number.isNaN(parsed.getTime())
    ? 'Not set'
    : parsed.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
};

const dateInputValue = (value: string | null | undefined) => {
  if (!value) return '';

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return '';

  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

const dateTimeInputValue = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60_000);

  return local.toISOString().slice(0, 16);
};

const paymentMethodLabels: Record<FeePaymentMethod, string> = {
  CASH: 'Cash',
  BANK_TRANSFER: 'Bank Transfer',
  AIRTEL_MONEY: 'Airtel Money',
  TNM_MPAMBA: 'TNM Mpamba',
  OTHER: 'Other',
};

function AccountStatus({ status }: { status: FeeAccountStatus }) {
  return (
    <span
      className={`flow-status ${
        status === 'PAID'
          ? 'is-done'
          : status === 'OVERDUE'
            ? 'is-overdue'
            : ''
      }`}
    >
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </span>
  );
}

function StructureStatus({ status }: { status: FeeStructureStatus }) {
  return (
    <span
      className={`flow-status ${
        status === 'ACTIVE' ? 'is-done' : ''
      }`}
    >
      {status === 'ACTIVE' ? 'Active' : 'Inactive'}
    </span>
  );
}

interface FeeStructureFormState {
  name: string;
  description: string;
  amount: string;
  academicPeriodId: string;
  programId: string;
  dueDate: string;
  status: FeeStructureStatus;
}

interface PaymentFormState {
  amount: string;
  method: FeePaymentMethod;
  reference: string;
  paidAt: string;
  notes: string;
}

const emptyStructureForm: FeeStructureFormState = {
  name: '',
  description: '',
  amount: '',
  academicPeriodId: '',
  programId: '',
  dueDate: '',
  status: 'ACTIVE',
};

const emptyPaymentForm = (): PaymentFormState => ({
  amount: '',
  method: 'CASH',
  reference: '',
  paidAt: dateTimeInputValue(),
  notes: '',
});

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function printReceipt(account: FeeAccountRecord, payment: FeePaymentRecord) {
  const receipt = payment.receipt;

  if (!receipt) {
    window.alert('A receipt is not available for this payment.');
    return;
  }

  const studentName = [
    account.student.user.firstName,
    account.student.user.middleName,
    account.student.user.surname,
  ]
    .filter(Boolean)
    .join(' ');

  const receiptWindow = window.open('', '_blank', 'width=800,height=700');

  if (!receiptWindow) {
    window.alert('Please allow pop-ups to print the receipt.');
    return;
  }

  const receiptHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Receipt ${escapeHtml(receipt.receiptNumber)}</title>
        <meta charset="UTF-8" />
        <style>
          body {
            font-family: Arial, sans-serif;
            color: #222;
            max-width: 720px;
            margin: 40px auto;
            padding: 24px;
          }
          .receipt {
            border: 1px solid #ddd;
            padding: 32px;
          }
          .receipt-header {
            display: flex;
            align-items: center;
            gap: 16px;
            border-bottom: 2px solid #1d4ed8;
            padding-bottom: 18px;
          }
          .receipt-logo {
            width: 72px;
            height: 72px;
            object-fit: contain;
          }
          .receipt-header h1 { margin: 0; }
          .receipt-header .muted { margin: 4px 0 0; }
          h1 { margin-bottom: 4px; }
          .muted { color: #666; }
          .receipt-number {
            font-size: 20px;
            font-weight: bold;
            margin: 24px 0;
          }
          .row {
            display: flex;
            justify-content: space-between;
            gap: 20px;
            padding: 12px 0;
            border-bottom: 1px solid #eee;
          }
          .amount {
            font-size: 24px;
            font-weight: bold;
            margin-top: 24px;
          }
          .footer {
            margin-top: 36px;
            text-align: center;
            color: #666;
            font-size: 12px;
          }
          @media print {
            body { margin: 0; padding: 0; }
            .receipt { border: none; }
          }
        </style>
      </head>
      <body>
        <div class="receipt">
          <div class="receipt-header">
            <img class="receipt-logo" src="/images/picc-logo.png" alt="PICC logo" />
            <div>
              <h1>PICC - HOSOM</h1>
              <p class="muted">Official Fee Payment Receipt</p>
            </div>
          </div>

          <div class="receipt-number">
            ${escapeHtml(receipt.receiptNumber)}
          </div>

          <div class="row">
            <strong>Student</strong>
            <span>${escapeHtml(studentName)}</span>
          </div>

          <div class="row">
            <strong>Student number</strong>
            <span>${escapeHtml(account.student.studentNumber || 'Not assigned')}</span>
          </div>

          <div class="row">
            <strong>Email</strong>
            <span>${escapeHtml(account.student.user.email)}</span>
          </div>

          <div class="row">
            <strong>Fee structure</strong>
            <span>${escapeHtml(account.feeStructure.name)}</span>
          </div>

          <div class="row">
            <strong>Academic period</strong>
            <span>${escapeHtml(account.feeStructure.academicPeriod.name)}</span>
          </div>

          <div class="row">
            <strong>Payment date</strong>
            <span>${escapeHtml(date(payment.paidAt))}</span>
          </div>

          <div class="row">
            <strong>Payment method</strong>
            <span>${escapeHtml(paymentMethodLabels[payment.method])}</span>
          </div>

          <div class="row">
            <strong>Reference</strong>
            <span>${escapeHtml(payment.reference || 'Not provided')}</span>
          </div>

          <div class="amount">
            Amount received: ${escapeHtml(money(payment.amount))}
          </div>

          <div class="row">
            <strong>Payment status</strong>
            <span>${escapeHtml(payment.status)}</span>
          </div>

          <div class="row">
            <strong>Outstanding balance</strong>
            <span>${escapeHtml(money(account.balance))}</span>
          </div>

          <div class="footer">
            This receipt confirms that the payment above was recorded in the
            HOSOM fee management system.
          </div>
        </div>

        <script>
          window.onload = function () {
            window.print();
          };
        </script>
      </body>
    </html>
  `;

  receiptWindow.document.open();
  receiptWindow.document.write(receiptHtml);
  receiptWindow.document.close();
}

export function FeeAccountsWorkspace() {
  const [accounts, setAccounts] = useState<FeeAccountRecord[]>([]);
  const [feeStructures, setFeeStructures] = useState<FeeStructureRecord[]>([]);
  const [academicPeriods, setAcademicPeriods] = useState<AcademicPeriodRecord[]>([]);
  const [programs, setPrograms] = useState<ProgramRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [savingStructure, setSavingStructure] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [savingPayment, setSavingPayment] = useState(false);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [structureFilter, setStructureFilter] = useState('ALL');
  const [structureStatusFilter, setStructureStatusFilter] = useState('ALL');

  const [selectedStructureId, setSelectedStructureId] = useState('');
  const [editingStructureId, setEditingStructureId] = useState<string | null>(null);

  const [showStructureForm, setShowStructureForm] = useState(false);
  const [showGenerateForm, setShowGenerateForm] = useState(false);

  const [paymentAccount, setPaymentAccount] = useState<FeeAccountRecord | null>(null);
  const [paymentForm, setPaymentForm] = useState<PaymentFormState>(emptyPaymentForm);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  const [structureForm, setStructureForm] =
    useState<FeeStructureFormState>(emptyStructureForm);

  const [generationResult, setGenerationResult] =
    useState<GenerateFeeAccountsResult | null>(null);

  const activeStructures = useMemo(
    () => feeStructures.filter((structure) => structure.status === 'ACTIVE'),
    [feeStructures],
  );

  const filteredStructures = useMemo(() => {
    if (structureStatusFilter === 'ALL') return feeStructures;

    return feeStructures.filter(
      (structure) => structure.status === structureStatusFilter,
    );
  }, [feeStructures, structureStatusFilter]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [
        accountRecords,
        structures,
        periods,
        programRecords,
      ] = await Promise.all([
        listFeeAccounts(),
        listFeeStructures(),
        listAcademicPeriods(),
        listPrograms(),
      ]);

      setAccounts(accountRecords);
      setFeeStructures(structures);
      setAcademicPeriods(periods);
      setPrograms(programRecords);

      setSelectedStructureId((current) => {
        if (
          current &&
          structures.some(
            (item) => item.id === current && item.status === 'ACTIVE',
          )
        ) {
          return current;
        }

        return (
          structures.find((item) => item.status === 'ACTIVE')?.id ?? ''
        );
      });

      setPaymentAccount((current) =>
        current
          ? accountRecords.find((account) => account.id === current.id) ?? null
          : null,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load Finance data. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredAccounts = useMemo(() => {
    const term = search.trim().toLowerCase();

    return accounts.filter((account) => {
      const studentName = [
        account.student.user.firstName,
        account.student.user.middleName,
        account.student.user.surname,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      const matchesSearch =
        !term ||
        studentName.includes(term) ||
        (account.student.studentNumber ?? '').toLowerCase().includes(term) ||
        account.student.user.email.toLowerCase().includes(term) ||
        account.feeStructure.name.toLowerCase().includes(term) ||
        account.feeStructure.academicPeriod.name.toLowerCase().includes(term) ||
        (account.student.program ?? '').toLowerCase().includes(term);

      const matchesStatus =
        statusFilter === 'ALL' || account.status === statusFilter;

      const matchesStructure =
        structureFilter === 'ALL' ||
        account.feeStructureId === structureFilter;

      return matchesSearch && matchesStatus && matchesStructure;
    });
  }, [accounts, search, statusFilter, structureFilter]);

  const totals = useMemo(() => {
    return accounts.reduce(
      (result, account) => {
        result.amountDue += Number(account.amountDue);
        result.amountPaid += Number(account.amountPaid);
        result.balance += Number(account.balance);

        if (account.status === 'PAID') result.paid += 1;
        if (account.status === 'OPEN') result.open += 1;
        if (account.status === 'OVERDUE') result.overdue += 1;

        return result;
      },
      {
        amountDue: 0,
        amountPaid: 0,
        balance: 0,
        paid: 0,
        open: 0,
        overdue: 0,
      },
    );
  }, [accounts]);

  function openCreateStructureForm() {
    setEditingStructureId(null);
    setStructureForm({
      ...emptyStructureForm,
      academicPeriodId:
        academicPeriods.find((period) => period.isCurrent)?.id ??
        academicPeriods[0]?.id ??
        '',
    });
    setShowStructureForm(true);
    setShowGenerateForm(false);
    setPaymentAccount(null);
    setError('');
    setNotice('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleDeleteStructure(structure: FeeStructureRecord) {
    if (
      !window.confirm(
        `Delete fee structure "${structure.name}"? This cannot be undone.`,
      )
    ) {
      return;
    }

    setNotice('');

    try {
      await deleteFeeStructure(structure.id);
      setNotice(`Fee structure "${structure.name}" has been deleted.`);
      await loadData();
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : 'Failed to delete fee structure.',
      );
    }
  }

  function openEditStructureForm(structure: FeeStructureRecord) {
    setEditingStructureId(structure.id);

    setStructureForm({
      name: structure.name,
      description: structure.description ?? '',
      amount: String(structure.amount),
      academicPeriodId: structure.academicPeriodId,
      programId: structure.programId ?? '',
      dueDate: dateInputValue(structure.dueDate),
      status: structure.status,
    });

    setShowStructureForm(true);
    setShowGenerateForm(false);
    setPaymentAccount(null);
    setError('');
    setNotice('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function closeStructureForm() {
    setShowStructureForm(false);
    setEditingStructureId(null);
    setStructureForm(emptyStructureForm);
  }

  async function handleSaveStructure(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const amount = Number(structureForm.amount);

    if (!structureForm.name.trim()) {
      setError('Enter a fee structure name.');
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid fee amount greater than zero.');
      return;
    }

    if (!structureForm.academicPeriodId) {
      setError('Select an academic period.');
      return;
    }

    const input: FeeStructureInput = {
      name: structureForm.name.trim(),
      description: structureForm.description.trim() || null,
      amount,
      academicPeriodId: structureForm.academicPeriodId,
      programId: structureForm.programId || null,
      dueDate: structureForm.dueDate
        ? new Date(`${structureForm.dueDate}T23:59:59`).toISOString()
        : null,
      status: structureForm.status,
    };

    setSavingStructure(true);
    setError('');
    setNotice('');

    try {
      if (editingStructureId) {
        await updateFeeStructure(editingStructureId, input);
        setNotice('Fee structure updated successfully.');
      } else {
        await createFeeStructure(input);
        setNotice('Fee structure created successfully.');
      }

      closeStructureForm();
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save the fee structure.',
      );
    } finally {
      setSavingStructure(false);
    }
  }

  async function handleToggleStructureStatus(structure: FeeStructureRecord) {
    const nextStatus: FeeStructureStatus =
      structure.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';

    const confirmed = window.confirm(
      nextStatus === 'INACTIVE'
        ? `Deactivate "${structure.name}"? It will no longer be available for generating new student fee accounts.`
        : `Activate "${structure.name}"? It will become available for generating student fee accounts.`,
    );

    if (!confirmed) return;

    setError('');
    setNotice('');

    try {
      await updateFeeStructure(structure.id, {
        status: nextStatus,
      });

      setNotice(
        nextStatus === 'ACTIVE'
          ? 'Fee structure activated successfully.'
          : 'Fee structure deactivated successfully.',
      );

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to update fee structure status.',
      );
    }
  }

  async function handleGenerateAccounts() {
    if (!selectedStructureId) {
      setError('Select an active fee structure first.');
      return;
    }

    setGenerating(true);
    setError('');
    setNotice('');
    setGenerationResult(null);

    try {
      const result = await generateFeeAccounts(selectedStructureId);

      setGenerationResult(result);
      setNotice(result.message);
      setShowGenerateForm(false);

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to generate student fee accounts.',
      );
    } finally {
      setGenerating(false);
    }
  }

  function openPaymentForm(account: FeeAccountRecord) {
    setPaymentAccount(account);
    setPaymentForm({
      ...emptyPaymentForm(),
      amount: Number(account.balance).toFixed(2),
    });
    setShowStructureForm(false);
    setShowGenerateForm(false);
    setError('');
    setNotice('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function closePaymentForm() {
    setPaymentAccount(null);
    setPaymentForm(emptyPaymentForm());
  }

  async function handleRecordPayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!paymentAccount) return;

    const amount = Number(paymentForm.amount);
    const outstandingBalance = Number(paymentAccount.balance);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid payment amount greater than zero.');
      return;
    }

    if (amount > outstandingBalance) {
      setError(
        `The payment cannot exceed the outstanding balance of ${money(outstandingBalance)}.`,
      );
      return;
    }

    if (!paymentForm.paidAt) {
      setError('Select the payment date.');
      return;
    }

    const parsedPaidAt = new Date(paymentForm.paidAt);

    if (Number.isNaN(parsedPaidAt.getTime())) {
      setError('Enter a valid payment date and time.');
      return;
    }

    const input: FeePaymentInput = {
      amount,
      method: paymentForm.method,
      reference: paymentForm.reference.trim() || null,
      paidAt: parsedPaidAt.toISOString(),
      notes: paymentForm.notes.trim() || null,
    };

    const accountId = paymentAccount.id;

    setSavingPayment(true);
    setError('');
    setNotice('');

    try {
      await recordFeePayment(accountId, input);

      closePaymentForm();

      setNotice(
        'Payment recorded successfully. The receipt is available in the account payment history.',
      );

      await loadData();
      setExpandedHistoryId(accountId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to record the payment.',
      );
    } finally {
      setSavingPayment(false);
    }
  }

  return (
    <div className="workflow-page">
      <div className="flow-page-heading">
        <div>
          <p className="eyebrow">Finance workspace</p>
          <h1>Fee Accounts</h1>
          <p>
            Manage fee structures, student fee accounts, payments due and
            outstanding balances.
          </p>
        </div>

        <div className="flow-actions">
          <button
            type="button"
            className="flow-outline"
            onClick={openCreateStructureForm}
            disabled={loading || academicPeriods.length === 0}
          >
            + Create Fee Structure
          </button>

          <button
            type="button"
            className="flow-button"
            onClick={() => {
              setShowGenerateForm((current) => !current);
              setShowStructureForm(false);
              setPaymentAccount(null);
              setNotice('');
              setError('');
              setGenerationResult(null);
            }}
          >
            {showGenerateForm ? 'Close' : 'Generate Fee Accounts'}
          </button>
        </div>
      </div>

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

      {academicPeriods.length === 0 && !loading && (
        <p className="flow-hint" role="status">
          No academic periods are available. An academic period must exist
          before you can create a fee structure.
        </p>
      )}

      {showStructureForm && (
        <form className="flow-form" onSubmit={handleSaveStructure}>
          <h3>
            {editingStructureId ? 'Edit Fee Structure' : 'Create Fee Structure'}
          </h3>

          <p>
            Define the fee amount and the academic period to which this fee
            applies. You can optionally restrict it to a particular programme.
          </p>

          <div className="flow-fields">
            <label className="flow-field">
              Fee structure name *
              <input
                type="text"
                value={structureForm.name}
                onChange={(event) =>
                  setStructureForm((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                placeholder="e.g. Semester 1 Tuition Fee"
                maxLength={150}
                required
              />
            </label>

            <label className="flow-field">
              Fee amount (MWK) *
              <input
                type="number"
                value={structureForm.amount}
                onChange={(event) =>
                  setStructureForm((current) => ({
                    ...current,
                    amount: event.target.value,
                  }))
                }
                placeholder="Enter fee amount"
                min="0.01"
                step="0.01"
                required
              />
            </label>

            <label className="flow-field">
              Academic period *
              <select
                value={structureForm.academicPeriodId}
                onChange={(event) =>
                  setStructureForm((current) => ({
                    ...current,
                    academicPeriodId: event.target.value,
                  }))
                }
                required
              >
                <option value="">Select academic period</option>

                {academicPeriods.map((period) => (
                  <option key={period.id} value={period.id}>
                    {period.name} · {period.academicYear} · {period.semester}
                    {period.isCurrent ? ' (Current)' : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="flow-field">
              Programme
              <select
                value={structureForm.programId}
                onChange={(event) =>
                  setStructureForm((current) => ({
                    ...current,
                    programId: event.target.value,
                  }))
                }
              >
                <option value="">All programmes</option>

                {programs
                  .filter((program) => program.isActive)
                  .map((program) => (
                    <option key={program.id} value={program.id}>
                      {program.code} · {program.name}
                    </option>
                  ))}
              </select>
            </label>

            <label className="flow-field">
              Payment due date
              <input
                type="date"
                value={structureForm.dueDate}
                onChange={(event) =>
                  setStructureForm((current) => ({
                    ...current,
                    dueDate: event.target.value,
                  }))
                }
              />
            </label>

            <label className="flow-field">
              Status
              <select
                value={structureForm.status}
                onChange={(event) =>
                  setStructureForm((current) => ({
                    ...current,
                    status: event.target.value as FeeStructureStatus,
                  }))
                }
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </label>

            <label className="flow-field">
              Description
              <textarea
                value={structureForm.description}
                onChange={(event) =>
                  setStructureForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
                placeholder="Optional fee description"
                rows={3}
                maxLength={500}
              />
            </label>
          </div>

          <div className="flow-actions">
            <button
              type="submit"
              className="flow-button"
              disabled={savingStructure}
            >
              {savingStructure
                ? 'Saving…'
                : editingStructureId
                  ? 'Save Changes'
                  : 'Create Fee Structure'}
            </button>

            <button
              type="button"
              className="flow-outline"
              onClick={closeStructureForm}
              disabled={savingStructure}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {showGenerateForm && (
        <form
          className="flow-form"
          onSubmit={(event) => {
            event.preventDefault();
            void handleGenerateAccounts();
          }}
        >
          <h3>Generate student fee accounts</h3>

          <p>
            Select an active fee structure. The system will identify eligible
            students and create accounts only where an account does not already
            exist for that fee structure.
          </p>

          <div className="flow-fields">
            <label className="flow-field">
              Active fee structure
              <select
                value={selectedStructureId}
                onChange={(event) => setSelectedStructureId(event.target.value)}
                required
                disabled={!activeStructures.length || generating}
              >
                <option value="">Select an active fee structure</option>

                {activeStructures.map((structure) => (
                  <option key={structure.id} value={structure.id}>
                    {structure.name} · {structure.academicPeriod.name} ·{' '}
                    {money(Number(structure.amount))}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {activeStructures.length === 0 && (
            <p className="flow-hint">
              No active fee structures are available. Create or activate a fee
              structure first.
            </p>
          )}

          <button
            type="submit"
            className="flow-button"
            disabled={!selectedStructureId || generating}
          >
            {generating ? 'Generating accounts…' : 'Generate Accounts'}
          </button>

          {generationResult && (
            <div className="flow-hint" role="status">
              <strong>Generation summary</strong>
              <p>Eligible students: {generationResult.eligibleStudents}</p>
              <p>Accounts created: {generationResult.created}</p>
              <p>Existing accounts skipped: {generationResult.skipped}</p>
            </div>
          )}
        </form>
      )}

      {paymentAccount && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Record Student Payment"
          onClick={(event) => {
            if (event.target === event.currentTarget && !savingPayment) {
              closePaymentForm();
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
            overflowY: 'auto',
          }}
        >
          <form
            className="flow-form"
            onSubmit={handleRecordPayment}
            style={{
              width: '100%',
              maxWidth: '38rem',
              maxHeight: '90vh',
              overflowY: 'auto',
              backgroundColor: '#ffffff',
              borderRadius: '1rem',
              border: '1px solid #e2e8f0',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
              padding: '1.5rem',
              margin: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '1.25rem',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '1rem',
                paddingBottom: '1rem',
                borderBottom: '1px solid #e2e8f0',
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    color: '#64748b',
                    marginBottom: '0.25rem',
                  }}
                >
                  Fee Collection
                </div>
                <h3
                  style={{
                    margin: 0,
                    fontSize: '1.2rem',
                    fontWeight: 700,
                    color: '#0f172a',
                  }}
                >
                  Record Student Payment
                </h3>
                <p
                  style={{
                    margin: '0.35rem 0 0',
                    fontSize: '0.9rem',
                    fontWeight: 600,
                    color: '#334155',
                  }}
                >
                  {paymentAccount.student.user.firstName}{' '}
                  {paymentAccount.student.user.middleName
                    ? `${paymentAccount.student.user.middleName} `
                    : ''}
                  {paymentAccount.student.user.surname}
                </p>
                <p
                  style={{
                    margin: '0.15rem 0 0',
                    fontSize: '0.8rem',
                    color: '#64748b',
                  }}
                >
                  Student number:{' '}
                  {paymentAccount.student.studentNumber || 'Not assigned'}
                </p>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                }}
              >
                <AccountStatus status={paymentAccount.status} />
                <button
                  type="button"
                  onClick={closePaymentForm}
                  disabled={savingPayment}
                  aria-label="Close payment modal"
                  style={{
                    width: '2rem',
                    height: '2rem',
                    borderRadius: '9999px',
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#f8fafc',
                    color: '#475569',
                    fontSize: '1.1rem',
                    lineHeight: 1,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  ×
                </button>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: '0.75rem',
              }}
            >
              <div
                style={{
                  padding: '0.75rem 0.9rem',
                  borderRadius: '0.625rem',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                }}
              >
                <span
                  style={{
                    display: 'block',
                    fontSize: '0.72rem',
                    color: '#64748b',
                    marginBottom: '0.25rem',
                  }}
                >
                  Amount due
                </span>
                <strong style={{ fontSize: '0.95rem', color: '#0f172a' }}>
                  {money(paymentAccount.amountDue)}
                </strong>
              </div>

              <div
                style={{
                  padding: '0.75rem 0.9rem',
                  borderRadius: '0.625rem',
                  backgroundColor: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                }}
              >
                <span
                  style={{
                    display: 'block',
                    fontSize: '0.72rem',
                    color: '#15803d',
                    marginBottom: '0.25rem',
                  }}
                >
                  Already paid
                </span>
                <strong style={{ fontSize: '0.95rem', color: '#166534' }}>
                  {money(paymentAccount.amountPaid)}
                </strong>
              </div>

              <div
                style={{
                  padding: '0.75rem 0.9rem',
                  borderRadius: '0.625rem',
                  backgroundColor: '#fffbeb',
                  border: '1px solid #fde68a',
                }}
              >
                <span
                  style={{
                    display: 'block',
                    fontSize: '0.72rem',
                    color: '#b45309',
                    marginBottom: '0.25rem',
                  }}
                >
                  Outstanding
                </span>
                <strong style={{ fontSize: '0.95rem', color: '#92400e' }}>
                  {money(paymentAccount.balance)}
                </strong>
              </div>
            </div>

          {Number(paymentAccount.balance) <= 0 ? (
            <p className="flow-success">
              This fee account has no outstanding balance. No further payment
              can be recorded.
            </p>
          ) : paymentAccount.status === 'CLOSED' ? (
            <p className="flow-hint">
              This fee account is closed. Payments cannot be recorded against it.
            </p>
          ) : (
            <>
              <div className="flow-fields">
                <label className="flow-field">
                  Payment amount (MWK) *
                  <input
                    type="number"
                    value={paymentForm.amount}
                    onChange={(event) =>
                      setPaymentForm((current) => ({
                        ...current,
                        amount: event.target.value,
                      }))
                    }
                    min="0.01"
                    max={Number(paymentAccount.balance)}
                    step="0.01"
                    required
                  />
                </label>

                <label className="flow-field">
                  Payment method *
                  <select
                    value={paymentForm.method}
                    onChange={(event) =>
                      setPaymentForm((current) => ({
                        ...current,
                        method: event.target.value as FeePaymentMethod,
                      }))
                    }
                    required
                  >
                    <option value="CASH">Cash</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="AIRTEL_MONEY">Airtel Money</option>
                    <option value="TNM_MPAMBA">TNM Mpamba</option>
                    <option value="OTHER">Other</option>
                  </select>
                </label>

                <label className="flow-field">
                  Payment date and time *
                  <input
                    type="datetime-local"
                    value={paymentForm.paidAt}
                    onChange={(event) =>
                      setPaymentForm((current) => ({
                        ...current,
                        paidAt: event.target.value,
                      }))
                    }
                    required
                  />
                </label>

                <label className="flow-field">
                  Payment reference
                  <input
                    type="text"
                    value={paymentForm.reference}
                    onChange={(event) =>
                      setPaymentForm((current) => ({
                        ...current,
                        reference: event.target.value,
                      }))
                    }
                    placeholder="Transaction ID or reference"
                    maxLength={100}
                  />
                </label>

                <label className="flow-field">
                  Notes
                  <textarea
                    value={paymentForm.notes}
                    onChange={(event) =>
                      setPaymentForm((current) => ({
                        ...current,
                        notes: event.target.value,
                      }))
                    }
                    placeholder="Optional payment notes"
                    rows={3}
                    maxLength={500}
                  />
                </label>
              </div>

              <p className="flow-hint">
                The payment amount cannot exceed the outstanding balance.
                A receipt will be generated automatically after a successful
                payment.
              </p>

              <div className="flow-actions">
                <button
                  type="submit"
                  className="flow-button"
                  disabled={savingPayment}
                >
                  {savingPayment ? 'Recording payment…' : 'Record Payment'}
                </button>

                <button
                  type="button"
                  className="flow-outline"
                  onClick={closePaymentForm}
                  disabled={savingPayment}
                >
                  Cancel
                </button>
              </div>
            </>
          )}
          </form>
        </div>
      )}

      <div className="flow-stats">
        <div>
          <span>Total fee accounts</span>
          <strong>{accounts.length.toLocaleString('en-GB')}</strong>
        </div>

        <div>
          <span>Total amount due</span>
          <strong>{money(totals.amountDue)}</strong>
        </div>

        <div>
          <span>Total amount paid</span>
          <strong>{money(totals.amountPaid)}</strong>
        </div>

        <div>
          <span>Outstanding balance</span>
          <strong>{money(totals.balance)}</strong>
        </div>
      </div>

      <div className="flow-stats">
        <div>
          <span>Open accounts</span>
          <strong>{totals.open.toLocaleString('en-GB')}</strong>
        </div>

        <div>
          <span>Paid accounts</span>
          <strong>{totals.paid.toLocaleString('en-GB')}</strong>
        </div>

        <div>
          <span>Overdue accounts</span>
          <strong>{totals.overdue.toLocaleString('en-GB')}</strong>
        </div>

        <div>
          <span>Filtered results</span>
          <strong>{filteredAccounts.length.toLocaleString('en-GB')}</strong>
        </div>
      </div>

      <section className="flow-form">
        <div className="flow-item-top">
          <div>
            <h3>Fee Structures</h3>
            <p>
              Create and manage the fee structures used to generate student
              fee accounts.
            </p>
          </div>

          <button
            type="button"
            className="flow-outline"
            onClick={() => void loadData()}
            disabled={loading}
          >
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>

        <div className="flow-fields">
          <label className="flow-field">
            Structure status
            <select
              value={structureStatusFilter}
              onChange={(event) =>
                setStructureStatusFilter(event.target.value)
              }
            >
              <option value="ALL">All structures</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </label>
        </div>

        {loading ? (
          <div className="flow-empty">Loading fee structures…</div>
        ) : filteredStructures.length === 0 ? (
          <div className="flow-empty">
            No fee structures found. Use Create Fee Structure to add one.
          </div>
        ) : (
          <div className="flow-list">
            {filteredStructures.map((structure) => (
              <article
                className="flow-item flow-item-stacked"
                key={structure.id}
              >
                <div className="flow-item-top">
                  <div className="flow-item-main">
                    <span className="flow-reference">
                      {structure.academicPeriod.name}
                    </span>

                    <h3>{structure.name}</h3>

                    <p>{structure.program?.name ?? 'All programmes'}</p>

                    {structure.description && (
                      <p>{structure.description}</p>
                    )}
                  </div>

                  <StructureStatus status={structure.status} />
                </div>

                <div className="flow-fields">
                  <div>
                    <span className="eyebrow">Fee amount</span>
                    <p>{money(Number(structure.amount))}</p>
                  </div>

                  <div>
                    <span className="eyebrow">Academic year</span>
                    <p>{structure.academicPeriod.academicYear}</p>
                  </div>

                  <div>
                    <span className="eyebrow">Semester</span>
                    <p>{structure.academicPeriod.semester}</p>
                  </div>

                  <div>
                    <span className="eyebrow">Due date</span>
                    <p>{date(structure.dueDate)}</p>
                  </div>

                  <div>
                    <span className="eyebrow">Student accounts</span>
                    <p>{structure._count?.accounts ?? 0}</p>
                  </div>
                </div>

                <div className="flow-actions">
                  <button
                    type="button"
                    className="flow-outline"
                    onClick={() => openEditStructureForm(structure)}
                  >
                    Edit
                  </button>

                  <button
                    type="button"
                    className="flow-outline"
                    onClick={() => void handleToggleStructureStatus(structure)}
                  >
                    {structure.status === 'ACTIVE'
                      ? 'Deactivate'
                      : 'Activate'}
                  </button>

                  <button
                    type="button"
                    className="flow-outline"
                    style={{ color: '#dc2626', borderColor: '#fecaca' }}
                    onClick={() => void handleDeleteStructure(structure)}
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="flow-form">
        <h3>Student fee accounts</h3>

        <div className="flow-fields">
          <label className="flow-field">
            Search accounts
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search student name, number, email or fee..."
            />
          </label>

          <label className="flow-field">
            Account status
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="ALL">All statuses</option>
              <option value="OPEN">Open</option>
              <option value="PAID">Paid</option>
              <option value="OVERDUE">Overdue</option>
              <option value="CLOSED">Closed</option>
            </select>
          </label>

          <label className="flow-field">
            Fee structure
            <select
              value={structureFilter}
              onChange={(event) => setStructureFilter(event.target.value)}
            >
              <option value="ALL">All fee structures</option>

              {feeStructures.map((structure) => (
                <option key={structure.id} value={structure.id}>
                  {structure.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flow-actions">
          <button
            type="button"
            className="flow-outline"
            onClick={() => {
              setSearch('');
              setStatusFilter('ALL');
              setStructureFilter('ALL');
            }}
          >
            Clear filters
          </button>

          <button
            type="button"
            className="flow-outline"
            onClick={() => void loadData()}
            disabled={loading}
          >
            {loading ? 'Refreshing…' : 'Refresh accounts'}
          </button>
        </div>
      </section>

      {loading ? (
        <div className="flow-empty">Loading fee accounts…</div>
      ) : filteredAccounts.length === 0 ? (
        <div className="flow-empty">
          {accounts.length === 0
            ? 'No student fee accounts have been generated yet. Create an active fee structure, then use Generate Fee Accounts.'
            : 'No fee accounts match your search and filters.'}
        </div>
      ) : (
        <div className="flow-list">
          <h2 className="flow-list-title">
            Account register ({filteredAccounts.length})
          </h2>

          {filteredAccounts.map((account) => {
            const studentName = [
              account.student.user.firstName,
              account.student.user.middleName,
              account.student.user.surname,
            ]
              .filter(Boolean)
              .join(' ');

            const isHistoryExpanded = expandedHistoryId === account.id;

            return (
              <article
                className="flow-item flow-item-stacked"
                key={account.id}
              >
                <div className="flow-item-top">
                  <div className="flow-item-main">
                    <span className="flow-reference">
                      {account.student.studentNumber || 'No student number'}
                    </span>

                    <h3>{studentName}</h3>

                    <p>{account.student.user.email}</p>

                    <p>
                      {account.student.program || 'Programme not specified'}
                    </p>
                  </div>

                  <AccountStatus status={account.status} />
                </div>

                <div className="flow-fields">
                  <div>
                    <span className="eyebrow">Fee structure</span>
                    <p>{account.feeStructure.name}</p>
                  </div>

                  <div>
                    <span className="eyebrow">Academic period</span>
                    <p>{account.feeStructure.academicPeriod.name}</p>
                  </div>

                  <div>
                    <span className="eyebrow">Due date</span>
                    <p>{date(account.feeStructure.dueDate)}</p>
                  </div>
                </div>

                <div className="flow-stats">
                  <div>
                    <span>Amount due</span>
                    <strong>{money(Number(account.amountDue))}</strong>
                  </div>

                  <div>
                    <span>Amount paid</span>
                    <strong>{money(Number(account.amountPaid))}</strong>
                  </div>

                  <div>
                    <span>Balance</span>
                    <strong>{money(Number(account.balance))}</strong>
                  </div>
                </div>

                <div className="flow-actions">
                  <button
                    type="button"
                    className="flow-button"
                    onClick={() => openPaymentForm(account)}
                    disabled={
                      account.status === 'CLOSED' ||
                      Number(account.balance) <= 0
                    }
                  >
                    Record Payment
                  </button>

                  <button
                    type="button"
                    className="flow-outline"
                    onClick={() =>
                      setExpandedHistoryId((current) =>
                        current === account.id ? null : account.id,
                      )
                    }
                  >
                    {isHistoryExpanded
                      ? 'Hide Payment History'
                      : 'Payment History'}{' '}
                    ({account.payments.length})
                  </button>
                </div>

                {isHistoryExpanded && (
                  <div className="flow-form">
                    <h3>Payment History</h3>

                    {account.payments.length === 0 ? (
                      <div className="flow-empty">
                        No payments have been recorded for this account.
                      </div>
                    ) : (
                      <div className="flow-list">
                        {account.payments.map((payment) => (
                          <article
                            className="flow-item flow-item-stacked"
                            key={payment.id}
                          >
                            <div className="flow-item-top">
                              <div>
                                <span className="flow-reference">
                                  {payment.receipt?.receiptNumber ||
                                    'Receipt not available'}
                                </span>

                                <h3>{money(payment.amount)}</h3>

                                <p>
                                  {paymentMethodLabels[payment.method]}
                                </p>
                              </div>

                              <span
                                className={`flow-status ${
                                  payment.status === 'CONFIRMED'
                                    ? 'is-done'
                                    : payment.status === 'REVERSED'
                                      ? 'is-overdue'
                                      : ''
                                }`}
                              >
                                {payment.status.charAt(0) +
                                  payment.status.slice(1).toLowerCase()}
                              </span>
                            </div>

                            <div className="flow-fields">
                              <div>
                                <span className="eyebrow">Payment date</span>
                                <p>{date(payment.paidAt)}</p>
                              </div>

                              <div>
                                <span className="eyebrow">Reference</span>
                                <p>{payment.reference || 'Not provided'}</p>
                              </div>

                              <div>
                                <span className="eyebrow">Recorded by</span>
                                <p>
                                  {payment.recordedBy
                                    ? `${payment.recordedBy.firstName} ${payment.recordedBy.surname}`
                                    : 'Not available'}
                                </p>
                              </div>
                            </div>

                            {payment.notes && (
                              <p className="flow-hint">
                                Notes: {payment.notes}
                              </p>
                            )}

                            {payment.receipt && (
                              <div className="flow-actions">
                                <button
                                  type="button"
                                  className="flow-outline"
                                  onClick={() => printReceipt(account, payment)}
                                >
                                  View / Print Receipt
                                </button>
                              </div>
                            )}
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <p className="flow-hint">
                  Payments recorded: {account.payments.length}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
