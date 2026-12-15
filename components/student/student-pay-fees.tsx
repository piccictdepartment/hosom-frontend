'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { Building2, CheckCircle2, Smartphone, X } from 'lucide-react';
import { StudentModal } from '@/components/student/student-modal';
import { FileDrop } from '@/components/uploads/file-drop';
import {
  submitStudentFeePayment,
  type StudentFeeAccountRecord,
  type StudentPaymentMethod,
} from '@/lib/api';
import './student-pay-fees.css';

const money = (value: number | string) =>
  `MWK ${Number(value || 0).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** How each channel works. Account numbers are given by the Finance office, so they are not hard-coded here. */
export const PAYMENT_CHANNELS: {
  method: StudentPaymentMethod;
  label: string;
  short: string;
  icon: typeof Building2;
  tone: string;
  referenceLabel: string;
  referenceHint: string;
  steps: string[];
}[] = [
  {
    method: 'BANK_TRANSFER',
    label: 'Bank deposit / transfer',
    short: 'Bank',
    icon: Building2,
    tone: 'bank',
    referenceLabel: 'Deposit slip or transfer reference',
    referenceHint: 'Printed on the deposit slip or bank confirmation, e.g. FT2612345678',
    steps: [
      'Deposit or transfer to the HOSOM bank account given by the Finance office.',
      'Write your student number as the payment reference / narration.',
      'Keep the deposit slip or take a screenshot of the transfer confirmation.',
    ],
  },
  {
    method: 'AIRTEL_MONEY',
    label: 'Airtel Money',
    short: 'Airtel Money',
    icon: Smartphone,
    tone: 'airtel',
    referenceLabel: 'Airtel Money transaction ID',
    referenceHint: 'In the confirmation SMS, e.g. CI2612.1234.A56789',
    steps: [
      'Send the money to the HOSOM Airtel Money merchant / number given by the Finance office.',
      'Use your student number as the reference if asked.',
      'Screenshot the confirmation SMS or the success screen.',
    ],
  },
  {
    method: 'TNM_MPAMBA',
    label: 'TNM Mpamba',
    short: 'TNM Mpamba',
    icon: Smartphone,
    tone: 'mpamba',
    referenceLabel: 'Mpamba transaction ID',
    referenceHint: 'In the confirmation SMS, e.g. 8C61A2B3XY',
    steps: [
      'Send the money to the HOSOM TNM Mpamba agent / number given by the Finance office.',
      'Use your student number as the reference if asked.',
      'Screenshot the confirmation SMS or the success screen.',
    ],
  },
];

function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** What the student can still pay on an account: the balance less payments waiting for verification. */
export function payableOn(account: StudentFeeAccountRecord) {
  const pending = account.payments
    .filter((payment) => payment.status === 'PENDING')
    .reduce((sum, payment) => sum + Number(payment.amount), 0);
  return Math.max(0, Math.round((Number(account.balance) - pending) * 100) / 100);
}

export function PayFeesDialog({
  accounts,
  initialAccountId,
  studentNumber,
  onClose,
  onSubmitted,
}: {
  accounts: StudentFeeAccountRecord[];
  initialAccountId?: string;
  studentNumber: string;
  onClose: () => void;
  onSubmitted: () => Promise<void> | void;
}) {
  const payable = useMemo(() => accounts.filter((account) => payableOn(account) > 0 && account.status !== 'CLOSED'), [accounts]);
  const [accountId, setAccountId] = useState(initialAccountId && payable.some((a) => a.id === initialAccountId) ? initialAccountId : payable[0]?.id ?? '');
  const account = payable.find((row) => row.id === accountId);
  const max = account ? payableOn(account) : 0;
  const [method, setMethod] = useState<StudentPaymentMethod>('AIRTEL_MONEY');
  const [amount, setAmount] = useState(max ? max.toFixed(2) : '');
  const [reference, setReference] = useState('');
  const [paidOn, setPaidOn] = useState(today());
  const [notes, setNotes] = useState('');
  const [proof, setProof] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const channel = PAYMENT_CHANNELS.find((row) => row.method === method)!;

  function chooseAccount(id: string) {
    setAccountId(id);
    const next = payable.find((row) => row.id === id);
    setAmount(next ? payableOn(next).toFixed(2) : '');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    const value = Number(amount);
    if (!account) return setError('Choose the fee you are paying for.');
    if (!Number.isFinite(value) || value <= 0) return setError('Enter the amount you paid.');
    if (value > max) return setError(`The amount cannot be more than ${money(max)}, what you still owe on this fee.`);
    if (reference.trim().length < 3) return setError(`Enter the ${channel.referenceLabel.toLowerCase()}.`);
    if (!proof) return setError('Upload your proof of payment.');
    setSaving(true);
    try {
      await submitStudentFeePayment(account.id, {
        amount: value,
        method,
        reference: reference.trim(),
        paidAt: paidOn ? new Date(`${paidOn}T12:00:00`).toISOString() : undefined,
        notes: notes.trim() || undefined,
        proof,
      });
      setDone(true);
      await onSubmitted();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not submit your payment. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <StudentModal label="Pay fees" onClose={onClose} className="spf-dialog">
      <header className="spf-head">
        <div>
          <span className="eyebrow">FEES · PAY ONLINE</span>
          <h2>{done ? 'Payment submitted' : 'Pay fees'}</h2>
        </div>
        <button type="button" className="spf-close" aria-label="Close" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      {done ? (
        <div className="spf-done">
          <CheckCircle2 size={44} aria-hidden="true" />
          <h3>Thank you. Finance will verify your payment.</h3>
          <p>
            Your {money(amount)} {channel.label} payment for {account?.feeStructure.name ?? 'your fee'} is now <strong>awaiting verification</strong>.
            Your balance updates and a receipt is issued once Finance approves it. You&apos;ll get a notification either way.
          </p>
          <button type="button" className="spf-primary" onClick={onClose}>Done</button>
        </div>
      ) : !payable.length ? (
        <div className="spf-done">
          <CheckCircle2 size={44} aria-hidden="true" />
          <h3>Nothing to pay right now</h3>
          <p>Your fees are paid, or your payments are waiting for Finance to verify them.</p>
          <button type="button" className="spf-primary" onClick={onClose}>Close</button>
        </div>
      ) : (
        <form className="spf-form" onSubmit={submit}>
          <section>
            <h3><span>1</span> What are you paying for?</h3>
            <label className="spf-field">
              Fee
              <select value={accountId} onChange={(event) => chooseAccount(event.target.value)}>
                {payable.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.feeStructure.name} · {row.feeStructure.academicPeriod.name} · owing {money(payableOn(row))}
                  </option>
                ))}
              </select>
            </label>
          </section>

          <section>
            <h3><span>2</span> Mode of payment</h3>
            <div className="spf-methods" role="radiogroup" aria-label="Mode of payment">
              {PAYMENT_CHANNELS.map((row) => {
                const Icon = row.icon;
                return (
                  <button
                    key={row.method}
                    type="button"
                    role="radio"
                    aria-checked={method === row.method}
                    className={`spf-method tone-${row.tone}${method === row.method ? ' active' : ''}`}
                    onClick={() => setMethod(row.method)}
                  >
                    <Icon size={20} aria-hidden="true" />
                    <span>{row.label}</span>
                  </button>
                );
              })}
            </div>
            <div className={`spf-steps tone-${channel.tone}`}>
              <strong>How to pay by {channel.label}</strong>
              <ol>
                {channel.steps.map((step) => <li key={step}>{step}</li>)}
              </ol>
              <p>Your student number: <code>{studentNumber}</code></p>
            </div>
          </section>

          <section>
            <h3><span>3</span> Payment details</h3>
            <div className="spf-grid">
              <label className="spf-field">
                Amount paid (MWK)
                <input type="number" inputMode="decimal" min="1" step="0.01" max={max} value={amount} onChange={(event) => setAmount(event.target.value)} required />
                <small>
                  You owe {money(max)} on this fee.{' '}
                  {Number(amount) !== max && <button type="button" className="spf-link" onClick={() => setAmount(max.toFixed(2))}>Pay full amount</button>}
                </small>
              </label>
              <label className="spf-field">
                Date paid
                <input type="date" value={paidOn} max={today()} onChange={(event) => setPaidOn(event.target.value)} />
              </label>
            </div>
            <label className="spf-field">
              {channel.referenceLabel}
              <input value={reference} onChange={(event) => setReference(event.target.value)} placeholder={channel.referenceHint} maxLength={100} required />
            </label>
          </section>

          <section>
            <h3><span>4</span> Proof of payment</h3>
            <FileDrop
              label="Upload proof of payment"
              hint="Photo of the deposit slip, or a screenshot of the SMS / app confirmation · PDF, JPG or PNG"
              accept=".pdf,.jpg,.jpeg,.png,.webp"
              file={proof}
              onFile={setProof}
              maxBytes={10 * 1024 * 1024}
              disabled={saving}
            />
            <label className="spf-field">
              Note for Finance (optional)
              <textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={500} placeholder="e.g. Paid by my guardian from 0999 123 456" />
            </label>
          </section>

          {error && <p className="spf-error" role="alert">{error}</p>}

          <footer className="spf-foot">
            <p>Finance checks every payment against the bank or mobile-money statement before your balance changes.</p>
            <div>
              <button type="button" className="spf-secondary" onClick={onClose} disabled={saving}>Cancel</button>
              <button type="submit" className="spf-primary" disabled={saving}>
                {saving ? 'Submitting…' : `Submit ${amount && Number(amount) > 0 ? money(amount) : 'payment'}`}
              </button>
            </div>
          </footer>
        </form>
      )}
    </StudentModal>
  );
}
