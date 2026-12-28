'use client';

import { Download, Printer, X } from 'lucide-react';
import {
  downloadReceiptHtml,
  openPrintableReceipt,
  type PrintableReceiptInput,
} from '@/lib/receipt-print';

export function ReceiptPreviewModal({
  receipt,
  onClose,
}: {
  receipt: PrintableReceiptInput | null;
  onClose: () => void;
}) {
  if (!receipt) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Receipt ${receipt.receiptNumber}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        backgroundColor: 'rgba(15, 23, 42, 0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        overflowY: 'auto',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '48rem',
          maxHeight: '92vh',
          overflowY: 'auto',
          backgroundColor: '#ffffff',
          borderRadius: '0.85rem',
          border: '1px solid #dbe4ef',
          boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.3)',
          padding: '1.5rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexWrap: 'wrap',
          }}
        >
          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              color: '#64748b',
            }}
          >
            Receipt Preview
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="connected-secondary"
              onClick={() => downloadReceiptHtml(receipt)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <Download size={14} aria-hidden="true" /> Download
            </button>
            <button
              type="button"
              className="connected-primary"
              onClick={() => openPrintableReceipt({ ...receipt, autoPrint: true })}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <Printer size={14} aria-hidden="true" /> Print / Save as PDF
            </button>
            <button
              type="button"
              aria-label="Close receipt preview"
              onClick={onClose}
              style={{
                width: '2rem',
                height: '2rem',
                borderRadius: '9999px',
                border: '1px solid #e2e8f0',
                backgroundColor: '#f8fafc',
                color: '#475569',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          style={{
            border: '1px solid #dbe4ef',
            borderRadius: '0.5rem',
            padding: '1.5rem',
            backgroundColor: '#ffffff',
            color: '#142d47',
          }}
        >
          <header
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1.25rem',
              paddingBottom: '0.9rem',
              borderBottom: '5px solid #00a8e8',
              flexWrap: 'wrap',
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/picc-receipt-logo.jpg"
              alt="PICC Logo"
              style={{
                width: '96px',
                height: '96px',
                objectFit: 'contain',
                flexShrink: 0,
              }}
            />
            <div
              style={{
                textAlign: 'right',
                fontFamily: 'Georgia, "Times New Roman", serif',
                fontSize: '0.84rem',
                lineHeight: 1.48,
                color: '#1d3247',
                marginLeft: 'auto',
              }}
            >
              <div>Camp of God Cathedral, Area 49</div>
              <div>Along Kaunda Road</div>
              <div>Next to Best Oil Filling Station</div>
              <div>Post Office Box 31841, Lilongwe 3, Malawi</div>
              <div>Telephone: +265 884 748 498</div>
              <div>
                Email:{' '}
                <span style={{ color: '#0b4fd6', textDecoration: 'underline' }}>
                  info@piccworldwide.org
                </span>
              </div>
              <div>Website: www.piccworldwide.org</div>
            </div>
          </header>

          <section
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '1rem',
              margin: '1.25rem 0 1rem',
              paddingBottom: '0.85rem',
              borderBottom: '1px solid #e2e8f0',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <p
                style={{
                  margin: '0 0 0.25rem',
                  fontSize: '0.65rem',
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: '#0284c7',
                }}
              >
                Hope School of Ministry (HOSOM)
              </p>
              <h2
                style={{
                  margin: 0,
                  fontSize: '1.15rem',
                  fontWeight: 700,
                  color: '#0f2a4a',
                }}
              >
                {receipt.subtitle || 'Official Fee Payment Receipt'}
              </h2>
            </div>

            <div style={{ textAlign: 'right' }}>
              <span
                style={{
                  display: 'block',
                  fontSize: '0.62rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                  color: '#64748b',
                  marginBottom: '0.2rem',
                }}
              >
                Receipt Number
              </span>
              <span
                style={{
                  display: 'inline-block',
                  fontSize: '0.9rem',
                  fontWeight: 700,
                  color: '#0f2a4a',
                  backgroundColor: '#f0f9ff',
                  border: '1px solid #bae6fd',
                  padding: '0.3rem 0.65rem',
                  borderRadius: '0.35rem',
                }}
              >
                {receipt.receiptNumber}
              </span>
              {receipt.status && (
                <div>
                  <span
                    style={{
                      display: 'inline-block',
                      marginTop: '0.35rem',
                      padding: '0.2rem 0.55rem',
                      borderRadius: '999px',
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      letterSpacing: '0.05em',
                      textTransform: 'uppercase',
                      color: '#15803d',
                      backgroundColor: '#dcfce7',
                    }}
                  >
                    {receipt.status}
                  </span>
                </div>
              )}
            </div>
          </section>

          <section
            style={{
              border: '1px solid #e2e8f0',
              borderRadius: '0.4rem',
              overflow: 'hidden',
            }}
          >
            {receipt.rows.map((row, index) => (
              <div
                key={row.label}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  gap: '1rem',
                  padding: '0.6rem 0.85rem',
                  borderBottom: index === receipt.rows.length - 1 ? 0 : '1px solid #edf2f7',
                  backgroundColor: index % 2 === 1 ? '#f8fafc' : '#ffffff',
                  fontSize: '0.84rem',
                }}
              >
                <span style={{ fontWeight: 700, color: '#334155' }}>{row.label}</span>
                <span style={{ color: '#0f172a', textAlign: 'right' }}>
                  {row.value || 'Not provided'}
                </span>
              </div>
            ))}
          </section>

          <section
            style={{
              marginTop: '1rem',
              padding: '0.95rem 1.1rem',
              borderRadius: '0.4rem',
              border: '1px solid #bae6fd',
              backgroundColor: '#f0f9ff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1rem',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <span
                style={{
                  display: 'block',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                  color: '#0369a1',
                  marginBottom: '0.2rem',
                }}
              >
                {receipt.amountLabel || 'Amount Received'}
              </span>
              <strong style={{ fontSize: '1.35rem', color: '#0f2a4a' }}>
                {receipt.amountValue}
              </strong>
            </div>

            {receipt.outstandingBalance && (
              <div style={{ textAlign: 'right' }}>
                <span
                  style={{
                    display: 'block',
                    fontSize: '0.68rem',
                    color: '#475569',
                    marginBottom: '0.15rem',
                  }}
                >
                  Outstanding balance
                </span>
                <strong style={{ fontSize: '0.95rem', color: '#0f2a4a' }}>
                  {receipt.outstandingBalance}
                </strong>
              </div>
            )}
          </section>

          <footer
            style={{
              marginTop: '1.25rem',
              paddingTop: '0.85rem',
              borderTop: '1px dashed #cbd5e1',
              textAlign: 'center',
              color: '#64748b',
              fontSize: '0.72rem',
              lineHeight: 1.5,
            }}
          >
            This receipt confirms that the payment above was officially recorded in the PICC – HOSOM fee management system.
          </footer>
        </div>
      </div>
    </div>
  );
}
