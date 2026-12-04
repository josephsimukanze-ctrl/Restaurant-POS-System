import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdSave, MdBusiness, MdPrint, MdUsb, MdWifi, MdKeyboardHide } from 'react-icons/md';
import toast from '../../utils/toast';
import { isNumpadEnabled, setNumpadEnabled } from '../../components/NumPad';
import { isStrictLogoutEnabled, setStrictLogoutEnabled } from '../../utils/strictLogout';

const API = process.env.REACT_APP_API_URL || '/api';

const THEME = {
  primary:      '#0F766E',
  primaryLight: '#F0FDFA',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  bgApp:        '#F1F5F9',
  border:       '#E2E8F0',
  success:      '#10B981',
};

const inputSt = {
  width: '100%',
  padding: '11px 14px',
  border: `1.5px solid ${THEME.border}`,
  borderRadius: 10,
  fontSize: 14,
  outline: 'none',
  boxSizing: 'border-box',
};
const labelSt = {
  fontSize: 12,
  fontWeight: 600,
  color: '#374151',
  display: 'block',
  marginBottom: 5,
};

const COMPANY_FIELDS = [
  { key: 'company_name', label: 'Company Name', placeholder: 'SIDAN Lodge, Bar & Restaurant' },
  { key: 'company_address', label: 'Address', placeholder: 'Street, City, Country' },
  { key: 'company_phone', label: 'Phone', placeholder: '+251 ...' },
  { key: 'company_email', label: 'Email', placeholder: 'info@example.com' },
  { key: 'company_tin', label: 'TIN / Tax No.', placeholder: 'Tax identification number' },
  { key: 'company_tagline', label: 'Tagline', placeholder: 'Lodge · Bar · Restaurant' },
];

function PrinterBlock({ title, prefix, values, set }) {
  const type = values[`${prefix}_printer_type`] || 'lan';
  return (
    <div
      style={{
        background: THEME.bgApp,
        borderRadius: 12,
        padding: '16px 18px',
        border: `1.5px solid ${THEME.border}`,
      }}
    >
      <div
        style={{
          fontSize: 12,
          fontWeight: 700,
          color: '#374151',
          marginBottom: 12,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
        }}
      >
        {title}
      </div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        {[
          { val: 'usb', icon: <MdUsb />, label: 'USB' },
          { val: 'lan', icon: <MdWifi />, label: 'LAN / Network' },
        ].map((opt) => (
          <button
            key={opt.val}
            onClick={() => set(`${prefix}_printer_type`, opt.val)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 18px',
              borderRadius: 8,
              border: 'none',
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 700,
              background: type === opt.val ? THEME.primary : '#E2E8F0',
              color: type === opt.val ? '#fff' : '#374151',
            }}
          >
            {opt.icon} {opt.label}
          </button>
        ))}
      </div>

      {type === 'usb' && (
        <div>
          <label style={labelSt}>Printer Port / Name</label>
          <input
            type="text"
            value={values[`${prefix}_printer_name`] || ''}
            onChange={(e) => set(`${prefix}_printer_name`, e.target.value)}
            placeholder="e.g. \\localhost\POS802 or USB001"
            style={inputSt}
          />
          <div style={{ fontSize: 11, color: THEME.textMuted, marginTop: 5 }}>
            Windows port name or shared printer path
          </div>
        </div>
      )}

      {type === 'lan' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
          <div>
            <label style={labelSt}>Printer IP</label>
            <input
              type="text"
              value={values[`${prefix}_printer_ip`] || ''}
              onChange={(e) => set(`${prefix}_printer_ip`, e.target.value)}
              placeholder="e.g. 192.168.1.50"
              style={inputSt}
            />
          </div>
          <div>
            <label style={labelSt}>Printer Port</label>
            <input
              type="number"
              value={values[`${prefix}_printer_port`] || ''}
              onChange={(e) => set(`${prefix}_printer_port`, e.target.value)}
              placeholder="9100"
              style={inputSt}
            />
          </div>
        </div>
      )}
    </div>
  );
}

const cardSt = {
  background: '#fff',
  borderRadius: 16,
  padding: '22px 24px',
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  border: `1px solid ${THEME.border}`,
};
const cardHdSt = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  marginBottom: 18,
  paddingBottom: 12,
  borderBottom: `1px solid ${THEME.border}`,
};
const gridSt = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
  gap: 16,
};

