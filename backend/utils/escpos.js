const net = require('net');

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

  // Company name — big centered
  t += CMD.ALIGN_CENTER;
  t += CMD.BOLD_ON + CMD.DBL_BOTH;
  t += company + '\n';
  t += CMD.NORMAL + CMD.BOLD_OFF;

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

module.exports = { buildKitchenTicket, buildBarTicket, printTicket };
