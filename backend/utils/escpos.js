
'use strict';

const net = require('net');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execSync } = require('child_process');

const ESC = '\x1B';
const GS = '\x1D';

const CMD = {
  INIT: ESC + '@',
  ALIGN_LEFT: ESC + '\x61\x00',
  ALIGN_CENTER: ESC + '\x61\x01',
  ALIGN_RIGHT: ESC + '\x61\x02',
  BOLD_ON: ESC + '\x45\x01',
  BOLD_OFF: ESC + '\x45\x00',
  DBL_HEIGHT: ESC + '\x21\x10',
  DBL_BOTH: ESC + '\x21\x30',
  NORMAL: ESC + '\x21\x00',
  CUT: GS + 'V\x41\x05',
  FEED: ESC + 'd\x03',
};

const WIDTH = 32;
const LINE = '='.repeat(WIDTH) + '\n';
const LINE2 = '-'.repeat(WIDTH) + '\n';

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

const CURRENCY = 'K';


// --------------------------------------------------
// GENERAL HELPERS
// --------------------------------------------------

function cleanName(value) {
  if (value === null || value === undefined || value === '') {
    return '?';
  }

  const original = String(value);
  const english = original.split('/')[0].trim();

  return (
    english.replace(/[^\x20-\x7E]/g, '').trim() ||
    original.replace(/[^\x20-\x7E]/g, '').trim() ||
    '?'
  );
}

function money(value) {
  const amount = Number(value);
  return CURRENCY + (Number.isFinite(amount) ? amount : 0).toFixed(2);
}

// Backward-compatible currency formatter.
function fmt(value) {
  return money(value);
}

function pad(left, right, width = WIDTH) {
  left = String(left ?? '');
  right = String(right ?? '');

  if (right.length >= width) {
    right = right.slice(-width + 2);
  }

  if (left.length + right.length >= width) {
    left = left.slice(0, Math.max(1, width - right.length - 1));
  }

  const spaces = Math.max(1, width - left.length - right.length);

  return left + ' '.repeat(spaces) + right + '\n';
}

function center(value, width = WIDTH) {
  const text = String(value ?? '');
  const padding = Math.max(0, Math.floor((width - text.length) / 2));

  return ' '.repeat(padding) + text + '\n';
}

function wrapText(value, width = WIDTH) {
  const text = String(value ?? '').trim();

  if (!text) return [];

  const words = text.split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    if (word.length > width) {
      if (current) {
        lines.push(current);
        current = '';
      }

      for (let i = 0; i < word.length; i += width) {
        lines.push(word.slice(i, i + width));
      }

      continue;
    }

    if (!current) {
      current = word;
    } else if ((current + ' ' + word).length <= width) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
    }
  }

  if (current) lines.push(current);

  return lines;
}

function textLines(value, width = WIDTH) {
  return wrapText(cleanName(value), width).join('\n') + '\n';
}

function fmtDT(input) {
  const date = input instanceof Date ? input : new Date(input);

  if (Number.isNaN(date.getTime())) return '';

  const day = String(date.getDate()).padStart(2, '0');
  const month = MONTHS[date.getMonth()];
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');

  return `${day} ${month} ${year} ${hours}:${minutes}`;
}

function parseDatabaseDate(value) {
  if (!value) return new Date();

  const input = String(value);

  // SQLite timestamps commonly use: YYYY-MM-DD HH:mm:ss
  const normalized = input.includes('T')
    ? input
    : input.replace(' ', 'T');

  const hasTimezone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(normalized);

  return new Date(hasTimezone ? normalized : normalized + 'Z');
}

function companyHeader(companyName, tagline, address, phone) {
  const company = cleanName(companyName || 'SIDAN HUB');
  let output = CMD.INIT + CMD.ALIGN_CENTER + CMD.BOLD_ON;

  if (company.length <= 16) {
    output += CMD.DBL_BOTH + company + '\n' + CMD.NORMAL;
  } else if (company.length <= WIDTH) {
    output += CMD.DBL_HEIGHT + company + '\n' + CMD.NORMAL;
  } else {
    output += company + '\n';
  }

  output += CMD.BOLD_OFF;

  if (tagline) {
    output += CMD.BOLD_ON + textLines(tagline) + CMD.BOLD_OFF;
  }

  if (address) output += textLines(address);
  if (phone) output += textLines(phone);

  return output + LINE;
}

function itemName(item) {
  return cleanName(item?.item_name || item?.name);
}

function printItemNotes(item) {
  let output = '';

  if (item?.modifier_summary) {
    output += '   >> ' + textLines(item.modifier_summary).trim() + '\n';
  }

  if (item?.notes) {
    output += '   ** ' + textLines(item.notes).trim() + '\n';
  }

  return output;
}


