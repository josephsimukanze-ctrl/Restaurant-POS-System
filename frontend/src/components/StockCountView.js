import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MdSave, MdCheck } from 'react-icons/md';
import toast from '../utils/toast';

const API = process.env.REACT_APP_API_URL || '/api';

export default function StockCountView({ location, color }) {
  const [ingredients, setIngredients] = useState([]);
  const [counts, setCounts] = useState({});
  const [saving, setSaving] = useState(false);
  const [posted, setPosted] = useState(false);
  const locationLabel = location.charAt(0).toUpperCase() + location.slice(1);
  const stockField = location + '_stock';

  useEffect(() => {
    axios.get(`${API}/inventory?location=${location}`)
      .then(r => {
        const ing = r.data.filter(i => i.status === 'Active');
        setIngredients(ing);
        const init = {};
        ing.forEach(i => { init[i.id] = ''; });
        setCounts(init);
      }).catch(() => {});
  }, [location]);

  const submit = async () => {
    setSaving(true);
    try {
      const items = ingredients.map(i => ({
        ingredient_id: i.id,
        physical_qty:  parseFloat(counts[i.id] || i[stockField] || 0),
      }));
      await axios.post(`${API}/stock-counts`, { location, items });
      setPosted(true);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error posting count');
    } finally { setSaving(false); }
  };

  if (posted) {
    return (
      <div style={{ padding: 32, textAlign: 'center' }}>
        <MdCheck style={{ fontSize: 64, color: '#10b981', marginBottom: 12 }} />
        <h3 style={{ color: '#1e293b' }}>Stock Count Posted</h3>
        <p style={{ color: '#64748b' }}>{locationLabel} stock has been updated to match physical count.</p>
        <button onClick={() => setPosted(false)} style={{ marginTop: 12, padding: '10px 24px', background: color, color: '#fff', border: 'none', borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
          Start New Count
        </button>
      </div>
    );
  }

  return (
    <div style={{ padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <h2 style={{ margin: 0, fontSize: 22, color: '#1e293b' }}>{locationLabel} — End of Day Stock Count</h2>
        <button onClick={submit} disabled={saving || ingredients.length === 0}
          style={{ display: 'flex', alignItems: 'center', gap: 6, background: color, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 20px', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
          <MdSave /> {saving ? 'Posting...' : 'Post Count'}
        </button>
      </div>
      <p style={{ color: '#64748b', fontSize: 14, margin: '0 0 24px' }}>
        Enter the physical count for each ingredient. Leave blank to keep the system quantity. Variance will be calculated and stock adjusted automatically.
      </p>

      <div style={{ background: '#fff', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#f8fafc' }}>
              {['Ingredient', 'Unit', 'System Qty', 'Physical Count', 'Variance'].map(h => (
                <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ingredients.length === 0 && (
              <tr><td colSpan={5} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>No ingredients found for {locationLabel}</td></tr>
            )}
            {ingredients.map(ing => {
              const systemQty   = parseFloat(ing[stockField] || 0);
              const physicalQty = counts[ing.id] !== '' ? parseFloat(counts[ing.id] || 0) : systemQty;
              const variance    = physicalQty - systemQty;
              const hasEntry    = counts[ing.id] !== '';
              return (
                <tr key={ing.id} style={{ borderBottom: '1px solid #f1f5f9', background: hasEntry && variance !== 0 ? (variance < 0 ? '#fff7ed' : '#f0fdf4') : 'transparent' }}>
                  <td style={{ padding: '10px 16px', fontWeight: 600, color: '#1e293b', fontSize: 14 }}>{ing.name}</td>
                  <td style={{ padding: '10px 16px', fontSize: 13, color: '#64748b' }}>{ing.unit}</td>
                  <td style={{ padding: '10px 16px', fontSize: 14, color: '#374151', fontWeight: 500 }}>{systemQty.toFixed(3)}</td>
                  <td style={{ padding: '10px 16px' }}>
                    <input
                      type="number" min="0" step="0.001"
                      value={counts[ing.id]}
                      onChange={e => setCounts(p => ({ ...p, [ing.id]: e.target.value }))}
                      placeholder={systemQty.toFixed(3)}
                      style={{ width: 110, padding: '7px 10px', border: `1px solid ${hasEntry ? color : '#d1d5db'}`, borderRadius: 7, fontSize: 14, outline: 'none', background: hasEntry ? '#f8faff' : '#fff' }}
                    />
                  </td>
                  <td style={{ padding: '10px 16px', fontSize: 14, fontWeight: 700, color: !hasEntry ? '#94a3b8' : variance < 0 ? '#dc2626' : variance > 0 ? '#16a34a' : '#64748b' }}>
                    {!hasEntry ? '—' : variance === 0 ? '✓ 0' : `${variance > 0 ? '+' : ''}${variance.toFixed(3)}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
