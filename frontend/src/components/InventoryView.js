import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { MdRefresh, MdSearch, MdWarning, MdInventory2, MdErrorOutline, MdTableChart } from 'react-icons/md';
import { MOVEMENT_META, refLabel } from './BinCardModal';

const API = process.env.REACT_APP_API_URL || '/api';

const firstOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
const todayStr = new Date().toISOString().slice(0, 10);

const THEME = {
  primary:      '#0F766E',
  primaryLight: '#F0FDFA',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  textLight:    '#94A3B8',
  bgApp:        '#F1F5F9',
  border:       '#E2E8F0',
  success:      '#10B981',
  successLight: '#ECFDF5',
  warning:      '#F59E0B',
  warningLight: '#FFFBEB',
  warningBdr:   '#FDE68A',
  danger:       '#EF4444',
  dangerLight:  '#FEF2F2',
  dangerBdr:    '#FECACA',
  blue:         '#3B82F6',
  blueLight:    '#EFF6FF',
};

function StatCard({ icon, label, value, color }) {
  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 14,
        padding: '16px 18px',
        flex: '1 1 0',
        minWidth: 150,
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        border: `1px solid ${THEME.border}`,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: 4,
          background: color,
          borderRadius: '14px 0 0 14px',
        }}
      />
      <div
        style={{
          width: 38,
          height: 38,
          borderRadius: 10,
          background: `${color}18`,
          color,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 18,
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
      <div>
        <div style={{ fontSize: 22, fontWeight: 800, color: THEME.textMain, lineHeight: 1.15 }}>
          {value}
        </div>
        <div style={{ fontSize: 12, color: THEME.textMuted, fontWeight: 500, marginTop: 2 }}>
          {label}
        </div>
      </div>
    </div>
  );
}