// --------------------------------------------------
// VAT HELPERS
// --------------------------------------------------

function isVatEnabled(value) {
  return ['true', '1', 'yes', 'on'].includes(
    String(value ?? '').trim().toLowerCase()
  );
}

function calculateVat(subtotal, vatRate, vatEnabled) {
  const amount = Math.max(0, Number(subtotal) || 0);
  const rate = Math.min(100, Math.max(0, Number(vatRate) || 0));

  const enabled = vatEnabled === true && rate > 0;

  const vatAmount = enabled
    ? Math.round((amount * rate / 100) * 100) / 100
    : 0;

  return {
    subtotal: amount,
    vatEnabled: enabled,
    vatRate: rate,
    vatAmount,
    grandTotal: Math.round((amount + vatAmount) * 100) / 100
  };
}


// --------------------------------------------------
// KITCHEN TICKET
// --------------------------------------------------

function buildKitchenTicket({
  order = {},
  items = [],
  waiterName,
  tableName,
  companyName,
  address,
  phone,
  tagline,
  location,
  addOn
}) {
  const baseLabel = location === 'bar'
    ? 'BAR ORDER'
    : 'KITCHEN ORDER';

  const locationLabel = addOn
    ? `*** ${baseLabel} - ADD-ON ***`
    : `*** ${baseLabel} ***`;

  let output = companyHeader(
    companyName,
    tagline,
    address,
    phone
  );

  output += CMD.ALIGN_CENTER + CMD.BOLD_ON;
  output += locationLabel + '\n';
  output += CMD.BOLD_OFF + LINE;

  output += CMD.ALIGN_CENTER + CMD.BOLD_ON + CMD.DBL_BOTH;
  output += String(order.order_number || 'ORDER') + '\n';
  output += CMD.NORMAL + CMD.BOLD_OFF + '\n';

  output += CMD.ALIGN_LEFT;
  output += pad('Table:', tableName || 'Take Away');
  output += CMD.BOLD_ON;
  output += 'CUSTOMER:\n';
  output += CMD.DBL_HEIGHT;
  output += textLines(order.customer_name || 'Walk-in Customer');
  output += CMD.NORMAL + CMD.BOLD_OFF;

  output += pad('Waiter:', waiterName || 'N/A');
  output += pad('Date:', fmtDT(new Date()));
  output += LINE;

  for (const item of items) {
    const quantity = `${item.qty || 0}x`;
    const name = itemName(item);

    output += CMD.BOLD_ON + CMD.DBL_HEIGHT;
    output += quantity + '\n';
    output += wrapText(name, WIDTH).join('\n') + '\n';
    output += CMD.NORMAL + CMD.BOLD_OFF;

    output += printItemNotes(item);
    output += LINE2;
  }

  if (order.notes) {
    output += CMD.BOLD_ON + 'ORDER NOTE\n' + CMD.BOLD_OFF;
    output += textLines(order.notes);
    output += LINE;
  }

  output += '\n' + CMD.FEED + CMD.CUT;

  return output;
}

function buildBarTicket(args) {
  return buildKitchenTicket({
    ...args,
    location: 'bar'
  });
}


// --------------------------------------------------
// CUSTOMER BILL WITH VAT
// --------------------------------------------------