export default function Settings() {
  const [values, setValues] = useState({});
  const [saving, setSaving] = useState(false);
  const [numpadOn, setNumpadOn] = useState(isNumpadEnabled());
  const [strictOn, setStrictOn] = useState(isStrictLogoutEnabled());

  useEffect(() => {
    axios
      .get(`${API}/settings`)
      .then((r) => setValues(r.data || {}))
      .catch(() => {});
  }, []);

  const toggleNumpad = () => {
    const next = !numpadOn;
    setNumpadOn(next);
    setNumpadEnabled(next);
    toast.success(next ? 'On-screen numpad enabled' : 'On-screen numpad disabled');
  };

  const toggleStrict = () => {
    const next = !strictOn;
    setStrictOn(next);
    setStrictLogoutEnabled(next);
    toast.success(next ? 'Strict logout enabled' : 'Strict logout disabled');
  };

  const set = (key, val) => setValues((p) => ({ ...p, [key]: val }));

  const save = async () => {
    setSaving(true);
    try {
      await axios.post(`${API}/settings`, values);
      toast.success('Settings saved');
    } catch {
      toast.error('Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        padding: '28px 32px',
        maxWidth: 760,
        margin: '0 auto',
        background: THEME.bgApp,
        minHeight: '100%',
        fontFamily: 'Inter, system-ui, sans-serif',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: THEME.textMain }}>Settings</h2>
          <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 4 }}>
            Company details, receipt and print configuration
          </div>
        </div>
        <button
          onClick={save}
          disabled={saving}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            background: THEME.primary,
            color: '#fff',
            border: 'none',
            borderRadius: 10,
            padding: '10px 20px',
            fontSize: 14,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <MdSave /> {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Company Details */}
        <div style={cardSt}>
          <div style={cardHdSt}>
            <span style={{ fontSize: 20, color: THEME.primary }}>
              <MdBusiness />
            </span>
            <h3
              style={{
                margin: 0,
                fontSize: 14,
                fontWeight: 700,
                color: THEME.textMain,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}
            >
              Company Details
            </h3>
          </div>
          <div style={gridSt}>
            {COMPANY_FIELDS.map((f) => (
              <div key={f.key}>
                <label style={labelSt}>{f.label}</label>
                <input
                  type="text"
                  value={values[f.key] || ''}
                  onChange={(e) => set(f.key, e.target.value)}
                  placeholder={f.placeholder}
                  style={inputSt}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Receipt & Print */}
        <div style={cardSt}>
          <div style={cardHdSt}>
            <span style={{ fontSize: 20, color: THEME.primary }}>
              <MdPrint />
            </span>
            <h3
              style={{
                margin: 0,
                fontSize: 14,
                fontWeight: 700,
                color: THEME.textMain,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}
            >
              Receipt & Print
            </h3>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={gridSt}>
              <div>
                <label style={labelSt}>Receipt Footer</label>
                <input
                  type="text"
                  value={values.receipt_footer || ''}
                  onChange={(e) => set('receipt_footer', e.target.value)}
                  placeholder="Thank you for your visit!"
                  style={inputSt}
                />
              </div>
              <div>
                <label style={labelSt}>Receipt Copies</label>
                <input
                  type="number"
                  value={values.receipt_copies || ''}
                  onChange={(e) => set('receipt_copies', e.target.value)}
                  placeholder="1"
                  style={inputSt}
                />
              </div>
            </div>
            <PrinterBlock title="Receipt Printer (Bills, Payments, Lodge)" prefix="receipt" values={values} set={set} />
          </div>
        </div>

        {/* This Device */}
        <div style={cardSt}>
          <div style={cardHdSt}>
            <span style={{ fontSize: 20, color: THEME.primary }}>
              <MdKeyboardHide />
            </span>
            <h3
              style={{
                margin: 0,
                fontSize: 14,
                fontWeight: 700,
                color: THEME.textMain,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}
            >
              This Device
            </h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, color: THEME.textMain }}>On-screen numpad</div>
              <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 4 }}>
                Show a floating ⌨ button that opens a number pad. Useful for touch-only POS PCs.
                This setting is saved on this device only.
              </div>
            </div>
            <button
              onClick={toggleNumpad}
              style={{
                flexShrink: 0,
                padding: '10px 22px',
                borderRadius: 24,
                border: 'none',
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: 700,
                background: numpadOn ? THEME.success : '#E2E8F0',
                color: numpadOn ? '#fff' : '#374151',
              }}
            >
              {numpadOn ? 'On' : 'Off'}
            </button>
          </div>

          <div style={{ height: 1, background: THEME.border, margin: '16px 0' }} />

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, color: THEME.textMain }}>Strict logout mode</div>
              <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 4 }}>
                Sign the user out after every Send Order, Add Items, Print Bill, Confirm Payment,
                and Check-In. Useful for shared front-desk / cashier PCs. Saved on this device only.
              </div>
            </div>
            <button
              onClick={toggleStrict}
              style={{
                flexShrink: 0,
                padding: '10px 22px',
                borderRadius: 24,
                border: 'none',
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: 700,
                background: strictOn ? THEME.success : '#E2E8F0',
                color: strictOn ? '#fff' : '#374151',
              }}
            >
              {strictOn ? 'On' : 'Off'}
            </button>
          </div>
        </div>

        {/* Kitchen & Bar Printers */}
        <div style={cardSt}>
          <div style={cardHdSt}>
            <span style={{ fontSize: 20, color: THEME.primary }}>
              <MdPrint />
            </span>
            <h3
              style={{
                margin: 0,
                fontSize: 14,
                fontWeight: 700,
                color: THEME.textMain,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}
            >
              Kitchen & Bar Printers
            </h3>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <PrinterBlock title="Kitchen Printer" prefix="kitchen" values={values} set={set} />
            <PrinterBlock title="Bar Printer" prefix="bar" values={values} set={set} />
          </div>
        </div>
      </div>
    </div>
  );
}