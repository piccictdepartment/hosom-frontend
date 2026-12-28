export interface PrintableReceiptRow {
  label: string;
  value: string | number | null | undefined;
}

export interface PrintableReceiptInput {
  receiptNumber: string;
  subtitle?: string;
  amountLabel?: string;
  amountValue: string;
  status?: string | null;
  outstandingBalance?: string | null;
  rows: PrintableReceiptRow[];
  autoPrint?: boolean;
}

function escapeReceiptHtml(value: string | number | null | undefined) {
  return String(value ?? '—')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

let cachedLogoDataUrl: string | null = null;

if (typeof window !== 'undefined') {
  void fetch(`${window.location.origin}/images/picc-receipt-logo.jpg`)
    .then((response) => (response.ok ? response.blob() : null))
    .then((blob) => {
      if (!blob) return;
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          cachedLogoDataUrl = reader.result;
        }
      };
      reader.readAsDataURL(blob);
    })
    .catch(() => {});
}

export function buildReceiptHtml(input: PrintableReceiptInput, options?: { autoPrint?: boolean }) {
  const logoUrl = cachedLogoDataUrl || `${window.location.origin}/images/picc-receipt-logo.jpg`;
  const rowsHtml = input.rows
    .map(
      (row) => `
        <div class="detail-row">
          <span class="detail-label">${escapeReceiptHtml(row.label)}</span>
          <span class="detail-value">${escapeReceiptHtml(row.value || 'Not provided')}</span>
        </div>`,
    )
    .join('');

  const statusHtml = input.status
    ? `<span class="status-badge">${escapeReceiptHtml(input.status)}</span>`
    : '';

  const balanceHtml = input.outstandingBalance
    ? `
      <div class="summary-meta">
        <span>Outstanding balance</span>
        <strong>${escapeReceiptHtml(input.outstandingBalance)}</strong>
      </div>`
    : '';

  const shouldAutoPrint = options?.autoPrint ?? input.autoPrint !== false;
  const autoPrintScript = shouldAutoPrint
    ? `
      <script>
        window.addEventListener('load', function () {
          var img = document.querySelector('.letterhead-logo');
          var triggerPrint = function () { window.setTimeout(function () { window.print(); }, 100); };
          if (img && typeof img.decode === 'function') {
            img.decode().then(triggerPrint).catch(triggerPrint);
          } else {
            triggerPrint();
          }
        });
      </script>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Receipt ${escapeReceiptHtml(input.receiptNumber)}</title>
    <style>
      * { box-sizing: border-box; }
      body {
        margin: 0;
        padding: 28px 18px;
        background: #f1f5f9;
        color: #142d47;
        font-family: Arial, Helvetica, sans-serif;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .sheet {
        max-width: 740px;
        margin: 0 auto;
        background: #ffffff;
        border: 1px solid #dbe4ef;
        border-radius: 6px;
        padding: 32px 36px 28px;
        box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08);
      }
      .letterhead {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 24px;
        padding-bottom: 14px;
        border-bottom: 5px solid #00a8e8;
      }
      .letterhead-logo {
        width: 108px;
        height: 108px;
        object-fit: contain;
        flex: 0 0 auto;
      }
      .letterhead-address {
        text-align: right;
        font-family: Georgia, "Times New Roman", serif;
        font-size: 13.5px;
        line-height: 1.48;
        color: #1d3247;
      }
      .letterhead-address .email {
        color: #0b4fd6;
        text-decoration: underline;
      }
      .receipt-banner {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 16px;
        margin: 22px 0 18px;
        padding-bottom: 14px;
        border-bottom: 1px solid #e2e8f0;
      }
      .receipt-eyebrow {
        margin: 0 0 4px;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: #0284c7;
      }
      .receipt-title {
        margin: 0;
        font-size: 20px;
        font-weight: 700;
        color: #0f2a4a;
      }
      .receipt-number-box {
        text-align: right;
      }
      .receipt-number-label {
        display: block;
        font-size: 10px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: #64748b;
        margin-bottom: 3px;
      }
      .receipt-number {
        display: inline-block;
        font-size: 15px;
        font-weight: 700;
        color: #0f2a4a;
        background: #f0f9ff;
        border: 1px solid #bae6fd;
        padding: 5px 10px;
        border-radius: 5px;
      }
      .status-badge {
        display: inline-block;
        margin-top: 6px;
        padding: 3px 9px;
        border-radius: 999px;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        color: #15803d;
        background: #dcfce7;
      }
      .details {
        border: 1px solid #e2e8f0;
        border-radius: 6px;
        overflow: hidden;
      }
      .detail-row {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 20px;
        padding: 10px 14px;
        border-bottom: 1px solid #edf2f7;
        font-size: 13.5px;
      }
      .detail-row:last-child {
        border-bottom: 0;
      }
      .detail-row:nth-child(even) {
        background: #f8fafc;
      }
      .detail-label {
        font-weight: 700;
        color: #334155;
      }
      .detail-value {
        color: #0f172a;
        text-align: right;
      }
      .amount-summary {
        margin-top: 18px;
        padding: 16px 18px;
        border-radius: 6px;
        border: 1px solid #bae6fd;
        background: #f0f9ff;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
      }
      .amount-main span {
        display: block;
        font-size: 11px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: #0369a1;
        margin-bottom: 3px;
      }
      .amount-main strong {
        font-size: 23px;
        color: #0f2a4a;
      }
      .summary-meta {
        text-align: right;
      }
      .summary-meta span {
        display: block;
        font-size: 11px;
        color: #475569;
        margin-bottom: 2px;
      }
      .summary-meta strong {
        font-size: 15px;
        color: #0f2a4a;
      }
      .receipt-footer {
        margin-top: 24px;
        padding-top: 14px;
        border-top: 1px dashed #cbd5e1;
        text-align: center;
        color: #64748b;
        font-size: 11.5px;
        line-height: 1.5;
      }
      .toolbar {
        max-width: 740px;
        margin: 16px auto 0;
        display: flex;
        justify-content: flex-end;
        gap: 10px;
      }
      .toolbar button {
        padding: 10px 18px;
        border: 0;
        border-radius: 6px;
        background: #0f2a4a;
        color: #ffffff;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
      }
      .toolbar button.secondary {
        background: #ffffff;
        color: #0f2a4a;
        border: 1px solid #cbd5e1;
      }
      @media print {
        body {
          background: #ffffff;
          padding: 0;
        }
        .sheet {
          border: 0;
          border-radius: 0;
          box-shadow: none;
          padding: 12px 16px;
          max-width: 100%;
        }
        .toolbar {
          display: none;
        }
      }
    </style>
  </head>
  <body>
    <div class="sheet">
      <header class="letterhead">
        <img class="letterhead-logo" src="${escapeReceiptHtml(logoUrl)}" alt="PICC Logo" />
        <div class="letterhead-address">
          <div>Camp of God Cathedral, Area 49</div>
          <div>Along Kaunda Road</div>
          <div>Next to Best Oil Filling Station</div>
          <div>Post Office Box 31841, Lilongwe 3, Malawi</div>
          <div>Telephone: +265 884 748 498</div>
          <div>Email: <span class="email">info@piccworldwide.org</span></div>
          <div>Website: www.piccworldwide.org</div>
        </div>
      </header>

      <section class="receipt-banner">
        <div>
          <p class="receipt-eyebrow">Hope School of Ministry (HOSOM)</p>
          <h1 class="receipt-title">${escapeReceiptHtml(input.subtitle || 'Official Fee Payment Receipt')}</h1>
        </div>
        <div class="receipt-number-box">
          <span class="receipt-number-label">Receipt Number</span>
          <span class="receipt-number">${escapeReceiptHtml(input.receiptNumber)}</span>
          ${statusHtml ? `<div>${statusHtml}</div>` : ''}
        </div>
      </section>

      <section class="details">
        ${rowsHtml}
      </section>

      <section class="amount-summary">
        <div class="amount-main">
          <span>${escapeReceiptHtml(input.amountLabel || 'Amount Received')}</span>
          <strong>${escapeReceiptHtml(input.amountValue)}</strong>
        </div>
        ${balanceHtml}
      </section>

      <footer class="receipt-footer">
        This receipt confirms that the payment above was officially recorded in the PICC – HOSOM fee management system.
      </footer>
    </div>

    <div class="toolbar">
      <button type="button" class="secondary" onclick="window.close()">Close</button>
      <button type="button" onclick="window.print()">Print / Save as PDF</button>
    </div>
    ${autoPrintScript}
  </body>
</html>`;
}

export function openPrintableReceipt(input: PrintableReceiptInput) {
  const receiptWindow = window.open('', '_blank', 'width=840,height=780');

  if (!receiptWindow) {
    window.alert('Please allow pop-ups to view, print, or download this receipt.');
    return;
  }

  receiptWindow.document.open();
  receiptWindow.document.write(buildReceiptHtml(input));
  receiptWindow.document.close();
}

export function downloadReceiptHtml(input: PrintableReceiptInput) {
  const html = buildReceiptHtml(input, { autoPrint: false });
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `receipt-${input.receiptNumber.replace(/[^a-zA-Z0-9_-]+/g, '_')}.html`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
