import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdSave, MdBusiness, MdPrint, MdUsb, MdWifi, MdKeyboardHide } from 'react-icons/md';
import toast from '../../utils/toast';
import { isNumpadEnabled, setNumpadEnabled } from '../../components/NumPad';

const API = process.env.REACT_APP_API_URL || '/api';

const inputSt = { width: '100%', padding: '10px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box' };
const labelSt = { fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 };

const COMPANY_FIELDS = [
  { key: 'company_name',    label: 'Company Name',  placeholder: 'SIDAN Lodge, Bar & Restaurant' },
  { key: 'company_address', label: 'Address',        placeholder: 'Street, City, Country' },
  { key: 'company_phone',   label: 'Phone',          placeholder: '+251 ...' },
  { key: 'company_email',   label: 'Email',          placeholder: 'info@example.com' },
  { key: 'company_tin',     label: 'TIN / Tax No.',  placeholder: 'Tax identification number' },
  { key: 'company_tagline', label: 'Tagline',        placeholder: 'Lodge · Bar · Restaurant' },
];

const KITCHEN_FIELDS = [
  { key: 'kitchen_printer_ip',   label: 'Kitchen Printer IP',   placeholder: 'e.g. 192.168.1.50' },
  { key: 'kitchen_printer_port', label: 'Kitchen Printer Port', placeholder: '9100', type: 'number' },
  { key: 'bar_printer_ip',       label: 'Bar Printer IP',       placeholder: 'e.g. 192.168.1.51' },
  { key: 'bar_printer_port',     label: 'Bar Printer Port',     placeholder: '9100', type: 'number' },
];

const cardSt = { background: '#fff', borderRadius: 14, padding: '22px 24px', boxShadow: '0 2px 8px rgba(0,0,0,0.07)' };
const cardHdSt = { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 18, paddingBottom: 12, borderBottom: '1px solid #f1f5f9' };
const gridSt = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 };

