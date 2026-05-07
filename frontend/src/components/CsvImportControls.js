import React, { useRef, useState } from 'react';
import axios from 'axios';
import { MdFileDownload, MdFileUpload, MdClose, MdCheckCircle, MdError } from 'react-icons/md';
import { parseCSV, toCSV, downloadCSV } from '../utils/csv';
import toast from '../utils/toast';

/**
 * Props:
 *   sampleFilename:   "ingredients_sample.csv"
 *   sampleHeaders:    ["name","category",...]
 *   sampleRows:       [{ name, category, ... }, ...]   // 3-5 example rows
 *   importEndpoint:   "/api/ingredients/import"  (full URL or relative)
 *   onImported:       () => void  // called after successful import to reload data
 */
export default function CsvImportControls({ sampleFilename, sampleHeaders, sampleRows, importEndpoint, onImported }) {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { inserted, skipped: [{row, name, reason, original}] }

  const downloadSample = () => {
    downloadCSV(sampleFilename, toCSV(sampleRows, sampleHeaders));
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = ''; // allow re-uploading the same file later
    try {
      setBusy(true);
      const text = await file.text();
      const rows = parseCSV(text);
      if (!rows.length) { toast.warning('CSV is empty'); setBusy(false); return; }
      const r = await axios.post(importEndpoint, { rows });
      setResult(r.data);
      if (r.data.inserted > 0 && onImported) onImported();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Import failed');
    } finally { setBusy(false); }
  };

  const downloadErrorReport = () => {
    if (!result?.skipped?.length) return;
    const headers = [...sampleHeaders, 'Error'];
    const rows = result.skipped.map(s => ({ ...(s.original || {}), Error: s.reason }));
    downloadCSV(sampleFilename.replace(/\.csv$/i, '') + '_errors.csv', toCSV(rows, headers));
  };

  return (
    <>
      <button
        onClick={downloadSample}
        title="Download a sample CSV with example rows"
        style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', color: '#374151', border: 'none', borderRadius: 10, padding: '10px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
        <MdFileDownload /> Sample CSV
      </button>

      <button
        onClick={() => fileRef.current?.click()}
        disabled={busy}
        style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#10b981', color: '#fff', border: 'none', borderRadius: 10, padding: '10px 14px', fontSize: 13, fontWeight: 600, cursor: busy ? 'wait' : 'pointer', opacity: busy ? 0.7 : 1 }}>
        <MdFileUpload /> {busy ? 'Importing...' : 'Import CSV'}
      </button>

      <input ref={fileRef} type="file" accept=".csv,text/csv" onChange={handleFile} style={{ display: 'none' }} />

      {result && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100 }}>
          <div style={{ background: '#fff', borderRadius: 16, padding: 24, width: 640, maxHeight: '85vh', overflowY: 'auto', boxShadow: '0 24px 64px rgba(0,0,0,0.22)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: 18 }}>Import Complete</h3>
              <button onClick={() => setResult(null)} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748b' }}><MdClose /></button>
            </div>

            <div style={{ display: 'flex', gap: 16, marginBottom: 16 }}>
              <div style={{ flex: 1, background: '#dcfce7', borderRadius: 10, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10 }}>
                <MdCheckCircle style={{ color: '#16a34a', fontSize: 22 }} />
                <div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: '#15803d', lineHeight: 1 }}>{result.inserted}</div>
                  <div style={{ fontSize: 12, color: '#15803d' }}>Imported</div>
                </div>
              </div>
              <div style={{ flex: 1, background: result.skipped?.length ? '#fee2e2' : '#f1f5f9', borderRadius: 10, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10 }}>
                <MdError style={{ color: result.skipped?.length ? '#dc2626' : '#94a3b8', fontSize: 22 }} />
                <div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: result.skipped?.length ? '#b91c1c' : '#64748b', lineHeight: 1 }}>{result.skipped?.length || 0}</div>
                  <div style={{ fontSize: 12, color: result.skipped?.length ? '#b91c1c' : '#64748b' }}>Skipped</div>
                </div>
              </div>
            </div>

            {result.skipped?.length > 0 && (
              <div style={{ border: '1px solid #fecaca', borderRadius: 10, overflow: 'hidden', marginBottom: 16 }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#fef2f2' }}>
                      <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#991b1b', width: 60 }}>Row</th>
                      <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#991b1b' }}>Name</th>
                      <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#991b1b' }}>Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.skipped.map((s, i) => (
                      <tr key={i} style={{ borderTop: '1px solid #fecaca' }}>
                        <td style={{ padding: '8px 12px', color: '#64748b', fontFamily: 'monospace' }}>{s.row}</td>
                        <td style={{ padding: '8px 12px', color: '#1e293b' }}>{s.name || <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>(empty)</span>}</td>
                        <td style={{ padding: '8px 12px', color: '#b91c1c' }}>{s.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              {result.skipped?.length > 0 && (
                <button onClick={downloadErrorReport} style={{ background: '#f1f5f9', color: '#374151', border: 'none', borderRadius: 8, padding: '10px 16px', fontSize: 13, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <MdFileDownload /> Download Error Report
                </button>
              )}
              <button onClick={() => setResult(null)} style={{ background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
