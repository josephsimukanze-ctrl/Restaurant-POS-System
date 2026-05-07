// Lightweight CSV parser/writer. Handles quoted fields, escaped quotes, CRLF.

export function parseCSV(text) {
  const lines = [];
  let i = 0, current = [], field = '', inQuotes = false;
  while (i < text.length) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i += 2; continue; }
      if (c === '"') { inQuotes = false; i++; continue; }
      field += c; i++;
    } else {
      if (c === '"') { inQuotes = true; i++; continue; }
      if (c === ',') { current.push(field); field = ''; i++; continue; }
      if (c === '\r') { i++; continue; }
      if (c === '\n') { current.push(field); lines.push(current); current = []; field = ''; i++; continue; }
      field += c; i++;
    }
  }
  if (field !== '' || current.length) { current.push(field); lines.push(current); }

  if (!lines.length) return [];
  const headers = lines[0].map(h => h.trim());
  return lines.slice(1)
    .filter(r => r.some(c => String(c).trim() !== ''))
    .map(row => {
      const obj = {};
      headers.forEach((h, idx) => { obj[h] = (row[idx] !== undefined ? String(row[idx]) : '').trim(); });
      return obj;
    });
}

export function toCSV(rows, headers) {
  const escape = v => {
    const s = v === null || v === undefined ? '' : String(v);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const head = headers.join(',');
  const body = rows.map(r => headers.map(h => escape(r[h])).join(',')).join('\n');
  return body ? head + '\n' + body : head;
}

export function downloadCSV(filename, csv) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
