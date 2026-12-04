import React, { useRef, useState } from 'react';
import axios from 'axios';
import { MdFileDownload, MdFileUpload, MdClose, MdCheckCircle, MdError } from 'react-icons/md';
import { parseCSV, toCSV, downloadCSV } from '../utils/csv';
import toast from '../utils/toast';

const THEME = {
  primary:      '#0F766E',
  primaryLight: '#F0FDFA',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  bgApp:        '#F1F5F9',
  border:       '#E2E8F0',
  success:      '#10B981',
  successLight: '#ECFDF5',
  danger:       '#EF4444',
  dangerLight:  '#FEF2F2',
  dangerBdr:    '#FECACA',
};

/**
 * Props:
 *   sampleFilename:   "ingredients_sample.csv"
 *   sampleHeaders:    ["name","category",...]
 *   sampleRows:       [{ name, category, ... }, ...]   // 3-5 example rows
 *   importEndpoint:   "/api/ingredients/import"  (full URL or relative)
 *   onImported:       () => void  // called after successful import to reload data
 */
export default function CsvImportControls({
  sampleFilename,
  sampleHeaders,
  sampleRows,
  importEndpoint,
  onImported,
}) {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const downloadSample = () => {
    downloadCSV(sampleFilename, toCSV(sampleRows, sampleHeaders));
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      setBusy(true);
      const text = await file.text();
      const rows = parseCSV(text);
      if (!rows.length) {
        toast.warning('CSV is empty');
        setBusy(false);
        return;
      }
      const r = await axios.post(importEndpoint, { rows });
      setResult(r.data);
      if (r.data.inserted > 0 && onImported) onImported();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Import failed');
    } finally {
      setBusy(false);
    }
  };

  const downloadErrorReport = () => {
    if (!result?.skipped?.length) return;
    const headers = [...sampleHeaders, 'Error'];
    const rows = result.skipped.map((s) => ({ ...(s.original || {}), Error: s.reason }));
    downloadCSV(
      sampleFilename.replace(/\.csv$/i, '') + '_errors.csv',
      toCSV(rows, headers)
    );
  };

  return (
    <>
      <button
        onClick={downloadSample}
        title="Download a sample CSV with example rows"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          background: THEME.bgApp,
          color: THEME.textMain,
          border: `1px solid ${THEME.border}`,
          borderRadius: 10,
          padding: '10px 14px',
          fontSize: 13,
          fontWeight: 600,
          cursor: 'pointer',
        }}
      >
        <MdFileDownload size={16} /> Sample CSV
      </button>

      <button
        onClick={() => fileRef.current?.click()}
        disabled={busy}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          background: THEME.primary,
          color: '#fff',
          border: 'none',
          borderRadius: 10,
          padding: '10px 14px',
          fontSize: 13,
          fontWeight: 600,
          cursor: busy ? 'wait' : 'pointer',
          opacity: busy ? 0.7 : 1,
          boxShadow: '0 2px 8px rgba(15,118,110,0.2)',
        }}
      >
        <MdFileUpload size={16} /> {busy ? 'Importing...' : 'Import CSV'}
      </button>

      <input
        ref={fileRef}
        type="file"
        accept=".csv,text/csv"
        onChange={handleFile}
        style={{ display: 'none' }}
      />

      {result && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.55)',
            backdropFilter: 'blur(2px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1100,
          }}
        >
          <div
            style={{
              background: '#fff',
              borderRadius: 16,
              padding: 24,
              width: 640,
              maxHeight: '85vh',
              overflowY: 'auto',
              boxShadow: '0 24px 64px rgba(0,0,0,0.25)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 16,
              }}
            >
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: THEME.textMain }}>
                Import Complete
              </h3>
              <button
                onClick={() => setResult(null)}
                style={{
                  background: THEME.bgApp,
                  border: 'none',
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  cursor: 'pointer',
                  color: THEME.textMuted,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <MdClose size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: 16, marginBottom: 16 }}>
              <div
                style={{
                  flex: 1,
                  background: THEME.successLight,
                  borderRadius: 12,
                  padding: '14px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  border: '1px solid #A7F3D0',
                }}
              >
                <MdCheckCircle style={{ color: THEME.success, fontSize: 24 }} />
                <div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: '#15803D', lineHeight: 1 }}>
                    {result.inserted}
                  </div>
                  <div style={{ fontSize: 12, color: '#15803D', marginTop: 2 }}>Imported</div>
                </div>
              </div>
              <div
                style={{
                  flex: 1,
                  background: result.skipped?.length ? THEME.dangerLight : THEME.bgApp,
                  borderRadius: 12,
                  padding: '14px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  border: result.skipped?.length ? `1px solid ${THEME.dangerBdr}` : `1px solid ${THEME.border}`,
                }}
              >
                <MdError
                  style={{
                    color: result.skipped?.length ? THEME.danger : THEME.textMuted,
                    fontSize: 24,
                  }}
                />
                <div>
                  <div
                    style={{
                      fontSize: 22,
                      fontWeight: 800,
                      color: result.skipped?.length ? '#B91C1C' : THEME.textMuted,
                      lineHeight: 1,
                    }}
                  >
                    {result.skipped?.length || 0}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: result.skipped?.length ? '#B91C1C' : THEME.textMuted,
                      marginTop: 2,
                    }}
                  >
                    Skipped
                  </div>
                </div>
              </div>
            </div>

            {result.skipped?.length > 0 && (
              <div
                style={{
                  border: `1px solid ${THEME.dangerBdr}`,
                  borderRadius: 12,
                  overflow: 'hidden',
                  marginBottom: 16,
                }}
              >
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: THEME.dangerLight }}>
                      <th
                        style={{
                          padding: '10px 12px',
                          textAlign: 'left',
                          fontSize: 12,
                          fontWeight: 700,
                          color: '#991B1B',
                          width: 60,
                        }}
                      >
                        Row
                      </th>
                      <th
                        style={{
                          padding: '10px 12px',
                          textAlign: 'left',
                          fontSize: 12,
                          fontWeight: 700,
                          color: '#991B1B',
                        }}
                      >
                        Name
                      </th>
                      <th
                        style={{
                          padding: '10px 12px',
                          textAlign: 'left',
                          fontSize: 12,
                          fontWeight: 700,
                          color: '#991B1B',
                        }}
                      >
                        Reason
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.skipped.map((s, i) => (
                      <tr key={i} style={{ borderTop: `1px solid ${THEME.dangerBdr}` }}>
                        <td
                          style={{
                            padding: '10px 12px',
                            color: THEME.textMuted,
                            fontFamily: 'ui-monospace, monospace',
                          }}
                        >
                          {s.row}
                        </td>
                        <td style={{ padding: '10px 12px', color: THEME.textMain }}>
                          {s.name || (
                            <span style={{ color: THEME.textLight, fontStyle: 'italic' }}>
                              (empty)
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '10px 12px', color: THEME.danger }}>{s.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              {result.skipped?.length > 0 && (
                <button
                  onClick={downloadErrorReport}
                  style={{
                    background: THEME.bgApp,
                    color: THEME.textMain,
                    border: `1px solid ${THEME.border}`,
                    borderRadius: 10,
                    padding: '10px 16px',
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <MdFileDownload size={16} /> Download Error Report
                </button>
              )}
              <button
                onClick={() => setResult(null)}
                style={{
                  background: THEME.primary,
                  color: '#fff',
                  border: 'none',
                  borderRadius: 10,
                  padding: '10px 20px',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}