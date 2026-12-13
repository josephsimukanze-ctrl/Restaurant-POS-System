/* -------------------------------------------------------------------------- */
/*                          HTML escape helper                                */
/* -------------------------------------------------------------------------- */

const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      case "'": return '&#39;';
      default: return ch;
    }
  });

const formatAmount = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  return `K${n.toLocaleString('en-ZM', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

/* -------------------------------------------------------------------------- */
/*                              openPrint                                     */
/* -------------------------------------------------------------------------- */

export const openPrint = (html) => {
  const w = window.open('', '_blank');
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
};

/* -------------------------------------------------------------------------- */
/*                              A4 base styles                                */
/* -------------------------------------------------------------------------- */

export const a4 = `
  @page{size:A4 portrait;margin:14mm}
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:"Segoe UI",Arial,sans-serif;font-size:11px;color:#1f2937}

  /* ─── Header ─────────────────────────────────────────────── */
  .hdr{
    display:grid;
    grid-template-columns:1.1fr 1.4fr 1.2fr;
    gap:16px;
    align-items:flex-start;
    padding-bottom:12px;
    border-bottom:3px solid #0d1b4b;
    margin-bottom:14px;
  }
  .biz{font-size:19px;font-weight:900;color:#0d1b4b;letter-spacing:.3px}
  .biz-sub{font-size:10px;color:#6b7280;margin-top:3px}

  .meta-block{display:flex;flex-direction:column;gap:6px}
  .meta-row{display:flex;flex-direction:column;gap:1px}
  .meta-label{
    font-size:8.5px;
    letter-spacing:1.5px;
    text-transform:uppercase;
    color:#6b7280;
    font-weight:700;
  }
  .meta-value{
    font-size:12px;
    font-weight:700;
    color:#0d1b4b;
    overflow-wrap:anywhere;
  }

  .rpt-block{text-align:right;display:flex;flex-direction:column;align-items:flex-end;gap:3px}
  .rpt-label{font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#6b7280}
  .rpt-title{font-size:15px;font-weight:800;color:#0d1b4b}
  .printed{font-size:9px;color:#9ca3af}

  .amount-badge{
    margin-top:6px;
    display:inline-flex;
    flex-direction:column;
    align-items:flex-end;
    padding:6px 12px;
    background:#0d1b4b;
    color:#fff;
    border-radius:8px;
  }
  .amount-badge .lbl{
    font-size:8.5px;
    letter-spacing:1.5px;
    text-transform:uppercase;
    opacity:.85;
    font-weight:700;
  }
  .amount-badge .val{
    font-size:18px;
    font-weight:900;
    letter-spacing:.2px;
  }

  /* ─── Stats / tables ─────────────────────────────────────── */
  .stats{display:grid;gap:10px;margin-bottom:14px}
  .stat{border:1.5px solid #d1d5db;border-radius:6px;padding:8px 12px}
  .stat-lbl{font-size:9px;text-transform:uppercase;letter-spacing:1px;color:#6b7280;margin-bottom:3px}
  .stat-val{font-size:14px;font-weight:800}

  table{width:100%;border-collapse:collapse;font-size:10.5px}
  th{border:1px solid #d1d5db;padding:7px 10px;text-align:left;font-weight:700;font-size:10px;text-transform:uppercase;letter-spacing:.5px;background:#f3f4f6}
  td{border:1px solid #e5e7eb;padding:6px 10px}
  .tot td{font-weight:700;border-top:2px solid #0d1b4b;background:#f9fafb}

  /* ─── Footer ─────────────────────────────────────────────── */
  .ft{
    margin-top:14px;
    padding-top:8px;
    border-top:1px solid #e5e7eb;
    display:flex;
    justify-content:space-between;
    gap:12px;
    font-size:9px;
    color:#9ca3af;
  }
  .ft-left{display:flex;flex-direction:column;gap:2px}
  .ft-left .ft-line{display:flex;gap:6px}
  .ft-left .ft-k{font-weight:700;color:#6b7280}
  .ft-right{text-align:right;display:flex;flex-direction:column;gap:2px}
  .ft-amount{font-size:12px;font-weight:900;color:#0d1b4b}

  @media print{
    .hdr{break-inside:avoid}
    .ft{break-inside:avoid}
  }
`;

/* -------------------------------------------------------------------------- */
/*                                header()                                    */
/* -------------------------------------------------------------------------- */

/**
 * Build the report header.
 *
 * New signature:
 *   header(title, subtitle, options)
 *
 * options = {
 *   buyer?:      string   // customer / guest name
 *   waiter?:     string   // waiter / cashier / server name
 *   amount?:     number   // total due
 *   amountLabel?:string   // defaults to "Total Due"
 *   dateLabel?:  string   // overrides printed date
 *   note?:       string   // small note under amount (e.g. "Paid: K300 · Balance: K150")
 * }
 *
 * Backwards compatible: if the third argument is a string, it's treated as
 * the dateLabel (old signature: header(title, subtitle, dateLabel)).
 */
export const header = (title, subtitle, options = {}) => {
  // Normalise the third argument (string = old API)
  const opts =
    typeof options === 'string'
      ? { dateLabel: options }
      : options || {};

  const {
    buyer,
    waiter,
    amount,
    amountLabel = 'Total Due',
    dateLabel,
    note,
  } = opts;

  const printedAt = new Date().toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const hasMeta = Boolean(buyer || waiter);

  const metaBlock = hasMeta
    ? `<div class="meta-block">
        ${
          buyer
            ? `<div class="meta-row">
                 <span class="meta-label">Buyer / Customer</span>
                 <span class="meta-value">${escapeHtml(buyer)}</span>
               </div>`
            : ''
        }
        ${
          waiter
            ? `<div class="meta-row">
                 <span class="meta-label">Served By / Waiter</span>
                 <span class="meta-value">${escapeHtml(waiter)}</span>
               </div>`
            : ''
        }
      </div>`
    : `<div class="meta-block"></div>`;

  const amountText =
    amount !== undefined && amount !== null && amount !== ''
      ? formatAmount(amount)
      : '';

  return `
    <div class="hdr">
      <div>
        <div class="biz">SIDAN Hub</div>
        <div class="biz-sub">Lodge, Bar &amp; Restaurant</div>
      </div>

      ${metaBlock}

      <div class="rpt-block">
        <div class="rpt-label">${escapeHtml(subtitle || 'Report')}</div>
        <div class="rpt-title">${escapeHtml(title)}</div>
        ${
          dateLabel
            ? `<div class="printed">${escapeHtml(dateLabel)}</div>`
            : ''
        }
        <div class="printed">Printed: ${printedAt}</div>

        ${
          amountText
            ? `<div class="amount-badge">
                 <span class="lbl">${escapeHtml(amountLabel)}</span>
                 <span class="val">${amountText}</span>
               </div>`
            : ''
        }
        ${
          note
            ? `<div class="printed">${escapeHtml(note)}</div>`
            : ''
        }
      </div>
    </div>`;
};

/* -------------------------------------------------------------------------- */
/*                                footer()                                    */
/* -------------------------------------------------------------------------- */

/**
 * Build the report footer.
 *
 * New signature:
 *   footer(options)
 *
 * options = {
 *   buyer?:   string
 *   waiter?:  string
 *   amount?:  number
 *   amountLabel?: string
 * }
 */
export const footer = (options = {}) => {
  const opts = typeof options === 'object' && options ? options : {};
  const { buyer, waiter, amount, amountLabel = 'Total Due' } = opts;

  const hasMeta = Boolean(buyer || waiter || amount != null);
  const amountText =
    amount !== undefined && amount !== null && amount !== ''
      ? formatAmount(amount)
      : '';

  const leftLines = [
    buyer
      ? `<div class="ft-line">
           <span class="ft-k">Buyer:</span>
           <span>${escapeHtml(buyer)}</span>
         </div>`
      : '',
    waiter
      ? `<div class="ft-line">
           <span class="ft-k">Served by:</span>
           <span>${escapeHtml(waiter)}</span>
         </div>`
      : '',
    `<div class="ft-line">
       <span class="ft-k">Issued:</span>
       <span>${new Date().toLocaleString()}</span>
     </div>`,
  ]
    .filter(Boolean)
    .join('');

  return `
    <div class="ft">
      <div class="ft-left">
        <div class="ft-line"><span class="ft-k">SIDAN Hub</span> — Confidential</div>
        ${hasMeta ? leftLines : `<div class="ft-line">Generated ${new Date().toLocaleString()}</div>`}
      </div>
      <div class="ft-right">
        ${amountText
          ? `<span class="ft-k">${escapeHtml(amountLabel)}</span>
             <span class="ft-amount">${amountText}</span>`
          : ''}
      </div>
    </div>`;
};