function buildCustomerBill({
  order = {},
  items = [],
  tableName,
  companyName,
  address,
  phone,
  tagline,
  tendered,
  change,
  paymentLines,
  vatEnabled = false,
  vatRate = 0
}) {
  let output = companyHeader(
    companyName,
    tagline,
    address,
    phone
  );

  // Use the existing order amount as the subtotal.
  const totals = calculateVat(
    order.total_amount,
    vatRate,
    vatEnabled
  );

  output += CMD.ALIGN_CENTER + CMD.BOLD_ON;
  output += 'CUSTOMER BILL\n';
  output += CMD.BOLD_OFF + LINE;

  output += CMD.ALIGN_LEFT;
  output += pad('Order:', order.order_number || 'N/A');
  output += pad('Table:', tableName || 'Take Away');

  output += 'CUSTOMER:\n';
  output += CMD.BOLD_ON + CMD.DBL_HEIGHT;
  output += textLines(order.customer_name || 'Walk-in Customer');
  output += CMD.NORMAL + CMD.BOLD_OFF;

  output += pad('Date:', fmtDT(parseDatabaseDate(order.created_at)));
  output += LINE;

  output += CMD.BOLD_ON;
  output += 'ITEMS\n';
  output += CMD.BOLD_OFF;

  for (const item of items) {
    const name = itemName(item);
    const quantity = Number(item.qty) || 0;
    const lineTotal = Number(item.line_total) || 0;

    output += pad(
      `${quantity}x ${name}`,
      money(lineTotal)
    );

    if (item.modifier_summary) {
      output += '   ' + textLines(item.modifier_summary).trim() + '\n';
    }

    if (item.notes) {
      output += '   Note: ' + textLines(item.notes).trim() + '\n';
    }
  }

  output += LINE;

  // Subtotal.
  output += pad('Subtotal', money(totals.subtotal));

  // VAT breakdown when enabled.
  if (totals.vatEnabled) {
    output += pad(
      `VAT (${Number(totals.vatRate.toFixed(2))}%)`,
      money(totals.vatAmount)
    );
  }

  output += LINE;

  // Final total including VAT.
  output += CMD.BOLD_ON + CMD.DBL_HEIGHT;
  output += pad('TOTAL', money(totals.grandTotal));
  output += CMD.NORMAL + CMD.BOLD_OFF;

  if (Array.isArray(paymentLines) && paymentLines.length) {
    output += LINE2;
    output += 'PAYMENT DETAILS\n';

    for (const line of paymentLines) {
      output += pad(
        `Paid (${cleanName(line.method)})`,
        money(line.amount)
      );
    }
  }

  if (tendered !== undefined && tendered !== null) {
    if (!Array.isArray(paymentLines) || !paymentLines.length) {
      output += pad('Tendered', money(tendered));
    }

    output += CMD.BOLD_ON;
    output += pad('Change', money(change || 0));
    output += CMD.BOLD_OFF;
  }

  output += LINE;
  output += CMD.ALIGN_CENTER;
  output += 'Thank you for dining with us!\n';
  output += 'Please come again.\n';
  output += '\n' + CMD.FEED + CMD.CUT;

  return output;
}


// --------------------------------------------------
// CHECKOUT RECEIPT
// --------------------------------------------------

function buildCheckoutReceipt({
  booking = {},
  totals = {},
  companyName,
  address,
  phone,
  tagline
}) {
  let output = companyHeader(
    companyName,
    tagline,
    address,
    phone
  );

  output += CMD.ALIGN_CENTER + CMD.BOLD_ON;
  output += 'CHECKOUT RECEIPT\n';
  output += CMD.BOLD_OFF + LINE;

  output += CMD.ALIGN_LEFT;
  output += pad('Guest:', cleanName(booking.guest_name));
  output += pad('Room:', 'Room ' + (booking.room_number || 'N/A'));
  output += pad('Check-in:', booking.check_in_date || 'N/A');
  output += pad('Check-out:', booking.check_out_date || 'N/A');
  output += pad('Nights:', String(booking.num_nights || 0));
  output += pad('Date:', fmtDT(new Date()));
  output += LINE;

  output += pad('Room Charge', money(totals.room_charge));

  if (Number(totals.food_total) > 0) {
    output += pad('Food & Bev', money(totals.food_total));
  }

  if (Number(totals.bar_total) > 0) {
    output += pad('Bar', money(totals.bar_total));
  }

  output += LINE;

  output += CMD.BOLD_ON + CMD.DBL_HEIGHT;
  output += pad('TOTAL', money(totals.grand_total));
  output += CMD.NORMAL + CMD.BOLD_OFF;

  output += pad('Paid', money(totals.total_paid));

  const balance = Number(totals.balance) || 0;

  if (balance > 0) {
    output += CMD.BOLD_ON;
    output += pad('BALANCE', money(balance));
    output += CMD.BOLD_OFF;
  }

  output += LINE;
  output += CMD.ALIGN_CENTER;
  output += 'Thank you for your stay!\n';
  output += '\n' + CMD.FEED + CMD.CUT;

  return output;
}


// --------------------------------------------------
// CHECK-IN RECEIPT
// --------------------------------------------------

