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

function buildKitchenTicket({ order, items, waiterName, tableName, companyName, address, phone, tagline, location }) {
  const locLabel = location === 'bar' ? '*** BAR ORDER ***' : '*** KITCHEN ORDER ***';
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
  t += pad('Time  :', new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), WIDTH);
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

function buildCustomerBill({ order, items, tableName, companyName, address, phone, tagline, tendered, change }) {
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
  t += pad('Time  :', new Date(order.created_at + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), WIDTH);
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

  if (tendered !== undefined) {
    t += pad('Tendered', fmt(tendered), WIDTH);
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

function printReceiptPrinter(ticket, settings) {
  const type = (settings.receipt_printer_type || 'lan').toLowerCase();
  if (type === 'usb') {
    const portName = settings.receipt_printer_name;
    if (!portName) return Promise.resolve();
    return new Promise((resolve) => {
      const tmp = path.join(os.tmpdir(), `receipt_${Date.now()}.bin`);
      try {
        fs.writeFileSync(tmp, Buffer.from(ticket, 'binary'));
        execSync(`copy /b "${tmp}" ${portName}`, { shell: 'cmd.exe', stdio: 'ignore' });
      } catch (_) {}
      try { fs.unlinkSync(tmp); } catch (_) {}
      resolve();
    });
  }
  // LAN
  const ip   = settings.receipt_printer_ip;
  const port = settings.receipt_printer_port || 9100;
  return printTicket(ip, port, ticket);
}

module.exports = { buildKitchenTicket, buildBarTicket, buildCustomerBill, buildCheckoutReceipt, printReceiptPrinter, printTicket };
