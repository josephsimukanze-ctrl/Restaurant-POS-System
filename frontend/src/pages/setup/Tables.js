import React, { useEffect, useState, useRef } from 'react';
import axios from 'axios';
import { MdAdd, MdDelete, MdSave, MdEdit } from 'react-icons/md';
import toast from '../../utils/toast';
import useConfirm from '../../hooks/useConfirm';

const API = process.env.REACT_APP_API_URL || '/api';

const THEME = {
  primary:      '#0F766E',
  primaryLight: '#F0FDFA',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  bgApp:        '#F1F5F9',
  border:       '#E2E8F0',
  success:      '#10B981',
  danger:       '#EF4444',
};

const STATUS_COLORS = { available: '#22C55E', occupied: '#EF4444', reserved: '#F59E0B' };
const CANVAS_W = 700;
const CANVAS_H = 480;

const inputStyle = {
  width: '100%',
  padding: '8px 10px',
  border: `1px solid ${THEME.border}`,
  borderRadius: 8,
  fontSize: 13,
  outline: 'none',
  boxSizing: 'border-box',
};
const labelStyle = {
  fontSize: 11,
  fontWeight: 600,
  color: '#374151',
  display: 'block',
  marginBottom: 3,
};

export default function Tables() {
  const [tables, setTables] = useState([]);
  const [selected, setSelected] = useState(null);
  const { confirm, ConfirmDialog } = useConfirm();
  const [dragging, setDragging] = useState(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [saving, setSaving] = useState(false);
  const canvasRef = useRef(null);

  const load = () =>
    axios
      .get(`${API}/tables`)
      .then((r) => setTables(r.data || []))
      .catch(() => {});

  useEffect(() => {
    load();
  }, []);

  const addTable = () => {
    const num = (tables.length + 1).toString();
    const newTable = {
      id: 'new-' + Date.now(),
      number: num,
      name: '',
      capacity: 4,
      x_pos: 40 + (tables.length % 6) * 110,
      y_pos: 40 + Math.floor(tables.length / 6) * 110,
      width: 80,
      height: 80,
      shape: 'square',
      status: 'available',
      isNew: true,
    };
    setTables((p) => [...p, newTable]);
    setSelected(newTable.id);
  };

  const removeTable = async (id) => {
    const t = tables.find((t) => t.id === id);
    if (!t) return;
    if (!t.isNew && !(await confirm(`Delete Table ${t.number}?`, { confirmText: 'Delete', danger: true }))) return;
    if (!t.isNew) {
      try {
        await axios.delete(`${API}/tables/${id}`);
      } catch (err) {
        toast.error(err.response?.data?.error || 'Error');
        return;
      }
    }
    setTables((p) => p.filter((t) => t.id !== id));
    if (selected === id) setSelected(null);
  };

  const updateSelected = (k, v) => {
    setTables((p) => p.map((t) => (t.id === selected ? { ...t, [k]: v } : t)));
  };

  const saveAll = async () => {
    setSaving(true);
    try {
      for (const t of tables) {
        const payload = {
          number: t.number,
          name: t.name,
          capacity: parseInt(t.capacity || 4),
          x_pos: t.x_pos,
          y_pos: t.y_pos,
          width: t.width || 80,
          height: t.height || 80,
          shape: t.shape || 'square',
          status: t.status || 'available',
        };
        if (t.isNew) {
          const r = await axios.post(`${API}/tables`, payload);
          t.id = r.data.id;
          t.isNew = false;
        } else {
          await axios.put(`${API}/tables/${t.id}`, payload);
        }
      }
      load();
      toast.success('Floor plan saved');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error saving');
    } finally {
      setSaving(false);
    }
  };

  const onMouseDown = (e, id) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const t = tables.find((t) => t.id === id);
    setDragging(id);
    setDragOffset({ x: e.clientX - rect.left - t.x_pos, y: e.clientY - rect.top - t.y_pos });
    setSelected(id);
    e.stopPropagation();
  };

  const onMouseMove = (e) => {
    if (!dragging) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(CANVAS_W - 80, e.clientX - rect.left - dragOffset.x));
    const y = Math.max(0, Math.min(CANVAS_H - 80, e.clientY - rect.top - dragOffset.y));
    setTables((p) =>
      p.map((t) => (t.id === dragging ? { ...t, x_pos: Math.round(x), y_pos: Math.round(y) } : t))
    );
  };

  const onMouseUp = () => setDragging(null);

  const sel = tables.find((t) => t.id === selected);

  return (
    <div
      style={{
        background: THEME.bgApp,
        minHeight: '100vh',
        fontFamily: 'Inter, system-ui, sans-serif',
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <div style={{ width: '100%', maxWidth: 1200, padding: '28px 32px' }}>
        {ConfirmDialog}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: THEME.textMain }}>
            Tables — Floor Plan
          </h2>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              onClick={addTable}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                background: '#fff',
                color: THEME.textMain,
                border: `1px solid ${THEME.border}`,
                borderRadius: 10,
                padding: '9px 16px',
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              <MdAdd /> Add Table
            </button>
            <button
              onClick={saveAll}
              disabled={saving}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                background: THEME.primary,
                color: '#fff',
                border: 'none',
                borderRadius: 10,
                padding: '9px 16px',
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <MdSave /> {saving ? 'Saving...' : 'Save Layout'}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          {/* Canvas */}
          <div
            ref={canvasRef}
            onMouseMove={onMouseMove}
            onMouseUp={onMouseUp}
            onMouseLeave={onMouseUp}
            onClick={() => setSelected(null)}
            style={{
              width: CANVAS_W,
              height: CANVAS_H,
              background: '#fff',
              border: `2px solid ${THEME.border}`,
              borderRadius: 16,
              position: 'relative',
              flexShrink: 0,
              backgroundImage: 'radial-gradient(circle, #E2E8F0 1px, transparent 1px)',
              backgroundSize: '24px 24px',
              cursor: 'default',
              overflow: 'hidden',
            }}
          >
            {tables.map((t) => {
              const w = t.width || 80;
              const h = t.height || 80;
              const isCircle = t.shape === 'circle';
              const isSel = selected === t.id;
              return (
                <div
                  key={t.id}
                  onMouseDown={(e) => onMouseDown(e, t.id)}
                  style={{
                    position: 'absolute',
                    left: t.x_pos,
                    top: t.y_pos,
                    width: w,
                    height: h,
                    background: STATUS_COLORS[t.status] || '#22C55E',
                    borderRadius: isCircle ? '50%' : 10,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'grab',
                    userSelect: 'none',
                    border: isSel ? `3px solid ${THEME.textMain}` : '2px solid rgba(0,0,0,0.1)',
                    boxShadow: isSel ? `0 0 0 2px ${THEME.textMain}` : '0 2px 6px rgba(0,0,0,0.12)',
                    color: '#fff',
                    fontWeight: 700,
                  }}
                >
                  <div style={{ fontSize: 16 }}>{t.number}</div>
                  <div style={{ fontSize: 10, opacity: 0.85 }}>{t.capacity} seats</div>
                </div>
              );
            })}
          </div>

          {/* Side panel */}
          <div style={{ flex: 1, minWidth: 240 }}>
            {/* Legend */}
            <div
              style={{
                background: '#fff',
                borderRadius: 12,
                padding: 16,
                marginBottom: 14,
                boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                border: `1px solid ${THEME.border}`,
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 10 }}>Legend</div>
              {Object.entries(STATUS_COLORS).map(([s, c]) => (
                <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <div style={{ width: 14, height: 14, borderRadius: 3, background: c }} />
                  <span style={{ fontSize: 13, color: '#374151', textTransform: 'capitalize' }}>{s}</span>
                </div>
              ))}
            </div>

            {/* Table list */}
            <div
              style={{
                background: '#fff',
                borderRadius: 12,
                padding: 16,
                boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                border: `1px solid ${THEME.border}`,
                maxHeight: 320,
                overflowY: 'auto',
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 10 }}>
                Tables ({tables.length})
              </div>
              {tables.map((t) => (
                <div
                  key={t.id}
                  onClick={() => setSelected(t.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '7px 10px',
                    borderRadius: 8,
                    cursor: 'pointer',
                    background: selected === t.id ? THEME.primaryLight : 'transparent',
                    marginBottom: 4,
                  }}
                >
                  <div
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      background: STATUS_COLORS[t.status] || '#22C55E',
                      flexShrink: 0,
                    }}
                  />
                  <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: THEME.textMain }}>
                    Table {t.number}
                  </span>
                  <span style={{ fontSize: 11, color: THEME.textMuted }}>{t.capacity}p</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      removeTable(t.id);
                    }}
                    style={{ background: 'none', border: 'none', color: THEME.danger, cursor: 'pointer', fontSize: 16 }}
                  >
                    <MdDelete />
                  </button>
                </div>
              ))}
            </div>

            {/* Properties panel */}
            {sel && (
              <div
                style={{
                  background: '#fff',
                  borderRadius: 12,
                  padding: 16,
                  marginTop: 14,
                  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                  border: `1px solid ${THEME.border}`,
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: '#374151',
                    marginBottom: 12,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <MdEdit /> Table {sel.number} Properties
                </div>
                <div style={{ marginBottom: 10 }}>
                  <label style={labelStyle}>Table Number</label>
                  <input
                    style={inputStyle}
                    value={sel.number}
                    onChange={(e) => updateSelected('number', e.target.value)}
                  />
                </div>
                <div style={{ marginBottom: 10 }}>
                  <label style={labelStyle}>Name / Label</label>
                  <input
                    style={inputStyle}
                    value={sel.name || ''}
                    onChange={(e) => updateSelected('name', e.target.value)}
                    placeholder="e.g. VIP, Window"
                  />
                </div>
                <div style={{ marginBottom: 10 }}>
                  <label style={labelStyle}>Capacity (seats)</label>
                  <input
                    type="number"
                    min="1"
                    style={inputStyle}
                    value={sel.capacity}
                    onChange={(e) => updateSelected('capacity', e.target.value)}
                  />
                </div>
                <div style={{ marginBottom: 10 }}>
                  <label style={labelStyle}>Shape</label>
                  <select
                    style={inputStyle}
                    value={sel.shape || 'square'}
                    onChange={(e) => updateSelected('shape', e.target.value)}
                  >
                    <option value="square">Square / Rectangle</option>
                    <option value="circle">Circle / Round</option>
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>Status</label>
                  <select
                    style={inputStyle}
                    value={sel.status}
                    onChange={(e) => updateSelected('status', e.target.value)}
                  >
                    <option value="available">Available</option>
                    <option value="occupied">Occupied</option>
                    <option value="reserved">Reserved</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        </div>

        <p style={{ marginTop: 12, fontSize: 12, color: THEME.textMuted }}>
          Drag tables to position them. Click a table to edit its properties. Click "Save Layout" when done.
        </p>
      </div>
    </div>
  );
}