export default function InventoryView({ location, color, title }) {
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('inventory');

  const [bcIngredient, setBcIngredient] = useState(null);
  const [bcFrom, setBcFrom] = useState(firstOfMonth);
  const [bcTo, setBcTo] = useState(todayStr);
  const [bcMovements, setBcMovements] = useState([]);
  const [bcOpeningBal, setBcOpeningBal] = useState(0);
  const [bcLoading, setBcLoading] = useState(false);
  const [bcSearch, setBcSearch] = useState('');
  const [bcDropOpen, setBcDropOpen] = useState(false);

  const stockField = location + '_stock';
  const accent = color || THEME.primary;

  const load = () => {
    setLoading(true);
    const url = location ? `${API}/inventory?location=${location}` : `${API}/inventory`;
    axios
      .get(url)
      .then((r) => setRows(r.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [location]);

  const loadBinCard = useCallback(
    (ingredient, from, to) => {
      if (!ingredient) return;
      setBcLoading(true);
      axios
        .get(`${API}/inventory/${ingredient.id}/movements?location=${location}&from=${from}&to=${to}`)
        .then((r) => {
          setBcMovements(r.data.rows || []);
          setBcOpeningBal(parseFloat(r.data.opening_balance || 0));
        })
        .catch(() => {})
        .finally(() => setBcLoading(false));
    },
    [location]
  );

  const selectIngredient = (ingredient) => {
    setBcIngredient(ingredient);
    setBcSearch(ingredient.name);
    setBcMovements([]);
    setBcOpeningBal(0);
    loadBinCard(ingredient, bcFrom, bcTo);
  };

  const handleDoubleClick = (row) => {
    setTab('bincard');
    selectIngredient(row);
  };

  const filtered = rows.filter(
    (r) =>
      r.name.toLowerCase().includes(search.toLowerCase()) ||
      (r.category_name || '').toLowerCase().includes(search.toLowerCase())
  );
  const totalItems = rows.length;
  const lowStock = rows.filter((r) => r.reorder_level > 0 && r[stockField] <= r.reorder_level);
  const outOfStock = rows.filter((r) => r[stockField] <= 0);

  let running = bcOpeningBal;
  const bcRows = bcMovements.map((m) => {
    running += m.qty;
    return { ...m, balance: running };
  });
  const totalOut = bcMovements.filter((m) => m.qty < 0).reduce((s, m) => s + Math.abs(m.qty), 0);
  const totalInOnly = bcMovements
    .filter((m) => m.movement_type === 'grn' || m.movement_type === 'siv_in')
    .reduce((s, m) => s + m.qty, 0);
  const closingBal = bcRows.length > 0 ? bcRows[bcRows.length - 1].balance : bcOpeningBal;
  const currentStock = parseFloat(bcIngredient?.[stockField] || 0);

  const inputStyle = {
    height: 40,
    boxSizing: 'border-box',
    padding: '0 14px',
    border: `1.5px solid ${THEME.border}`,
    borderRadius: 10,
    fontSize: 13.5,
    outline: 'none',
    background: '#fff',
    color: THEME.textMain,
  };

  const tabStyle = (active) => ({
    padding: '10px 20px',
    border: 'none',
    background: 'none',
    cursor: 'pointer',
    fontSize: 14,
    fontWeight: 700,
    color: active ? THEME.textMain : THEME.textMuted,
    borderBottom: active ? `3px solid ${accent}` : '3px solid transparent',
    marginBottom: -2,
  });

  return (
    <div
      style={{
        padding: '28px 32px',
        fontFamily: 'Inter, system-ui, sans-serif',
        background: THEME.bgApp,
        minHeight: '100%',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          marginBottom: 20,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <h2
            style={{
              margin: 0,
              fontSize: 24,
              fontWeight: 800,
              color: THEME.textMain,
              letterSpacing: '-0.02em',
            }}
          >
            {title}
          </h2>
          <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 4 }}>
            {totalItems} active ingredient{totalItems !== 1 ? 's' : ''} · Double-click any row to open its bin card
          </div>
        </div>
        <button
          onClick={() => (tab === 'inventory' ? load() : loadBinCard(bcIngredient, bcFrom, bcTo))}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            background: '#fff',
            border: `1px solid ${THEME.border}`,
            borderRadius: 10,
            padding: '0 16px',
            height: 40,
            fontSize: 13.5,
            cursor: 'pointer',
            color: THEME.textMain,
            fontWeight: 600,
          }}
        >
          <MdRefresh /> Refresh
        </button>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: `2px solid ${THEME.border}`, marginBottom: 24 }}>
        <button style={tabStyle(tab === 'inventory')} onClick={() => setTab('inventory')}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <MdInventory2 size={16} /> Inventory
          </span>
        </button>
        <button style={tabStyle(tab === 'bincard')} onClick={() => setTab('bincard')}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <MdTableChart size={16} /> Bin Card
          </span>
        </button>
      </div>

      {/* INVENTORY TAB */}
      {tab === 'inventory' && (
        <>
          <div style={{ display: 'flex', gap: 14, marginBottom: 20, flexWrap: 'wrap' }}>
            <StatCard icon={<MdInventory2 />} label="Total Ingredients" value={totalItems} color={THEME.textMain} />
            <StatCard icon={<MdWarning />} label="Low Stock" value={lowStock.length} color={THEME.warning} />
            <StatCard icon={<MdErrorOutline />} label="Out of Stock" value={outOfStock.length} color={THEME.danger} />
          </div>

          {lowStock.length > 0 && (
            <div
              style={{
                background: THEME.warningLight,
                border: `1px solid ${THEME.warningBdr}`,
                borderRadius: 14,
                padding: '14px 18px',
                marginBottom: 20,
                display: 'flex',
                alignItems: 'flex-start',
                gap: 12,
              }}
            >
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <MdWarning style={{ color: THEME.warning, fontSize: 18 }} />
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: THEME.warning, marginBottom: 4 }}>
                  Low Stock Alert
                </div>
                <div style={{ fontSize: 12.5, color: '#92400E', lineHeight: 1.5 }}>
                  {lowStock
                    .map((r) => `${r.name} (${parseFloat(r[stockField] || 0).toFixed(2)} ${r.unit})`)
                    .join(' · ')}
                </div>
              </div>
            </div>
          )}

          <div style={{ position: 'relative', marginBottom: 20, maxWidth: 360 }}>
            <MdSearch
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: THEME.textLight,
                fontSize: 18,
              }}
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ingredients…"
              style={{ ...inputStyle, paddingLeft: 40, width: '100%' }}
            />
          </div>

          <div
            style={{
              background: '#fff',
              borderRadius: 16,
              boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
              border: `1px solid ${THEME.border}`,
              overflow: 'hidden',
            }}
          >
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: THEME.textMain }}>
                  {['Ingredient', 'Category', 'Unit', 'Stock on Hand', 'Avg Cost', 'Stock Value', 'Reorder Level', 'Status'].map(
                    (label, i) => (
                      <th
                        key={i}
                        style={{
                          padding: '13px 16px',
                          textAlign: i > 2 && i < 7 ? 'right' : i === 7 ? 'center' : 'left',
                          fontSize: 11,
                          fontWeight: 700,
                          color: THEME.textLight,
                          letterSpacing: '0.04em',
                          textTransform: 'uppercase',
                        }}
                      >
                        {label}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr>
                    <td colSpan={8} style={{ padding: '48px', textAlign: 'center', color: THEME.textMuted }}>
                      Loading…
                    </td>
                  </tr>
                )}
                {!loading && filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} style={{ padding: '48px', textAlign: 'center', color: THEME.textMuted }}>
                      No ingredients found
                    </td>
                  </tr>
                )}
                {filtered.map((row) => {
                  const stock = parseFloat(row[stockField] || 0);
                  const avgCost = parseFloat(row.avg_cost || 0);
                  const value = stock * avgCost;
                  const isOut = stock <= 0;
                  const isLow = !isOut && row.reorder_level > 0 && stock <= row.reorder_level;

                  return (
                    <tr
                      key={row.id}
                      onDoubleClick={() => handleDoubleClick(row)}
                      title="Double-click to view bin card"
                      style={{
                        borderBottom: `1px solid ${THEME.border}`,
                        background: isOut ? THEME.dangerLight : isLow ? THEME.warningLight : 'transparent',
                        cursor: 'pointer',
                      }}
                    >
                      <td style={{ padding: '12px 16px', fontWeight: 600, fontSize: 14 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span>{row.name}</span>
                          {isOut && (
                            <span
                              style={{
                                fontSize: 10,
                                background: THEME.dangerLight,
                                color: THEME.danger,
                                border: `1px solid ${THEME.dangerBdr}`,
                                padding: '2px 8px',
                                borderRadius: 20,
                                fontWeight: 700,
                              }}
                            >
                              OUT
                            </span>
                          )}
                          {isLow && (
                            <span
                              style={{
                                fontSize: 10,
                                background: THEME.warningLight,
                                color: THEME.warning,
                                border: `1px solid ${THEME.warningBdr}`,
                                padding: '2px 8px',
                                borderRadius: 20,
                                fontWeight: 700,
                              }}
                            >
                              LOW
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: 13, color: THEME.textMuted }}>
                        {row.category_name || '—'}
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: 13 }}>{row.unit}</td>
                      <td
                        style={{
                          padding: '12px 16px',
                          fontSize: 14,
                          fontWeight: 700,
                          color: isOut ? THEME.danger : isLow ? THEME.warning : accent,
                          textAlign: 'right',
                        }}
                      >
                        {stock.toFixed(3)}
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: 13, textAlign: 'right' }}>
                        ${avgCost.toFixed(4)}
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: 13, fontWeight: 600, textAlign: 'right' }}>
                        ${value.toFixed(2)}
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: 13, color: THEME.textMuted, textAlign: 'right' }}>
                        {row.reorder_level > 0 ? row.reorder_level : '—'}
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                        <span
                          style={{
                            background: row.status === 'Active' ? THEME.successLight : THEME.bgApp,
                            color: row.status === 'Active' ? THEME.success : THEME.textMuted,
                            padding: '3px 10px',
                            borderRadius: 20,
                            fontSize: 11.5,
                            fontWeight: 700,
                          }}
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {filtered.length > 0 && (
                <tfoot>
                  <tr style={{ background: '#F8FAFC', borderTop: `2px solid ${THEME.border}` }}>
                    <td
                      colSpan={5}
                      style={{
                        padding: '12px 16px',
                        fontSize: 12,
                        fontWeight: 700,
                        color: THEME.textMuted,
                        textTransform: 'uppercase',
                      }}
                    >
                      Total Stock Value · {filtered.length} item{filtered.length !== 1 ? 's' : ''}
                    </td>
                    <td
                      style={{
                        padding: '12px 16px',
                        fontSize: 15,
                        fontWeight: 800,
                        color: accent,
                        textAlign: 'right',
                      }}
                    >
                      $
                      {filtered
                        .reduce((s, r) => s + parseFloat(r[stockField] || 0) * parseFloat(r.avg_cost || 0), 0)
                        .toFixed(2)}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </>
      )}

      {/* BIN CARD TAB */}
      {tab === 'bincard' && (
        <div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 20 }}>
            <div style={{ position: 'relative' }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: THEME.textMuted, marginBottom: 6 }}>
                Ingredient
              </div>
              <input
                type="text"
                value={bcSearch}
                placeholder="Type to search…"
                autoComplete="off"
                onChange={(e) => {
                  setBcSearch(e.target.value);
                  setBcDropOpen(true);
                }}
                onFocus={() => setBcDropOpen(true)}
                onBlur={() => setTimeout(() => setBcDropOpen(false), 150)}
                style={{ ...inputStyle, minWidth: 260 }}
              />
              {bcDropOpen &&
                (() => {
                  const terms = bcSearch.toLowerCase().split(' ').filter(Boolean);
                  const matches = rows.filter(
                    (r) =>
                      terms.length === 0 ||
                      terms.every(
                        (t) =>
                          r.name.toLowerCase().includes(t) ||
                          (r.category_name || '').toLowerCase().includes(t)
                      )
                  );
                  return matches.length > 0 ? (
                    <div
                      style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        right: 0,
                        background: '#fff',
                        border: `1px solid ${THEME.border}`,
                        borderRadius: 10,
                        boxShadow: '0 4px 16px rgba(0,0,0,0.1)',
                        zIndex: 100,
                        maxHeight: 220,
                        overflowY: 'auto',
                        marginTop: 4,
                      }}
                    >
                      {matches.map((r) => (
                        <div
                          key={r.id}
                          onMouseDown={() => {
                            selectIngredient(r);
                            setBcSearch(r.name);
                            setBcDropOpen(false);
                          }}
                          style={{
                            padding: '10px 14px',
                            cursor: 'pointer',
                            fontSize: 13,
                            fontWeight: bcIngredient?.id === r.id ? 700 : 400,
                          }}
                        >
                          {r.name}
                          {r.category_name && (
                            <span style={{ fontSize: 11, color: THEME.textLight, marginLeft: 6 }}>
                              {r.category_name}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : null;
                })()}
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: THEME.textMuted, marginBottom: 6 }}>From</div>
              <input
                type="date"
                value={bcFrom}
                onChange={(e) => {
                  setBcFrom(e.target.value);
                  loadBinCard(bcIngredient, e.target.value, bcTo);
                }}
                style={inputStyle}
              />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: THEME.textMuted, marginBottom: 6 }}>To</div>
              <input
                type="date"
                value={bcTo}
                onChange={(e) => {
                  setBcTo(e.target.value);
                  loadBinCard(bcIngredient, bcFrom, e.target.value);
                }}
                style={inputStyle}
              />
            </div>
          </div>

          {bcIngredient && (
            <div style={{ marginBottom: 18 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: accent, textTransform: 'uppercase', letterSpacing: 1 }}>
                Bin Card · {location.charAt(0).toUpperCase() + location.slice(1)}
              </div>
              <div style={{ fontSize: 20, fontWeight: 800, color: THEME.textMain, marginTop: 4 }}>
                {bcIngredient.name}
              </div>
              <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 2 }}>
                Unit: <b>{bcIngredient.unit}</b> · Category: <b>{bcIngredient.category_name || '—'}</b>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
            {[
              { label: 'Opening Balance', value: bcOpeningBal.toFixed(3), c: THEME.blue },
              { label: 'Total In', value: totalInOnly.toFixed(3), c: THEME.success },
              { label: 'Total Out', value: totalOut.toFixed(3), c: THEME.danger },
              { label: 'Closing Balance', value: closingBal.toFixed(3), c: accent },
              { label: 'Current Stock', value: currentStock.toFixed(3), c: THEME.textMuted },
            ].map((s) => (
              <div
                key={s.label}
                style={{
                  background: '#fff',
                  border: `1px solid ${THEME.border}`,
                  borderRadius: 14,
                  padding: '14px 16px',
                  flex: '1 1 0',
                  minWidth: 150,
                  position: 'relative',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    bottom: 0,
                    width: 4,
                    background: s.c,
                    borderRadius: '14px 0 0 14px',
                  }}
                />
                <div style={{ fontSize: 11, fontWeight: 700, color: THEME.textMuted, textTransform: 'uppercase' }}>
                  {s.label}
                </div>
                <div style={{ fontSize: 20, fontWeight: 800, color: s.c, marginTop: 4 }}>{s.value}</div>
                <div style={{ fontSize: 11, color: THEME.textLight, marginTop: 2 }}>
                  {bcIngredient?.unit || '—'}
                </div>
              </div>
            ))}
          </div>

          <div
            style={{
              background: '#fff',
              borderRadius: 16,
              border: `1px solid ${THEME.border}`,
              overflow: 'hidden',
            }}
          >
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: THEME.textMain }}>
                  {['#', 'Date', 'Time', 'Type', 'Reference / Details', 'In', 'Out', 'Balance'].map((label, i) => (
                    <th
                      key={i}
                      style={{
                        padding: '12px 14px',
                        textAlign: i >= 5 ? 'right' : 'left',
                        fontSize: 11,
                        fontWeight: 700,
                        color: THEME.textLight,
                        textTransform: 'uppercase',
                      }}
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {!bcIngredient && (
                  <tr>
                    <td colSpan={8} style={{ padding: '48px', textAlign: 'center', color: THEME.textMuted }}>
                      Select an ingredient above to view its movements.
                    </td>
                  </tr>
                )}
                {bcIngredient && bcLoading && (
                  <tr>
                    <td colSpan={8} style={{ padding: '48px', textAlign: 'center', color: THEME.textMuted }}>
                      Loading movements…
                    </td>
                  </tr>
                )}
                {bcIngredient && !bcLoading && (
                  <>
                    <tr style={{ background: THEME.blueLight }}>
                      <td style={{ padding: '10px 14px' }}>—</td>
                      <td style={{ padding: '10px 14px' }}>{new Date(bcFrom).toLocaleDateString()}</td>
                      <td style={{ padding: '10px 14px' }}>—</td>
                      <td style={{ padding: '10px 14px' }}>
                        <span
                          style={{
                            background: THEME.blueLight,
                            color: THEME.blue,
                            padding: '3px 9px',
                            borderRadius: 20,
                            fontSize: 11,
                            fontWeight: 700,
                          }}
                        >
                          Opening Bal.
                        </span>
                      </td>
                      <td style={{ padding: '10px 14px' }}>—</td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', color: THEME.success, fontWeight: 700 }}>
                        {bcOpeningBal > 0 ? bcOpeningBal.toFixed(3) : '—'}
                      </td>
                      <td style={{ padding: '10px 14px', textAlign: 'right' }}>—</td>
                      <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 800, color: THEME.blue }}>
                        {bcOpeningBal.toFixed(3)}
                      </td>
                    </tr>
                    {bcRows.length === 0 && (
                      <tr>
                        <td colSpan={8} style={{ padding: '32px', textAlign: 'center', color: THEME.textMuted }}>
                          No movements in this period.
                        </td>
                      </tr>
                    )}
                    {bcRows.map((m, i) => {
                      const meta = MOVEMENT_META[m.movement_type] || {
                        label: m.movement_type,
                        color: THEME.textMuted,
                        bg: THEME.bgApp,
                      };
                      const isIn = m.qty > 0;
                      return (
                        <tr key={m.id} style={{ background: i % 2 === 0 ? '#fff' : '#F8FAFC' }}>
                          <td style={{ padding: '10px 14px', fontSize: 12 }}>{i + 1}</td>
                          <td style={{ padding: '10px 14px' }}>
                            {new Date(m.created_at + 'Z').toLocaleDateString()}
                          </td>
                          <td style={{ padding: '10px 14px', fontSize: 12 }}>
                            {new Date(m.created_at + 'Z').toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td style={{ padding: '10px 14px' }}>
                            <span
                              style={{
                                background: meta.bg,
                                color: meta.color,
                                padding: '3px 9px',
                                borderRadius: 20,
                                fontSize: 11,
                                fontWeight: 700,
                              }}
                            >
                              {meta.label}
                            </span>
                          </td>
                          <td style={{ padding: '10px 14px' }}>
                            <div style={{ fontWeight: 600 }}>{refLabel(m)}</div>
                            {m.notes && m.movement_type !== 'opening_balance' && (
                              <div style={{ fontSize: 11, color: THEME.textLight }}>{m.notes}</div>
                            )}
                          </td>
                          <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: THEME.success }}>
                            {isIn ? m.qty.toFixed(3) : '—'}
                          </td>
                          <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: THEME.danger }}>
                            {!isIn ? Math.abs(m.qty).toFixed(3) : '—'}
                          </td>
                          <td
                            style={{
                              padding: '10px 14px',
                              textAlign: 'right',
                              fontWeight: 800,
                              color: m.balance < 0 ? THEME.danger : accent,
                            }}
                          >
                            {m.balance.toFixed(3)}
                          </td>
                        </tr>
                      );
                    })}
                  </>
                )}
              </tbody>
              {bcIngredient && !bcLoading && bcRows.length > 0 && (
                <tfoot>
                  <tr style={{ background: THEME.textMain }}>
                    <td colSpan={5} style={{ padding: '12px 14px', fontSize: 11, fontWeight: 700, color: THEME.textLight }}>
                      Totals · {bcRows.length} movement{bcRows.length !== 1 ? 's' : ''}
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: '#10B981' }}>
                      {totalInOnly.toFixed(3)}
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: '#F87171' }}>
                      {totalOut.toFixed(3)}
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: '#5EEAD4' }}>
                      {closingBal.toFixed(3)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}
    </div>
  );
}