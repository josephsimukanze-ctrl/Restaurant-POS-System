
import React, { useEffect, useState } from 'react';
import axios from 'axios';
import {
  MdSave,
  MdBusiness,
  MdPrint,
  MdUsb,
  MdWifi,
  MdKeyboardHide,
  MdReceipt,
  MdPercent,
} from 'react-icons/md';
import toast from '../../utils/toast';
import { isNumpadEnabled, setNumpadEnabled } from '../../components/NumPad';
import { isStrictLogoutEnabled, setStrictLogoutEnabled } from '../../utils/strictLogout';

const API = process.env.REACT_APP_API_URL || '/api';

const THEME = {
  primary: '#0F766E',
  primaryLight: '#F0FDFA',
  textMain: '#0F172A',
  textMuted: '#64748B',
  bgApp: '#F1F5F9',
  border: '#E2E8F0',
  success: '#10B981',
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
  { key: 'company_phone', label: 'Phone', placeholder: '+260 ...' },
  { key: 'company_email', label: 'Email', placeholder: 'info@example.com' },
  { key: 'company_tin', label: 'TIN / Tax No.', placeholder: 'Tax identification number' },
  { key: 'company_tagline', label: 'Tagline', placeholder: 'Lodge · Bar · Restaurant' },
];

const isEnabled = (value) => value === true || value === 'true' || value === 1 || value === '1';

function PrinterBlock({ title, prefix, values, set }) {
  const type = values[`${prefix}_printer_type`] || 'lan';

  return (
    <div style={{
      background: THEME.bgApp,
      borderRadius: 12,
      padding: '16px 18px',
      border: `1.5px solid ${THEME.border}`,
    }}>
      <div style={{
        fontSize: 12,
        fontWeight: 700,
        color: '#374151',
        marginBottom: 12,
        textTransform: 'uppercase',
        letterSpacing: '0.04em',
      }}>
        {title}
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        {[
          { val: 'usb', icon: <MdUsb />, label: 'USB' },
          { val: 'lan', icon: <MdWifi />, label: 'LAN / Network' },
        ].map((opt) => (
          <button
            type="button"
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
            placeholder="e.g. USB001"
            style={inputSt}
          />
          <div style={{ fontSize: 11, color: THEME.textMuted, marginTop: 5 }}>
            Windows port name or shared printer path
          </div>
        </div>
      )}

      {type === 'lan' && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 16,
        }}>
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

function SettingsToggle({ title, description, checked, onChange }) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 16,
    }}>
      <div>
        <div style={{ fontSize: 14, fontWeight: 600, color: THEME.textMain }}>
          {title}
        </div>
        {description && (
          <div style={{
            fontSize: 12,
            color: THEME.textMuted,
            marginTop: 4,
            lineHeight: 1.5,
          }}>
            {description}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onChange}
        style={{
          flexShrink: 0,
          padding: '10px 22px',
          borderRadius: 24,
          border: 'none',
          cursor: 'pointer',
          fontSize: 13,
          fontWeight: 700,
          background: checked ? THEME.success : '#E2E8F0',
          color: checked ? '#fff' : '#374151',
        }}
      >
        {checked ? 'On' : 'Off'}
      </button>
    </div>
  );
}

