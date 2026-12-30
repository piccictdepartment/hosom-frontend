'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  listMyFeeAccounts,
  type StudentFeeAccountRecord,
} from '@/lib/api';
import { type PrintableReceiptInput } from '@/lib/receipt-print';
import { ReceiptPreviewModal } from '@/components/portal/receipt-preview-modal';
import { openResource } from '@/lib/learning-api';
import { PayFeesDialog, payableOn } from './student-pay-fees';

type FeesTab = 'statement' | 'payments';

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

const paymentMethodLabels: Record<
  StudentFeeAccountRecord['payments'][number]['method'],
  string
> = {
  CASH: 'Cash',
  BANK_TRANSFER: 'Bank transfer',
  AIRTEL_MONEY: 'Airtel Money',
  TNM_MPAMBA: 'TNM Mpamba',
  OTHER: 'Other',
};

function paymentStatusLabel(status: string) {
  if (status === 'CONFIRMED') return 'Approved';
  if (status === 'REVERSED') return 'Reversed';
  if (status === 'REJECTED') return 'Not approved';
  return 'Awaiting verification';
}

function csvCell(value: string | number) {
  return `"${String(value).replace(/"/g, '""')}"`;
}

function downloadStatement(
  accounts: StudentFeeAccountRecord[],
  studentName: string,
  studentNumber: string,
) {
  const payments = accounts.flatMap((account) =>
    account.payments.map((payment) => ({ account, payment })),
  );
  const rows = [
    ['Student fee statement', studentName],
    ['Student number', studentNumber],
    [],
    ['Fee item', 'Academic period', 'Due date', 'Amount due', 'Paid', 'Balance', 'Status'],
    ...accounts.map((account) => [
      account.feeStructure.name,
      account.feeStructure.academicPeriod.name,
      date(account.feeStructure.dueDate),
      money(account.amountDue),
      money(account.amountPaid),
      money(account.balance),
      account.status,
    ]),
    [],
    ['Payment date', 'Fee item', 'Method', 'Reference', 'Amount', 'Status', 'Receipt'],
    ...payments.map(({ account, payment }) => [
      date(payment.paidAt),
      account.feeStructure.name,
      paymentMethodLabels[payment.method],
      payment.reference || '',
      money(payment.amount),
      paymentStatusLabel(payment.status),
      payment.receipt?.receiptNumber || '',
    ]),
  ];
  const content = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(
    new Blob([content], { type: 'text/csv;charset=utf-8' }),
  );
  const link = document.createElement('a');
  const safeNumber = studentNumber.replace(/[^a-zA-Z0-9-]/g, '-') || 'student';

  link.href = url;
  link.download = `hosom-fee-statement-${safeNumber}.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function StudentFinance() {
  const [accounts, setAccounts] = useState<StudentFeeAccountRecord[]>([]);
  const [tab, setTab] = useState<FeesTab>('statement');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [previewReceipt, setPreviewReceipt] = useState<PrintableReceiptInput | null>(null);
  const [payFor, setPayFor] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setAccounts(await listMyFeeAccounts());
      setError('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load your fee account. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    queueMicrotask(() => {
      if (active) void loadData();
    });

    return () => {
      active = false;
    };
  }, [loadData]);

  const totals = useMemo(
    () =>
      accounts.reduce(
        (sum, account) => {
          sum.due += Number(account.amountDue);
          sum.paid += Number(account.amountPaid);
          sum.balance += Number(account.balance);
          return sum;
        },
        { due: 0, paid: 0, balance: 0 },
      ),
    [accounts],
  );

  const payments = useMemo(
    () =>
      accounts
        .flatMap((account) =>
          account.payments.map((payment) => ({ account, payment })),
        )
        .sort(
          (left, right) =>
            new Date(right.payment.createdAt ?? right.payment.paidAt).getTime() -
            new Date(left.payment.createdAt ?? left.payment.paidAt).getTime(),
        ),
    [accounts],
  );

  const pendingPayments = payments.filter(({ payment }) => payment.status === 'PENDING');
  const pendingTotal = pendingPayments.reduce((sum, { payment }) => sum + Number(payment.amount), 0);
  const canPay = accounts.some((account) => payableOn(account) > 0 && account.status !== 'CLOSED');

  const student = accounts[0]?.student;
  const studentName = student
    ? [
        student.user.firstName,
        student.user.middleName,
        student.user.surname,
      ]
        .filter(Boolean)
        .join(' ')
    : 'Student';
  const studentNumber = student?.studentNumber || 'Not assigned';

  return (
    <div className="sf-page">
      <h1>Fees</h1>

      <header className="sf-heading">
        <div>
          <span className="eyebrow">YOUR STUDENT FEE ACCOUNT</span>
          <p>
            Review your fees and balance, and pay by bank, Airtel Money or TNM
            Mpamba. Finance verifies each payment before your balance changes.
          </p>
        </div>

        <div className="sf-export" role="group" aria-label="Fee statement actions">
          <button type="button" className="sf-pay-button" onClick={() => setPayFor('')} disabled={loading || !canPay}>
            Pay fees
          </button>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void loadData();
            }}
            disabled={loading}
          >
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
          <button
            type="button"
            onClick={() =>
              downloadStatement(accounts, studentName, studentNumber)
            }
            disabled={loading || accounts.length === 0}
          >
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={loading || accounts.length === 0}
          >
            Print / Save PDF
          </button>
        </div>
      </header>

      {error && (
        <p className="sf-error" role="alert">
          {error}
        </p>
      )}

      {loading && (
        <p className="sf-loading" role="status">
          Loading your fee account…
        </p>
      )}

      {!loading && !error && accounts.length === 0 && (
        <section className="sf-empty" role="status">
          <h2>No fee accounts yet</h2>
          <p>
            Finance has not generated a fee account for you yet. Your fees and
            payment history will appear here once they are assigned.
          </p>
        </section>
      )}

      {pendingPayments.length > 0 && (
        <div className="sf-pending-banner" role="status">
          <span>
            <strong>{pendingPayments.length} payment{pendingPayments.length === 1 ? '' : 's'} ({money(pendingTotal)})</strong> waiting for Finance to verify.
            Your balance updates once approved.
          </span>
          <button type="button" className="sf-row-pay" onClick={() => setTab('payments')}>View</button>
        </div>
      )}

      {payFor !== null && (
        <PayFeesDialog
          accounts={accounts}
          initialAccountId={payFor || undefined}
          studentNumber={studentNumber}
          onClose={() => setPayFor(null)}
          onSubmitted={async () => {
            await loadData();
          }}
        />
      )}

      {accounts.length > 0 && (
        <>
          <section className="sf-summary" aria-label="Fee account summary">
            <div className="sf-balance-card">
              <span>Outstanding balance</span>
              <strong>{money(totals.balance)}</strong>
              <span className="sf-status">
                {totals.balance > 0 ? 'Payment outstanding' : 'Account settled'}
              </span>
              <p>Across {accounts.length} fee account(s)</p>
            </div>

            <div className="sf-stat">
              <span>Total fees charged</span>
              <strong>{money(totals.due)}</strong>
              <small>All assigned fee structures</small>
            </div>

            <div className="sf-stat">
              <span>Payments received</span>
              <strong>{money(totals.paid)}</strong>
              <small>Payments recorded against your accounts</small>
            </div>
          </section>

          <div className="sf-account-line">
            <span>Account holder: {studentName}</span>
            <span>Student number: {studentNumber}</span>
            <span>Programme: {student?.program || 'Not specified'}</span>
            <span>Currency: Malawi Kwacha (MWK)</span>
          </div>

          <div className="sf-tabs" role="tablist" aria-label="Fee account sections">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'statement'}
              className={tab === 'statement' ? 'active' : ''}
              onClick={() => setTab('statement')}
            >
              Fee statement
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'payments'}
              className={tab === 'payments' ? 'active' : ''}
              onClick={() => setTab('payments')}
            >
              Payment history
            </button>
          </div>

          {tab === 'statement' ? (
            <section className="sf-panel" role="tabpanel">
              <div className="sf-panel-title">
                <h2>Fee breakdown</h2>
                <span>{accounts.length} fee account(s)</span>
              </div>
              <div className="sf-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Fee item</th>
                      <th scope="col">Academic period</th>
                      <th scope="col">Due date</th>
                      <th scope="col">Amount due</th>
                      <th scope="col">Paid</th>
                      <th scope="col">Balance</th>
                      <th scope="col">Status</th>
                      <th scope="col"><span className="sr-only">Pay</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.map((account) => (
                      <tr key={account.id}>
                        <td className="sf-wrap">{account.feeStructure.name}</td>
                        <td>{account.feeStructure.academicPeriod.name}</td>
                        <td>{date(account.feeStructure.dueDate)}</td>
                        <td>{money(account.amountDue)}</td>
                        <td>{money(account.amountPaid)}</td>
                        <td>{money(account.balance)}</td>
                        <td>
                          <span
                            className={`sf-payment-status ${
                              account.status === 'PAID' ? 'confirmed' : ''
                            }`}
                          >
                            {account.status.charAt(0) +
                              account.status.slice(1).toLowerCase()}
                          </span>
                        </td>
                        <td>
                          {payableOn(account) > 0 && account.status !== 'CLOSED' ? (
                            <button type="button" className="sf-row-pay" onClick={() => setPayFor(account.id)}>Pay</button>
                          ) : account.payments.some((payment) => payment.status === 'PENDING') ? (
                            <span className="sf-verifying">Verifying</span>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="sf-statement-total">
                <strong>Total outstanding balance</strong>
                <strong>{money(totals.balance)}</strong>
              </div>
            </section>
          ) : (
            <section className="sf-panel" role="tabpanel">
              <div className="sf-panel-title">
                <h2>Payments and receipts</h2>
                <span>{payments.length} payment(s)</span>
              </div>
              {payments.length === 0 ? (
                <div className="sf-empty sf-empty-inline">
                  No payments have been recorded against your fee accounts.
                </div>
              ) : (
                <div className="sf-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Date</th>
                        <th scope="col">Fee item</th>
                        <th scope="col">Method &amp; reference</th>
                        <th scope="col">Amount</th>
                        <th scope="col">Status</th>
                        <th scope="col">Proof</th>
                        <th scope="col">Receipt</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.map(({ account, payment }) => (
                        <tr key={payment.id}>
                          <td>{date(payment.paidAt)}</td>
                          <td className="sf-wrap">{account.feeStructure.name}</td>
                          <td>
                            {paymentMethodLabels[payment.method]}
                            <small className="sf-sub">{payment.reference || (payment.status === 'REJECTED' ? (payment.notes?.match(/Submitted reference: ([^\s·]+)/)?.[1] ?? 'No reference') : 'No reference')}</small>
                          </td>
                          <td>{money(payment.amount)}</td>
                          <td>
                            <span
                              className={`sf-payment-status ${
                                payment.status === 'CONFIRMED' ? 'confirmed' : payment.status === 'PENDING' ? 'pending' : payment.status === 'REJECTED' ? 'rejected' : ''
                              }`}
                            >
                              {paymentStatusLabel(payment.status)}
                            </span>
                            {payment.status === 'REJECTED' && payment.reviewNote && (
                              <small className="sf-reject-reason">Reason: {payment.reviewNote}</small>
                            )}
                          </td>
                          <td>
                            {payment.proofUrl ? (
                              <button type="button" className="sf-proof-link" onClick={() => void openResource(payment.proofUrl!, { fileName: payment.proofName })}>
                                View
                              </button>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="sf-receipt">
                            {payment.receipt?.receiptNumber || (payment.status === 'PENDING' ? 'After approval' : 'Not issued')}                            {payment.receipt ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewReceipt({
                                    receiptNumber: payment.receipt!.receiptNumber,
                                    subtitle: 'Official Fee Payment Receipt',
                                    amountLabel: 'Amount Received',
                                    amountValue: money(payment.amount),
                                    status: payment.status,
                                    outstandingBalance: money(account.balance),
                                    rows: [
                                      { label: 'Student', value: studentName },
                                      { label: 'Student number', value: studentNumber },
                                      { label: 'Fee structure', value: account.feeStructure.name },
                                      { label: 'Academic period', value: account.feeStructure.academicPeriod.name },
                                      { label: 'Payment date', value: date(payment.paidAt) },
                                      { label: 'Payment method', value: paymentMethodLabels[payment.method] },
                                      { label: 'Reference', value: payment.reference || 'Not provided' },
                                    ],
                                  })
                                }
                                style={{
                                  padding: '4px 10px',
                                  borderRadius: '999px',
                                  border: '1px solid #bfdbfe',
                                  background: '#eff6ff',
                                  color: '#1d4ed8',
                                  fontSize: '0.78rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                {payment.receipt.receiptNumber} · View
                              </button>
                            ) : (
                              payment.status === 'PENDING' ? 'After approval' : 'Not issued'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </>
      )}

      <aside className="sf-help">
        <strong>Questions about your account?</strong>
        <p>
          Contact the Finance office if a fee looks incorrect or a payment is
          missing. Have your student number and payment reference ready.
        </p>
      </aside>
      <ReceiptPreviewModal receipt={previewReceipt} onClose={() => setPreviewReceipt(null)} />
    </div>
  );
}