function buildCheckInReceipt({
  booking = {},
  amountPaid,
  paymentMethod,
  companyName,
  address,
  phone,
  tagline
}) {
  const charge = Number(booking.room_charge) || 0;
  const paid = Number(amountPaid) || 0;
  const balance = Math.max(0, charge - paid);

  let output = companyHeader(
    companyName,
    tagline,
    address,
    phone
  );

  output += CMD.ALIGN_CENTER + CMD.BOLD_ON;
  output += 'CHECK-IN RECEIPT\n';
  output += CMD.BOLD_OFF + LINE;

  output += CMD.ALIGN_CENTER + CMD.BOLD_ON + CMD.DBL_HEIGHT;
  output += String(booking.booking_number || 'BOOKING') + '\n';
  output += CMD.NORMAL + CMD.BOLD_OFF + '\n';

  output += CMD.ALIGN_LEFT;
  output += pad('Guest:', cleanName(booking.guest_name));

  if (booking.guest_phone) {
    output += pad('Phone:', cleanName(booking.guest_phone));
  }

  output += pad('Room:', 'Room ' + (booking.room_number || 'N/A'));
  output += pad('Check-in:', booking.check_in_date || 'N/A');
  output += pad('Check-out:', booking.check_out_date || 'N/A');
  output += pad('Nights:', String(booking.num_nights || 0));
  output += pad('Rate:', money(booking.rate_per_night));
  output += LINE;

  output += CMD.BOLD_ON + CMD.DBL_HEIGHT;
  output += pad('ROOM TOTAL', money(charge));
  output += CMD.NORMAL + CMD.BOLD_OFF;

  output += pad(
    `Paid (${cleanName(paymentMethod || 'Cash')})`,
    money(paid)
  );

  output += CMD.BOLD_ON;
  output += pad('BALANCE', money(balance));
  output += CMD.BOLD_OFF;

  output += LINE;
  output += CMD.ALIGN_CENTER;
  output += 'Welcome - Enjoy your stay!\n';
  output += fmtDT(new Date()) + '\n';
  output += '\n' + CMD.FEED + CMD.CUT;

  return output;
}


// --------------------------------------------------
// Z-REPORT
// --------------------------------------------------

function buildZReport({
  date,
  cashier,
  orders = [],
  payments = [],
  summary = {},
  companyName,
  address,
  phone,
  tagline
}) {
  const reportDate = new Date(date);
  const formattedDate = Number.isNaN(reportDate.getTime())
    ? ''
    : `${String(reportDate.getDate()).padStart(2, '0')} ${MONTHS[reportDate.getMonth()]} ${reportDate.getFullYear()}`;

  let output = companyHeader(
    companyName,
    tagline,
    address,
    phone
  );

  output += CMD.ALIGN_CENTER + CMD.BOLD_ON + CMD.DBL_HEIGHT;
  output += 'Z-REPORT\n';
  output += CMD.NORMAL + CMD.BOLD_OFF + LINE;

  output += CMD.ALIGN_LEFT;
  output += pad('Date:', formattedDate);
  output += pad(
    'Cashier:',
    cleanName(cashier?.full_name || 'All Cashiers')
  );
  output += pad('Printed:', fmtDT(new Date()));
  output += LINE;

  output += CMD.BOLD_ON + 'PAYMENT SUMMARY\n' + CMD.BOLD_OFF;

  if (!payments.length) {
    output += 'No payments\n';
  } else {
    for (const payment of payments) {
      output += pad(
        `${cleanName(payment.method)} (${payment.count})`,
        money(payment.total)
      );
    }
  }

  output += LINE2;
  output += CMD.BOLD_ON + CMD.DBL_HEIGHT;
  output += pad('TOTAL', money(summary.total_revenue));
  output += CMD.NORMAL + CMD.BOLD_OFF + LINE;

  output += CMD.BOLD_ON + 'TRANSACTIONS\n' + CMD.BOLD_OFF;

  if (!orders.length) {
    output += 'No transactions\n';
  } else {
    for (const order of orders) {
      const orderDate = parseDatabaseDate(order.created_at);

      const time = Number.isNaN(orderDate.getTime())
        ? ''
        : `${String(orderDate.getHours()).padStart(2, '0')}:${String(orderDate.getMinutes()).padStart(2, '0')}`;

      const number = String(order.order_number || '').slice(-6);

      const location = order.table_number
        ? `T${order.table_number}`
        : order.guest_name
          ? `R-${cleanName(order.guest_name).slice(0, 8)}`
          : '-';

      const customer = cleanName(order.customer_name || order.guest_name || '');
      const left = `${time} ${number} ${location} ${customer}`.slice(0, WIDTH);
      const right = order.status === 'reversed'
        ? 'VOID'
        : money(order.total_amount);

      output += pad(left, right);
    }
  }

  output += LINE;
  output += pad('Orders', String(summary.total_orders || 0));
  output += pad('Reversals/Voids', String(summary.total_reversals || 0));

  output += CMD.BOLD_ON + CMD.DBL_HEIGHT;
  output += pad('NET REVENUE', money(summary.total_revenue));
  output += CMD.NORMAL + CMD.BOLD_OFF;

  output += LINE;
  output += CMD.ALIGN_CENTER;
  output += '*** END OF Z-REPORT ***\n';
  output += '\n' + CMD.FEED + CMD.CUT;

  return output;
}