export default function Settings() {
  const [values, setValues] = useState({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [numpadOn, setNumpadOn] = useState(isNumpadEnabled());
  const [strictOn, setStrictOn] = useState(isStrictLogoutEnabled());

  useEffect(() => {
    axios
      .get(`${API}/settings`)
      .then((r) => {
        setValues({
          ...(r.data || {}),
          vat_enabled: r.data?.vat_enabled ?? 'false',
          vat_rate: r.data?.vat_rate ?? '16',
          vat_inclusive: r.data?.vat_inclusive ?? 'true',
          vat_show_on_invoice: r.data?.vat_show_on_invoice ?? 'true',
        });
      })
      .catch(() => toast.error('Failed to load settings'))
      .finally(() => setLoading(false));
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

  const set = (key, val) => {
    setValues((p) => ({ ...p, [key]: val }));
  };

  const save = async () => {
    const vatRate = Number(values.vat_rate);

    if (isEnabled(values.vat_enabled)) {
      if (!Number.isFinite(vatRate) || vatRate < 0 || vatRate > 100) {
        toast.error('Enter a valid VAT rate between 0 and 100');
        return;
      }
    }

    setSaving(true);

    try {
      const payload = {
        ...values,
        vat_enabled: isEnabled(values.vat_enabled) ? 'true' : 'false',
        vat_rate: String(Number.isFinite(vatRate) ? vatRate : 16),
        vat_inclusive: 'true',
        vat_show_on_invoice: isEnabled(values.vat_show_on_invoice) ? 'true' : 'false',
      };

      await axios.post(`${API}/settings`, payload);
      setValues(payload);
      toast.success('Settings saved successfully');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const vatOn = isEnabled(values.vat_enabled);
  const vatRate = Number(values.vat_rate ?? 16);
  const previewTotal = 100;
  const previewVat = vatOn && vatRate >= 0
    ? previewTotal * vatRate / (100 + vatRate)
    : 0;

  return (
    <div style={{
      padding: '28px 32px',
      maxWidth: 900,
      margin: '0 auto',
      background: THEME.bgApp,
      minHeight: '100%',
      fontFamily: 'Inter, system-ui, sans-serif',
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
        marginBottom: 28,
      }}>
        <div>
          <h2 style={{
            margin: 0,
            fontSize: 24,
            fontWeight: 800,
            color: THEME.textMain,
          }}>
            Settings
          </h2>
          <div style={{
            fontSize: 13,
            color: THEME.textMuted,
            marginTop: 4,
          }}>
            Company details, VAT, receipt and print configuration
          </div>
        </div>

        <button
          type="button"
          onClick={save}
          disabled={saving || loading}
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
            opacity: saving || loading ? 0.6 : 1,
          }}
        >
          <MdSave /> {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>

      {loading ? (
        <div style={cardSt}>Loading settings...</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

          {/* Company Details */}
          <div style={cardSt}>
            <div style={cardHdSt}>
              <MdBusiness style={{ fontSize: 20, color: THEME.primary }} />
              <h3 style={{
                margin: 0,
                fontSize: 14,
                fontWeight: 700,
                color: THEME.textMain,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}>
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

          {/* Tax & VAT */}
          <div style={cardSt}>
            <div style={cardHdSt}>
              <MdPercent style={{ fontSize: 20, color: THEME.primary }} />
              <h3 style={{
                margin: 0,
                fontSize: 14,
                fontWeight: 700,
                color: THEME.textMain,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}>
                Tax & VAT Configuration
              </h3>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <SettingsToggle
                title="Enable VAT"
                description="Turn VAT calculation on or off for invoices."
                checked={vatOn}
                onChange={() => set('vat_enabled', vatOn ? 'false' : 'true')}
              />

              <div style={{ height: 1, background: THEME.border }} />

              <div style={gridSt}>
                <div>
                  <label style={labelSt}>VAT Rate (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={values.vat_rate ?? '16'}
                    disabled={!vatOn}
                    onChange={(e) => set('vat_rate', e.target.value)}
                    placeholder="16"
                    style={{
                      ...inputSt,
                      opacity: vatOn ? 1 : 0.5,
                    }}
                  />
                  <div style={{
                    fontSize: 11,
                    color: THEME.textMuted,
                    marginTop: 5,
                  }}>
                    Editable percentage. Confirm the applicable rate with ZRA.
                  </div>
                </div>

                <div>
                  <label style={labelSt}>Pricing Method</label>
                  <div style={{
                    ...inputSt,
                    background: '#F8FAFC',
                    color: THEME.textMain,
                    fontWeight: 600,
                  }}>
                    VAT-inclusive
                  </div>
                  <div style={{
                    fontSize: 11,
                    color: THEME.textMuted,
                    marginTop: 5,
                  }}>
                    VAT is extracted from the existing selling price.
                  </div>
                </div>
              </div>

              <SettingsToggle
                title="Show VAT separately on invoices"
                description="Display the VAT rate and VAT amount as separate invoice lines."
                checked={isEnabled(values.vat_show_on_invoice)}
                onChange={() => set(
                  'vat_show_on_invoice',
                  isEnabled(values.vat_show_on_invoice) ? 'false' : 'true'
                )}
              />

              <div style={{
                background: THEME.primaryLight,
                border: `1px solid ${THEME.border}`,
                borderRadius: 12,
                padding: 16,
              }}>
                <div style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: THEME.textMain,
                  marginBottom: 10,
                }}>
                  VAT Calculation Preview
                </div>

                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginBottom: 7,
                  fontSize: 13,
                }}>
                  <span style={{ color: THEME.textMuted }}>Customer total</span>
                  <strong>K100.00</strong>
                </div>

                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginBottom: 7,
                  fontSize: 13,
                }}>
                  <span style={{ color: THEME.textMuted }}>
                    VAT ({vatOn && Number.isFinite(vatRate) ? vatRate : 0}%)
                  </span>
                  <strong style={{ color: THEME.success }}>
                    K{(vatOn ? previewVat : 0).toFixed(2)}
                  </strong>
                </div>

                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  borderTop: `1px solid ${THEME.border}`,
                  paddingTop: 9,
                  marginTop: 9,
                  fontSize: 13,
                }}>
                  <span style={{ fontWeight: 700 }}>Amount excluding VAT</span>
                  <strong>
                    K{(previewTotal - (vatOn ? previewVat : 0)).toFixed(2)}
                  </strong>
                </div>

                <div style={{
                  fontSize: 11,
                  color: THEME.textMuted,
                  marginTop: 10,
                }}>
                  Example only. VAT is extracted from the K100 selling price;
                  the customer's payable total remains K100.
                </div>
              </div>
            </div>
          </div>

          {/* Receipt & Print */}
          <div style={cardSt}>
            <div style={cardHdSt}>
              <MdPrint style={{ fontSize: 20, color: THEME.primary }} />
              <h3 style={{
                margin: 0,
                fontSize: 14,
                fontWeight: 700,
                color: THEME.textMain,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}>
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

              <PrinterBlock
                title="Receipt Printer (Bills, Payments, Lodge)"
                prefix="receipt"
                values={values}
                set={set}
              />
            </div>
          </div>

          {/* This Device */}
          <div style={cardSt}>
            <div style={cardHdSt}>
              <MdKeyboardHide style={{ fontSize: 20, color: THEME.primary }} />
              <h3 style={{
                margin: 0,
                fontSize: 14,
                fontWeight: 700,
                color: THEME.textMain,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}>
                This Device
              </h3>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <SettingsToggle
                title="On-screen numpad"
                description="Show a floating keyboard button for touch-only POS PCs. Saved on this device only."
                checked={numpadOn}
                onChange={toggleNumpad}
              />

              <div style={{ height: 1, background: THEME.border }} />

              <SettingsToggle
                title="Strict logout mode"
                description="Sign the user out after Send Order, Add Items, Print Bill, Confirm Payment and Check-In. Saved on this device only."
                checked={strictOn}
                onChange={toggleStrict}
              />
            </div>
          </div>

          {/* Kitchen & Bar Printers */}
          <div style={cardSt}>
            <div style={cardHdSt}>
              <MdPrint style={{ fontSize: 20, color: THEME.primary }} />
              <h3 style={{
                margin: 0,
                fontSize: 14,
                fontWeight: 700,
                color: THEME.textMain,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}>
                Kitchen & Bar Printers
              </h3>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <PrinterBlock
                title="Kitchen Printer"
                prefix="kitchen"
                values={values}
                set={set}
              />
              <PrinterBlock
                title="Bar Printer"
                prefix="bar"
                values={values}
                set={set}
              />
            </div>
          </div>

        </div>
      )}
    </div>
  );
}