export default function Settings() {
  const [values, setValues]     = useState({});
  const [saving, setSaving]     = useState(false);
  const [numpadOn, setNumpadOn] = useState(isNumpadEnabled());

  useEffect(() => {
    axios.get(`${API}/settings`).then(r => setValues(r.data)).catch(() => {});
  }, []);

  const toggleNumpad = () => {
    const next = !numpadOn;
    setNumpadOn(next);
    setNumpadEnabled(next);
    toast.success(next ? 'On-screen numpad enabled' : 'On-screen numpad disabled');
  };

  const set = (key, val) => setValues(p => ({ ...p, [key]: val }));

  const save = async () => {
    setSaving(true);
    try {
      await axios.post(`${API}/settings`, values);
      toast.success('Settings saved');
    } catch { toast.error('Failed to save settings'); }
    finally { setSaving(false); }
  };

  const printerType = values.receipt_printer_type || 'lan';

  return (
    <div style={{ padding: 32, maxWidth: 720, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: '#0d1b4b' }}>Settings</h2>
          <div style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>Company details, receipt and print configuration</div>
        </div>
        <button onClick={save} disabled={saving}
          style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#0d1b4b', color: '#fff', border: 'none', borderRadius: 10, padding: '10px 20px', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
          <MdSave /> {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

        {/* Company Details */}
        <div style={cardSt}>
          <div style={cardHdSt}>
            <span style={{ fontSize: 20, color: '#0d1b4b' }}><MdBusiness /></span>
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#0d1b4b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Company Details</h3>
          </div>
          <div style={gridSt}>
            {COMPANY_FIELDS.map(f => (
              <div key={f.key}>
                <label style={labelSt}>{f.label}</label>
                <input type="text" value={values[f.key] || ''} onChange={e => set(f.key, e.target.value)} placeholder={f.placeholder} style={inputSt} />
              </div>
            ))}
          </div>
        </div>

        {/* Receipt & Print */}
        <div style={cardSt}>
          <div style={cardHdSt}>
            <span style={{ fontSize: 20, color: '#0d1b4b' }}><MdPrint /></span>
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#0d1b4b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Receipt &amp; Print</h3>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

            <div style={gridSt}>
              <div>
                <label style={labelSt}>Receipt Footer</label>
                <input type="text" value={values.receipt_footer || ''} onChange={e => set('receipt_footer', e.target.value)} placeholder="Thank you for your visit!" style={inputSt} />
              </div>
              <div>
                <label style={labelSt}>Receipt Copies</label>
                <input type="number" value={values.receipt_copies || ''} onChange={e => set('receipt_copies', e.target.value)} placeholder="1" style={inputSt} />
              </div>
            </div>

            {/* Receipt Printer — USB or LAN */}
            <div style={{ background: '#f8fafc', borderRadius: 10, padding: '16px 18px', border: '1.5px solid #e2e8f0' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Receipt Printer (Bills, Payments, Lodge)
              </div>

              {/* Toggle */}
              <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                {[
                  { val: 'usb', icon: <MdUsb />, label: 'USB' },
                  { val: 'lan', icon: <MdWifi />, label: 'LAN / Network' },
                ].map(opt => (
                  <button key={opt.val} onClick={() => set('receipt_printer_type', opt.val)}
                    style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 18px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 700,
                      background: printerType === opt.val ? '#0d1b4b' : '#e2e8f0',
                      color:      printerType === opt.val ? '#fff'    : '#374151' }}>
                    {opt.icon} {opt.label}
                  </button>
                ))}
              </div>

              {/* USB fields */}
              {printerType === 'usb' && (
                <div>
                  <label style={labelSt}>Printer Port / Name</label>
                  <input type="text" value={values.receipt_printer_name || ''} onChange={e => set('receipt_printer_name', e.target.value)}
                    placeholder="e.g. USB001, COM3, LPT1, POS-80" style={inputSt} />
                  <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 5 }}>
                    Windows port name or shared printer name
                  </div>
                </div>
              )}

              {/* LAN fields */}
              {printerType === 'lan' && (
                <div style={gridSt}>
                  <div>
                    <label style={labelSt}>Printer IP</label>
                    <input type="text" value={values.receipt_printer_ip || ''} onChange={e => set('receipt_printer_ip', e.target.value)}
                      placeholder="e.g. 192.168.1.52" style={inputSt} />
                  </div>
                  <div>
                    <label style={labelSt}>Printer Port</label>
                    <input type="number" value={values.receipt_printer_port || ''} onChange={e => set('receipt_printer_port', e.target.value)}
                      placeholder="9100" style={inputSt} />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Touch / Device — per-device, not synced */}
        <div style={cardSt}>
          <div style={cardHdSt}>
            <span style={{ fontSize: 20, color: '#0d1b4b' }}><MdKeyboardHide /></span>
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#0d1b4b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>This Device</h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, color: '#0d1b4b' }}>On-screen numpad</div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                Show a floating ⌨ button that opens a number pad. Useful for touch-only POS PCs.
                This setting is saved on this device only.
              </div>
            </div>
            <button onClick={toggleNumpad}
              style={{ flexShrink: 0, padding: '10px 22px', borderRadius: 24, border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 700,
                background: numpadOn ? '#16a34a' : '#e2e8f0',
                color:      numpadOn ? '#fff'    : '#374151' }}>
              {numpadOn ? 'On' : 'Off'}
            </button>
          </div>
        </div>

        {/* Kitchen & Bar Printers */}
        <div style={cardSt}>
          <div style={cardHdSt}>
            <span style={{ fontSize: 20, color: '#0d1b4b' }}><MdPrint /></span>
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#0d1b4b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Kitchen &amp; Bar Printers</h3>
          </div>
          <div style={gridSt}>
            {KITCHEN_FIELDS.map(f => (
              <div key={f.key}>
                <label style={labelSt}>{f.label}</label>
                <input type={f.type || 'text'} value={values[f.key] || ''} onChange={e => set(f.key, e.target.value)} placeholder={f.placeholder} style={inputSt} />
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}
