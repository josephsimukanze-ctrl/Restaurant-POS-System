const net  = require('net');
const fs   = require('fs');
const os   = require('os');
const path = require('path');
const { execSync } = require('child_process');

const ESC = '\x1B';
const GS  = '\x1D';

const CMD = {
  INIT:          ESC + '@',
  ALIGN_LEFT:    ESC + '\x61\x00',
  ALIGN_CENTER:  ESC + '\x61\x01',
  ALIGN_RIGHT:   ESC + '\x61\x02',
  BOLD_ON:       ESC + '\x45\x01',
  BOLD_OFF:      ESC + '\x45\x00',
  DBL_HEIGHT:    ESC + '\x21\x10',  // double height only
  DBL_BOTH:      ESC + '\x21\x30',  // double width + double height
  NORMAL:        ESC + '\x21\x00',  // normal size
  CUT:           GS  + 'V\x41\x05',
  FEED:          ESC + 'd\x03',
};

const LINE   = '================================\n';
const LINE2  = '--------------------------------\n';
const WIDTH  = 32;

// Strip non-ASCII characters (Amharic/Ethiopic) — keep only the English part
// e.g. "Kitfo / ክትፎ" → "Kitfo"
function cleanName(name) {
  if (!name) return '?';
  // Take text before "/" if bilingual
  const parts = name.split('/');
  const english = parts[0].trim();
  // Remove any remaining non-ASCII
  return english.replace(/[^\x00-\x7F]/g, '').trim() || name.replace(/[^\x00-\x7F]/g, '').trim() || '?';
}

function pad(left, right, width) {
  const space = width - left.length - right.length;
  return left + ' '.repeat(Math.max(1, space)) + right + '\n';
}

function center(text, width) {
  const p = Math.max(0, Math.floor((width - text.length) / 2));
  return ' '.repeat(p) + text + '\n';
}

