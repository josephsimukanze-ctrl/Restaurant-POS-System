export const openPrint = (html) => {
  const w = window.open('', '_blank');
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
};

export const a4 = `
  @page{size:A4 portrait;margin:14mm}
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:"Segoe UI",Arial,sans-serif;font-size:11px;color:#1f2937}
  .hdr{display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:10px;border-bottom:3px solid #0d1b4b;margin-bottom:14px}
  .biz{font-size:19px;font-weight:900;color:#0d1b4b;letter-spacing:.3px}
  .biz-sub{font-size:10px;color:#6b7280;margin-top:3px}
  .rpt-label{font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#6b7280;margin-bottom:3px;text-align:right}
  .rpt-title{font-size:15px;font-weight:800;color:#0d1b4b;text-align:right}
  .printed{font-size:9px;color:#9ca3af;margin-top:3px;text-align:right}
  .stats{display:grid;gap:10px;margin-bottom:14px}
  .stat{border:1.5px solid #d1d5db;border-radius:6px;padding:8px 12px}
  .stat-lbl{font-size:9px;text-transform:uppercase;letter-spacing:1px;color:#6b7280;margin-bottom:3px}
  .stat-val{font-size:14px;font-weight:800}
  table{width:100%;border-collapse:collapse;font-size:10.5px}
  th{border:1px solid #d1d5db;padding:7px 10px;text-align:left;font-weight:700;font-size:10px;text-transform:uppercase;letter-spacing:.5px;background:#f3f4f6}
  td{border:1px solid #e5e7eb;padding:6px 10px}
  .tot td{font-weight:700;border-top:2px solid #0d1b4b;background:#f9fafb}
  .ft{margin-top:14px;display:flex;justify-content:space-between;font-size:9px;color:#9ca3af;border-top:1px solid #e5e7eb;padding-top:8px}
`;

export const header = (title, subtitle, dateLabel) => {
  const p = new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `
    <div class="hdr">
      <div><div class="biz">SIDAN Hub</div><div class="biz-sub">Lodge, Bar &amp; Restaurant</div></div>
      <div>
        <div class="rpt-label">${subtitle || 'Report'}</div>
        <div class="rpt-title">${title}</div>
        ${dateLabel ? `<div class="printed">${dateLabel}</div>` : ''}
        <div class="printed">Printed: ${p}</div>
      </div>
    </div>`;
};

export const footer = () => `<div class="ft"><span>SIDAN Hub — Confidential</span><span>Generated ${new Date().toLocaleString()}</span></div>`;