// --------------------------------------------------
// LAN NETWORK PRINTING
// --------------------------------------------------

function printTicket(ip, port, ticket) {
  return new Promise((resolve, reject) => {
    if (!ip) {
      return reject(new Error('Printer IP address is not configured.'));
    }

    if (!ticket) {
      return reject(new Error('There is no receipt content to print.'));
    }

    const printerPort = Number.parseInt(port, 10) || 9100;

    if (printerPort < 1 || printerPort > 65535) {
      return reject(new Error('Invalid printer port.'));
    }

    const client = new net.Socket();
    let settled = false;

    const timeout = setTimeout(() => {
      finish(new Error(
        `Printer connection timed out at ${ip}:${printerPort}.`
      ));
      client.destroy();
    }, 10000);

    function finish(error) {
      if (settled) return;

      settled = true;
      clearTimeout(timeout);

      if (error) reject(error);
      else resolve();
    }

    client.setNoDelay(true);
    client.setKeepAlive(true);

    client.once('connect', () => {
      const data = Buffer.from(ticket, 'binary');

      client.end(data, (error) => {
        if (error) {
          finish(new Error(`Printer write failed: ${error.message}`));
        } else {
          finish();
        }
      });
    });

    client.once('error', (error) => {
      finish(new Error(
        `Printer connection failed (${ip}:${printerPort}): ${error.message}`
      ));
    });

    client.once('close', () => {
      if (!settled) {
        finish(new Error('Printer disconnected before the job completed.'));
      }
    });

    client.connect(printerPort, ip);
  });
}


// --------------------------------------------------
// USB PRINTING
// --------------------------------------------------

function printUSBPrinter(prefix, ticket, settings) {
  const printerName = settings[`${prefix}_printer_name`];

  if (!printerName) {
    return Promise.reject(
      new Error(`${prefix} USB printer name is not configured.`)
    );
  }

  if (!ticket) {
    return Promise.reject(
      new Error('There is no receipt content to print.')
    );
  }

  const tmp = path.join(
    os.tmpdir(),
    `${prefix}_${Date.now()}_${process.pid}.bin`
  );

  try {
    fs.writeFileSync(tmp, Buffer.from(ticket, 'binary'));

    if (process.platform === 'win32') {
      execSync(
        `copy /b "${tmp}" "${printerName}"`,
        {
          shell: 'cmd.exe',
          stdio: 'pipe',
          timeout: 15000,
          windowsHide: true
        }
      );
    } else if (process.platform === 'linux') {
      if (printerName.startsWith('/dev/')) {
        fs.copyFileSync(tmp, printerName);
      } else {
        execSync(
          'lp',
          {
            input: fs.readFileSync(tmp),
            stdio: ['pipe', 'pipe', 'pipe'],
            timeout: 15000
          }
        );
      }
    } else {
      throw new Error(
        `USB printing is not supported on ${process.platform}.`
      );
    }

    return Promise.resolve();
  } catch (error) {
    return Promise.reject(
      new Error(`USB printer error: ${error.message}`)
    );
  } finally {
    try {
      if (fs.existsSync(tmp)) {
        fs.unlinkSync(tmp);
      }
    } catch (_) {
      // Ignore temporary-file cleanup errors.
    }
  }
}


// --------------------------------------------------
// GENERIC PRINTER DISPATCHER
// --------------------------------------------------

async function printToPrinter(prefix, ticket, settings = {}) {
  if (!ticket) {
    throw new Error('Printer received an empty ticket.');
  }

  const type = String(
    settings[`${prefix}_printer_type`] || 'lan'
  ).toLowerCase();

  if (type === 'usb') {
    return printUSBPrinter(prefix, ticket, settings);
  }

  if (type !== 'lan') {
    throw new Error(`Unsupported printer type: ${type}`);
  }

  const ip = settings[`${prefix}_printer_ip`];
  const port = settings[`${prefix}_printer_port`] || 9100;

  if (!ip) {
    throw new Error(
      `${prefix} printer IP address is not configured.`
    );
  }

  return printTicket(ip, port, ticket);
}


// Existing routes remain compatible.
function printReceiptPrinter(ticket, settings = {}) {
  return printToPrinter('receipt', ticket, settings);
}


// --------------------------------------------------
// EXPORTS
// --------------------------------------------------

module.exports = {
  buildKitchenTicket,
  buildBarTicket,
  buildCustomerBill,
  buildCheckoutReceipt,
  buildCheckInReceipt,
  buildZReport,
  printReceiptPrinter,
  printToPrinter,
  printTicket
};
