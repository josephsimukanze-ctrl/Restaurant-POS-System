import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdSave, MdBusiness, MdPrint } from 'react-icons/md';
import toast from '../../utils/toast';

const API = process.env.REACT_APP_API_URL || '/api';

const inputSt = { width: '100%', padding: '10px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box' };
const labelSt = { fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 };

const FIELDS = [
  {
    group: 'Company Details',
    icon: <MdBusiness />,
    items: [
      { key: 'company_name',    label: 'Company Name',    placeholder: 'SIDAN Lodge, Bar & Restaurant' },
      { key: 'company_address', label: 'Address',         placeholder: 'Street, City, Country' },
      { key: 'company_phone',   label: 'Phone',           placeholder: '+251 ...' },
      { key: 'company_email',   label: 'Email',           placeholder: 'info@example.com' },
      { key: 'company_tin',     label: 'TIN / Tax No.',   placeholder: 'Tax identification number' },
      { key: 'company_tagline', label: 'Tagline',         placeholder: 'Lodge · Bar · Restaurant' },
    ],
  },
  {
    group: 'Receipt & Print',
    icon: <MdPrint />,
    items: [
      { key: 'receipt_footer',  label: 'Receipt Footer',  placeholder: 'Thank you for your visit!' },
      { key: 'printer_port',    label: 'Billing Printer Port', placeholder: 'e.g. USB001, COM3, LPT1' },
      { key: 'receipt_copies',  label: 'Receipt Copies',  placeholder: '1', type: 'number' },
    ],
  },
  {
    group: 'Kitchen & Bar Printers',
    icon: <MdPrint />,
    items: [
      { key: 'kitchen_printer_ip',   label: 'Kitchen Printer IP',   placeholder: 'e.g. 192.168.1.50' },
      { key: 'kitchen_printer_port', label: 'Kitchen Printer Port', placeholder: '9100', type: 'number' },
      { key: 'bar_printer_ip',       label: 'Bar Printer IP',       placeholder: 'e.g. 192.168.1.51' },
      { key: 'bar_printer_port',     label: 'Bar Printer Port',     placeholder: '9100', type: 'number' },
    ],
  },
];

export default function Settings() {
  const [values, setValues] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    axios.get(`${API}/settings`).then(r => setValues(r.data)).catch(() => {});
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      await axios.post(`${API}/settings`, values);
      toast.success('Settings saved');
    } catch { toast.error('Failed to save settings'); }
    finally { setSaving(false); }
  };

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
        {FIELDS.map(group => (
          <div key={group.group} style={{ background: '#fff', borderRadius: 14, padding: '22px 24px', boxShadow: '0 2px 8px rgba(0,0,0,0.07)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 18, paddingBottom: 12, borderBottom: '1px solid #f1f5f9' }}>
              <span style={{ fontSize: 20, color: '#0d1b4b' }}>{group.icon}</span>
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#0d1b4b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{group.group}</h3>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
              {group.items.map(field => (
                <div key={field.key}>
                  <label style={labelSt}>{field.label}</label>
                  <input
                    type={field.type || 'text'}
                    value={values[field.key] || ''}
                    onChange={e => setValues(p => ({ ...p, [field.key]: e.target.value }))}
                    placeholder={field.placeholder}
                    style={inputSt}
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