// Formatted date+time for receipt headers: "04 Jul 2026 13:05".
// Manual formatting instead of toLocaleString so the day-month-year order and
// spacing stay stable across Node/system locales — thermal receipts can't
// afford surprise commas or reordering.
const _MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmtDT(input) {
  const d = input instanceof Date ? input : new Date(input);
  if (isNaN(d.getTime())) return '';
  const day  = String(d.getDate()).padStart(2, '0');
  const mon  = _MONTHS[d.getMonth()];
  const yr   = d.getFullYear();
  const hh   = String(d.getHours()).padStart(2, '0');
  const mm   = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${mon} ${yr} ${hh}:${mm}`;
}

function buildKitchenTicket({ order, items, waiterName, tableName, companyName, address, phone, tagline, location, addOn }) {
  const baseLabel = location === 'bar' ? 'BAR ORDER' : 'KITCHEN ORDER';
  const locLabel  = addOn ? `*** ${baseLabel} — ADD-ON ***` : `*** ${baseLabel} ***`;
  const company  = cleanName(companyName) || 'SIDAN HUB';
  let t = '';

  // Init
  t += CMD.INIT;

  // Company name — size adapts to length
  t += CMD.ALIGN_CENTER;
  t += CMD.BOLD_ON;
  if (company.length <= 16) {
    t += CMD.DBL_BOTH   + company + '\n' + CMD.NORMAL;
  } else if (company.length <= 32) {
    t += CMD.DBL_HEIGHT + company + '\n' + CMD.NORMAL;
  } else {
    t += company + '\n';
  }
  t += CMD.BOLD_OFF;

  // Tagline directly under company name (bold), then address/phone
  t += CMD.ALIGN_CENTER;
  if (tagline) { t += CMD.BOLD_ON + cleanName(tagline) + '\n' + CMD.BOLD_OFF; }
  if (address) t += cleanName(address) + '\n';
  if (phone)   t += cleanName(phone)   + '\n';

  t += LINE;

  // Location label
  t += CMD.ALIGN_CENTER;
  t += CMD.BOLD_ON;
  t += locLabel + '\n';
  t += CMD.BOLD_OFF;
  t += LINE;

  // Order number — BIGGEST element on the ticket
  t += CMD.ALIGN_CENTER;
  t += CMD.BOLD_ON + CMD.DBL_BOTH;
  t += order.order_number + '\n';
  t += CMD.NORMAL + CMD.BOLD_OFF;

  t += '\n';
  t += CMD.ALIGN_LEFT;
  t += pad('Table :', tableName || 'Take Away', WIDTH);
  t += pad('Waiter:', waiterName || '—',        WIDTH);
  t += pad('Date  :', fmtDT(new Date()),        WIDTH);
  t += LINE;

  // Items — double height for readability
  t += CMD.ALIGN_LEFT;
  for (const item of items) {
    const qty  = item.qty + 'x';
    const name = cleanName(item.item_name || item.name);

    t += CMD.BOLD_ON + CMD.DBL_HEIGHT;
    t += pad(qty, name, WIDTH);
    t += CMD.NORMAL + CMD.BOLD_OFF;

    if (item.modifier_summary) {
      const mod = cleanName(item.modifier_summary);
      if (mod) t += '   >> ' + mod + '\n';
    }
    if (item.notes) {
      const note = cleanName(item.notes);
      if (note) t += '   ** ' + note + '\n';
    }
    t += LINE2;
  }

  // Order notes
  if (order.notes) {
    const note = cleanName(order.notes);
    if (note) {
      t += CMD.BOLD_ON;
      t += 'NOTE: ' + note + '\n';
      t += CMD.BOLD_OFF;
      t += LINE;
    }
  }

  t += '\n\n';
  t += CMD.CUT;
  return t;
}

function buildBarTicket(args) {
  return buildKitchenTicket({ ...args, location: 'bar' });
}

function buildCustomerBill({ order, items, tableName, companyName, address, phone, tagline, tendered, change, paymentLines }) {
  const company = cleanName(companyName) || 'SIDAN HUB';
  let t = '';

  t += CMD.INIT;

  // Company header — size adapts to name length
  t += CMD.ALIGN_CENTER;
  t += CMD.BOLD_ON;
  if (company.length <= 16) {
    t += CMD.DBL_BOTH   + company + '\n' + CMD.NORMAL;
  } else if (company.length <= 32) {
    t += CMD.DBL_HEIGHT + company + '\n' + CMD.NORMAL;
  } else {
    t += company + '\n';
  }
  t += CMD.BOLD_OFF;

  t += CMD.ALIGN_CENTER;
  if (tagline) { t += CMD.BOLD_ON + cleanName(tagline) + '\n' + CMD.BOLD_OFF; }
  if (address) t += cleanName(address) + '\n';
  if (phone)   t += cleanName(phone)   + '\n';

  t += LINE;

  t += CMD.ALIGN_CENTER;
  t += CMD.BOLD_ON;
  t += 'BILL\n';
  t += CMD.BOLD_OFF;
  t += LINE;

  // Order info
  t += CMD.ALIGN_LEFT;
  t += pad('Order :', order.order_number, WIDTH);
  t += pad('Table :', tableName || 'Take Away', WIDTH);
  t += pad('Date  :', fmtDT(new Date(order.created_at + 'Z')), WIDTH);
  t += LINE;

  // Items
  for (const item of items) {
    const name = cleanName(item.item_name || item.name);
    t += pad(item.qty + 'x ' + name, fmt(item.line_total), WIDTH);
    if (item.modifier_summary) {
      const mod = cleanName(item.modifier_summary);
      if (mod) t += '   ' + mod + '\n';
    }
  }

  t += LINE;

  // Total (big)
  t += CMD.BOLD_ON + CMD.DBL_HEIGHT;
  t += pad('TOTAL', fmt(order.total_amount || 0), WIDTH);
  t += CMD.NORMAL + CMD.BOLD_OFF;

  // Split payment lines, if any (one row per method+amount)
  if (Array.isArray(paymentLines) && paymentLines.length > 0) {
    for (const line of paymentLines) {
      t += pad(`Paid (${line.method})`, fmt(line.amount), WIDTH);
    }
  }
  if (tendered !== undefined) {
    if (!Array.isArray(paymentLines) || paymentLines.length === 0) {
      t += pad('Tendered', fmt(tendered), WIDTH);
    }
    t += CMD.BOLD_ON;
    t += pad('Change', fmt(change || 0), WIDTH);
    t += CMD.BOLD_OFF;
  }

  t += LINE;
  t += CMD.ALIGN_CENTER;
  t += 'Thank you for dining with us!\n';
  t += '\n\n';
  t += CMD.CUT;
  return t;
}

function fmt(amount) {
  return '$' + parseFloat(amount || 0).toFixed(2);
}

function buildCheckoutReceipt({ booking, totals, companyName, address, phone, tagline }) {
  const company = cleanName(companyName) || 'SIDAN HUB';
  let t = '';

  t += CMD.INIT;

  // Company header — size adapts to name length
  t += CMD.ALIGN_CENTER;
  t += CMD.BOLD_ON;
  if (company.length <= 16) {
    t += CMD.DBL_BOTH   + company + '\n' + CMD.NORMAL;
  } else if (company.length <= 32) {
    t += CMD.DBL_HEIGHT + company + '\n' + CMD.NORMAL;
  } else {
    t += company + '\n';
  }
  t += CMD.BOLD_OFF;

  t += CMD.ALIGN_CENTER;
  if (tagline) { t += CMD.BOLD_ON + cleanName(tagline) + '\n' + CMD.BOLD_OFF; }
  if (address) t += cleanName(address) + '\n';
  if (phone)   t += cleanName(phone)   + '\n';

  t += LINE;

  // Title
  t += CMD.ALIGN_CENTER;
  t += CMD.BOLD_ON;
  t += 'CHECKOUT RECEIPT\n';
  t += CMD.BOLD_OFF;
  t += LINE;

  // Guest info
  t += CMD.ALIGN_LEFT;
  t += pad('Guest :', cleanName(booking.guest_name), WIDTH);
  t += pad('Room  :', 'Room ' + booking.room_number, WIDTH);
  t += pad('In    :', booking.check_in_date,          WIDTH);
  t += pad('Out   :', booking.check_out_date,         WIDTH);
  t += pad('Nights:', String(booking.num_nights),     WIDTH);
  t += pad('Date  :', fmtDT(new Date()),              WIDTH);
  t += LINE;

  // Charges
  t += pad('Room Charge',   fmt(totals.room_charge), WIDTH);
  if (totals.food_total > 0) t += pad('Food & Bev', fmt(totals.food_total), WIDTH);
  if (totals.bar_total  > 0) t += pad('Bar',        fmt(totals.bar_total),  WIDTH);
  t += LINE;

  // Total (big)
  t += CMD.BOLD_ON + CMD.DBL_HEIGHT;
  t += pad('TOTAL', fmt(totals.grand_total), WIDTH);
  t += CMD.NORMAL + CMD.BOLD_OFF;

  t += pad('Paid',    fmt(totals.total_paid), WIDTH);

  const balance = parseFloat(totals.balance || 0);
  if (balance > 0) {
    t += CMD.BOLD_ON;
    t += pad('BALANCE', fmt(balance), WIDTH);
    t += CMD.BOLD_OFF;
  }

  t += LINE;
  t += CMD.ALIGN_CENTER;
  t += 'Thank you for your stay!\n';
  t += '\n\n';
  t += CMD.CUT;
  return t;
}

function buildCheckInReceipt({ booking, amountPaid, paymentMethod, companyName, address, phone, tagline }) {
  const company = cleanName(companyName) || 'SIDAN HUB';
  const charge  = parseFloat(booking.room_charge || 0);
  const paid    = parseFloat(amountPaid || 0);
  const balance = Math.max(0, charge - paid);
  let t = '';

  t += CMD.INIT;

  // Header
  t += CMD.ALIGN_CENTER + CMD.BOLD_ON;
  if (company.length <= 16)      t += CMD.DBL_BOTH   + company + '\n' + CMD.NORMAL;
  else if (company.length <= 32) t += CMD.DBL_HEIGHT + company + '\n' + CMD.NORMAL;
  else                           t += company + '\n';
  t += CMD.BOLD_OFF;
  if (tagline) t += CMD.BOLD_ON + cleanName(tagline) + '\n' + CMD.BOLD_OFF;
  if (address) t += cleanName(address) + '\n';
  if (phone)   t += cleanName(phone)   + '\n';

  t += LINE;
  t += CMD.ALIGN_CENTER + CMD.BOLD_ON;
  t += 'CHECK-IN RECEIPT\n';
  t += CMD.BOLD_OFF;
  t += LINE;

  // Booking number — large
  t += CMD.ALIGN_CENTER + CMD.BOLD_ON + CMD.DBL_HEIGHT;
  t += booking.booking_number + '\n';
  t += CMD.NORMAL + CMD.BOLD_OFF;
  t += '\n';

  // Guest info
  t += CMD.ALIGN_LEFT;
  t += pad('Guest :', cleanName(booking.guest_name),        WIDTH);
  if (booking.guest_phone) t += pad('Phone :', cleanName(booking.guest_phone), WIDTH);
  t += pad('Room  :', 'Room ' + booking.room_number,        WIDTH);
  t += pad('In    :', booking.check_in_date,                WIDTH);
  t += pad('Out   :', booking.check_out_date,               WIDTH);
  t += pad('Nights:', String(booking.num_nights),           WIDTH);
  t += pad('Rate  :', fmt(booking.rate_per_night),          WIDTH);
  t += LINE;

  // Charges
  t += CMD.BOLD_ON + CMD.DBL_HEIGHT;
  t += pad('ROOM TOTAL', fmt(charge), WIDTH);
  t += CMD.NORMAL + CMD.BOLD_OFF;

  if (paid > 0) {
    t += pad('Paid (' + (paymentMethod || 'Cash') + ')', fmt(paid), WIDTH);
    if (balance > 0) {
      t += CMD.BOLD_ON;
      t += pad('BALANCE', fmt(balance), WIDTH);
      t += CMD.BOLD_OFF;
    } else {
      t += pad('Balance', fmt(0), WIDTH);
    }
  }

  t += LINE;
  t += CMD.ALIGN_CENTER;
  t += 'Welcome — Enjoy your stay!\n';
  t += fmtDT(new Date()) + '\n';
  t += '\n\n';
  t += CMD.CUT;
  return t;
}

function buildZReport({ date, cashier, orders, payments, summary, companyName, address, phone, tagline }) {
  const company = cleanName(companyName) || 'SIDAN HUB';
  const fmtDate = new Date(date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const printedAt = new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const fmtTime = (d) => new Date(d + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  let t = '';
  t += CMD.INIT;

  // Header
  t += CMD.ALIGN_CENTER + CMD.BOLD_ON;
  if (company.length <= 16)      t += CMD.DBL_BOTH   + company + '\n' + CMD.NORMAL;
  else if (company.length <= 32) t += CMD.DBL_HEIGHT + company + '\n' + CMD.NORMAL;
  else                           t += company + '\n';
  t += CMD.BOLD_OFF;
  if (tagline) t += CMD.BOLD_ON + cleanName(tagline) + '\n' + CMD.BOLD_OFF;
  if (address) t += cleanName(address) + '\n';
  if (phone)   t += cleanName(phone)   + '\n';

  t += LINE;
  t += CMD.ALIGN_CENTER + CMD.BOLD_ON + CMD.DBL_HEIGHT;
  t += 'Z-REPORT\n';
  t += CMD.NORMAL + CMD.BOLD_OFF;
  t += LINE;

  // Meta
  t += CMD.ALIGN_LEFT;
  t += pad('Date   :', fmtDate, WIDTH);
  t += pad('Cashier:', cleanName(cashier?.full_name || 'All Cashiers'), WIDTH);
  t += pad('Printed:', printedAt, WIDTH);
  t += LINE;

  // Payment summary
  t += CMD.BOLD_ON + 'PAYMENT SUMMARY\n' + CMD.BOLD_OFF;
  if ((payments || []).length === 0) {
    t += '  (no payments)\n';
  } else {
    for (const p of payments) {
      t += pad(`${p.method} (${p.count})`, fmt(p.total), WIDTH);
    }
  }
  t += LINE2;
  t += CMD.BOLD_ON + CMD.DBL_HEIGHT;
  t += pad('TOTAL', fmt(summary.total_revenue), WIDTH);
  t += CMD.NORMAL + CMD.BOLD_OFF;
  t += LINE;

  // Transactions
  t += CMD.BOLD_ON + 'TRANSACTIONS\n' + CMD.BOLD_OFF;
  if ((orders || []).length === 0) {
    t += '  (no transactions)\n';
  } else {
    for (const o of orders) {
      const isRev = o.status === 'reversed';
      const loc   = o.table_number ? `T${o.table_number}` : o.guest_name ? `R-${cleanName(o.guest_name).slice(0, 10)}` : '—';
      const left  = `${fmtTime(o.created_at)} ${o.order_number.slice(-6)} ${loc}`;
      const right = isRev ? 'VOID' : fmt(o.total_amount);
      t += pad(left, right, WIDTH);
    }
  }
  t += LINE;

  // Totals
  t += pad('Orders',          String(summary.total_orders),    WIDTH);
  t += pad('Reversals/Voids', String(summary.total_reversals), WIDTH);
  t += CMD.BOLD_ON + CMD.DBL_HEIGHT;
  t += pad('NET REVENUE', fmt(summary.total_revenue), WIDTH);
  t += CMD.NORMAL + CMD.BOLD_OFF;

  t += LINE;
  t += CMD.ALIGN_CENTER;
  t += '*** END OF Z-REPORT ***\n';
  t += '\n\n';
  t += CMD.CUT;
  return t;
}

function printTicket(ip, port, ticket) {
  if (!ip) return Promise.resolve();
  return new Promise((resolve) => {
    const client  = new net.Socket();
    const timeout = setTimeout(() => { client.destroy(); resolve(); }, 5000);

    client.connect(parseInt(port) || 9100, ip, () => {
      client.write(Buffer.from(ticket, 'binary'), () => {
        clearTimeout(timeout);
        setTimeout(() => { client.destroy(); resolve(); }, 500);
      });
    });

    client.on('error', () => { clearTimeout(timeout); resolve(); });
  });
}

// Generic printer dispatcher. prefix is 'receipt' | 'kitchen' | 'bar'.
// Reads <prefix>_printer_type from settings ('usb' or 'lan') and routes to the
// right transport. Always resolves silently — printer errors must never break
// the order/payment flow.
function printToPrinter(prefix, ticket, settings) {
  const type = (settings[`${prefix}_printer_type`] || 'lan').toLowerCase();
  if (type === 'usb') {
    const portName = settings[`${prefix}_printer_name`];
    if (!portName) return Promise.resolve();
    return new Promise((resolve) => {
      const tmp = path.join(os.tmpdir(), `${prefix}_${Date.now()}.bin`);
      try {
        fs.writeFileSync(tmp, Buffer.from(ticket, 'binary'));
        // Quote the port name — share paths and Windows port names may contain spaces or parens
        execSync(`copy /b "${tmp}" "${portName}"`, { shell: 'cmd.exe', stdio: 'ignore' });
      } catch (_) {}
      try { fs.unlinkSync(tmp); } catch (_) {}
      resolve();
    });
  }
  // LAN
  const ip   = settings[`${prefix}_printer_ip`];
  const port = settings[`${prefix}_printer_port`] || 9100;
  if (!ip) return Promise.resolve();
  return printTicket(ip, port, ticket);
}

// Back-compat shim — existing call sites pass settings directly.
function printReceiptPrinter(ticket, settings) {
  return printToPrinter('receipt', ticket, settings);
}

module.exports = { buildKitchenTicket, buildBarTicket, buildCustomerBill, buildCheckoutReceipt, buildCheckInReceipt, buildZReport, printReceiptPrinter, printToPrinter, printTicket };
