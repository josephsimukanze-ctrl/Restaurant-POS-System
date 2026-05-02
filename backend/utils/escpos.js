const net = require('net');

const ESC = '\x1B';
const GS  = '\x1D';

const CMD = {
  INIT:        ESC + '@',
  ALIGN_LEFT:  ESC + '\x61\x00',
  ALIGN_CENTER:ESC + '\x61\x01',
  ALIGN_RIGHT: ESC + '\x61\x02',
  BOLD_ON:     ESC + '\x45\x01',
  BOLD_OFF:    ESC + '\x45\x00',
  DOUBLE_ON:   ESC + '\x21\x11',
  DOUBLE_OFF:  ESC + '\x21\x00',
  CUT:         GS  + 'V\x41\x03',
  FEED:        ESC + 'd\x04',
};

const LINE  = '--------------------------------\n';
const WIDTH = 32;

function pad(left, right, width) {
  const space = width - left.length - right.length;
  return left + ' '.repeat(Math.max(1, space)) + right + '\n';
}

function center(text, width) {
  const pad = Math.max(0, Math.floor((width - text.length) / 2));
  return ' '.repeat(pad) + text + '\n';
}

function buildKitchenTicket({ order, items, waiterName, tableName, companyName }) {
  let t = '';
  t += CMD.INIT;
  t += CMD.ALIGN_CENTER;
  t += CMD.BOLD_ON + CMD.DOUBLE_ON;
  t += (companyName || 'KITCHEN ORDER') + '\n';
  t += CMD.DOUBLE_OFF + CMD.BOLD_OFF;
  t += LINE;
  t += CMD.ALIGN_LEFT;
  t += CMD.BOLD_ON;
  t += pad('ORDER:', order.order_number, WIDTH);
  t += CMD.BOLD_OFF;
  t += pad('Table:', tableName || '—', WIDTH);
  t += pad('Waiter:', waiterName || '—', WIDTH);
  t += pad('Time:', new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), WIDTH);
  t += LINE;
  t += CMD.BOLD_ON;
  for (const item of items) {
    const qty  = String(item.qty) + 'x';
    const name = item.item_name || item.name || '?';
    t += pad(qty, name, WIDTH);
    if (item.modifier_summary) t += '  > ' + item.modifier_summary + '\n';
    if (item.notes)            t += '  * ' + item.notes + '\n';
  }
  t += CMD.BOLD_OFF;
  t += LINE;
  if (order.notes) { t += 'Note: ' + order.notes + '\n'; t += LINE; }
  t += CMD.FEED;
  t += CMD.CUT;
  return t;
}

function buildBarTicket(args) {
  return buildKitchenTicket(args); // same format
}

function printTicket(ip, port, ticket) {
  if (!ip) return Promise.resolve();
  return new Promise((resolve) => {
    const client  = new net.Socket();
    const timeout = setTimeout(() => { client.destroy(); resolve(); }, 5000);

    client.connect(parseInt(port) || 9100, ip, () => {
      client.write(Buffer.from(ticket, 'binary'), () => {
        clearTimeout(timeout);
        setTimeout(() => { client.destroy(); resolve(); }, 300);
      });
    });

    client.on('error', () => { clearTimeout(timeout); resolve(); });
  });
}

module.exports = { buildKitchenTicket, buildBarTicket, printTicket };
