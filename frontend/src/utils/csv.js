/* -------------------------------------------------------------------------- */
/*                                Constants                                   */
/* -------------------------------------------------------------------------- */

const BOM = '\uFEFF';

// Excel/Sheets treat cells starting with these as formulas — we prefix with ' to neutralize.
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

/* -------------------------------------------------------------------------- */
/*                                  CSV Parser                                */
/* -------------------------------------------------------------------------- */

/**
 * Parse a CSV string into an array of objects (header row → keys).
 *
 * @param {string} text - The raw CSV text.
 * @param {object} [options]
 * @param {string} [options.delimiter=','] - Field separator.
 * @param {boolean} [options.skipHeader=false] - When true, returns arrays instead of objects.
 * @param {boolean} [options.trimValues=true] - Trim whitespace around values.
 * @param {boolean} [options.skipEmptyRows=true] - Drop rows where every cell is empty.
 * @param {function} [options.coerce] - Optional per-cell transformer: (value, key, rowIndex) => any.
 * @returns {Array<object>|Array<string[]>}
 */
export function parseCSV(text, options = {}) {
  if (typeof text !== 'string') return [];

  const {
    delimiter = ',',
    skipHeader = false,
    trimValues = true,
    skipEmptyRows = true,
    coerce,
  } = options;

  // Strip UTF-8 BOM if present
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  const rows = [];
  let current = [];
  let field = '';
  let inQuotes = false;
  let i = 0;

  const pushField = () => {
    current.push(trimValues ? field.trim() : field);
    field = '';
  };

  const pushRow = () => {
    pushField();
    if (
      skipEmptyRows &&
      (current.length === 0 ||
        (current.length === 1 && current[0] === ''))
    ) {
      current = [];
      return;
    }
    rows.push(current);
    current = [];
  };

  while (i < src.length) {
    const c = src[i];

    if (inQuotes) {
      if (c === '"') {
        // Escaped quote: "" → "
        if (src[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        // End of quoted section
        inQuotes = false;
        i++;
        continue;
      }
      // Anything else inside quotes — including newlines — is literal
      field += c;
      i++;
      continue;
    }

    // Outside quotes
    if (c === '"') {
      inQuotes = true;
      i++;
      continue;
    }
    if (c === delimiter) {
      pushField();
      i++;
      continue;
    }
    if (c === '\r') {
      // \r\n handled by skipping \r; the \n will push the row
      i++;
      continue;
    }
    if (c === '\n') {
      pushRow();
      i++;
      continue;
    }
    field += c;
    i++;
  }

  // Flush the last row
  if (field !== '' || current.length > 0) {
    pushRow();
  }

  if (rows.length === 0) return [];
  if (skipHeader) {
    return rows.map((row) =>
      coerce ? row.map((v, idx) => coerce(v, idx, 0)) : row
    );
  }

  const headers = rows[0];

  // Warn about duplicate headers (dev only, does not throw)
  if (process.env.NODE_ENV !== 'production') {
    const seen = new Set();
    headers.forEach((h) => {
      if (seen.has(h)) {
        // eslint-disable-next-line no-console
        console.warn(`[parseCSV] Duplicate column header: "${h}"`);
      }
      seen.add(h);
    });
  }

  return rows.slice(1).map((row, rowIdx) => {
    const obj = {};
    headers.forEach((h, idx) => {
      const raw = row[idx] !== undefined ? String(row[idx]) : '';
      const value = trimValues ? raw.trim() : raw;
      obj[h] = coerce ? coerce(value, h, rowIdx) : value;
    });
    return obj;
  });
}

/* -------------------------------------------------------------------------- */
/*                                 CSV Writer                                 */
/* -------------------------------------------------------------------------- */

/**
 * Neutralise Excel/Sheets formula injection.
 * A cell starting with = + - @ is prefixed with a single quote.
 */
const neutralizeFormula = (s) =>
  FORMULA_PREFIX.test(s) ? `'${s}` : s;

/**
 * Convert an array of objects (or arrays) to CSV text.
 *
 * @param {Array<object>|Array<Array>} rows
 * @param {string[]} [headers] - Required if rows are objects. Optional for arrays.
 * @param {object} [options]
 * @param {string} [options.delimiter=','] - Field separator.
 * @param {boolean} [options.includeHeader=true] - Include the header row.
 * @param {boolean} [options.sanitizeFormulas=true] - Escape leading = + - @ for Excel safety.
 * @param {boolean} [options.bom=false] - Prepend UTF-8 BOM (helps Excel on Windows).
 * @returns {string}
 */
export function toCSV(rows, headers, options = {}) {
  const {
    delimiter = ',',
    includeHeader = true,
    sanitizeFormulas = true,
    bom = false,
  } = options;

  const escape = (v) => {
    let s = v === null || v === undefined ? '' : String(v);
    if (sanitizeFormulas) s = neutralizeFormula(s);
    // Must quote if it contains delimiter, quote, CR, or LF
    if (
      s.includes(delimiter) ||
      s.includes('"') ||
      s.includes('\n') ||
      s.includes('\r')
    ) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  let cols = headers;
  let dataRows = rows;

  // If rows are arrays, headers are optional and we just map positionally
  if (Array.isArray(rows[0])) {
    dataRows = rows;
    cols = headers || rows[0].map((_, i) => String(i));
  }

  const lines = [];

  if (includeHeader && cols && cols.length) {
    lines.push(cols.map((h) => escape(h)).join(delimiter));
  }

  if (cols && cols.length) {
    dataRows.forEach((r) => {
      lines.push(cols.map((h) => escape(r[h])).join(delimiter));
    });
  } else if (Array.isArray(rows[0])) {
    // Headerless array-of-arrays
    dataRows.forEach((r) => {
      lines.push(r.map((v) => escape(v)).join(delimiter));
    });
  }

  const body = lines.join('\r\n');
  return bom ? BOM + body : body;
}

/* -------------------------------------------------------------------------- */
/*                              File Download                                 */
/* -------------------------------------------------------------------------- */

/**
 * Sanitize a filename for cross-platform download.
 * Strips path separators, control chars, and Windows-reserved characters.
 */
const sanitizeFilename = (name) => {
  const base = String(name || 'export')
    .replace(/[\\/:*?"<>|\u0000-\u001F]/g, '_')
    .replace(/\.+$/g, '') // no trailing dots on Windows
    .slice(0, 200);
  return base.toLowerCase().endsWith('.csv') ? base : `${base}.csv`;
};

/**
 * Trigger a browser download of the given CSV text.
 *
 * @param {string} filename
 * @param {string} csv
 * @param {object} [options]
 * @param {boolean} [options.bom=true] - Prepend UTF-8 BOM so Excel opens non-Latin text correctly.
 * @returns {void}
 */
export function downloadCSV(filename, csv, options = {}) {
  const { bom = true } = options;

  // The CSV may already have a BOM if the caller used toCSV({ bom: true })
  const hasBom = csv.charCodeAt(0) === 0xfeff;
  const payload = bom && !hasBom ? BOM + csv : csv;

  const blob = new Blob([payload], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = sanitizeFilename(filename);
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    // Revoke even if click threw — prevents memory leak
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

/* -------------------------------------------------------------------------- */
/*                              Convenience                                   */
/* -------------------------------------------------------------------------- */

/** Round-trip a CSV string through parse → toCSV (useful for testing). */
export function normalizeCSV(text) {
  const rows = parseCSV(text);
  if (!rows.length) return '';
  return toCSV(rows, Object.keys(rows[0]));
}