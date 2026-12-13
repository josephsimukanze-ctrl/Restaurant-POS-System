import React, { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import {
  MdAdd,
  MdDelete,
  MdSave,
  MdEdit,
  MdSearch,
  MdKeyboardArrowUp,
  MdKeyboardArrowDown,
  MdPlaylistAdd,
} from 'react-icons/md';
import toast from '../../utils/toast';
import useConfirm from '../../hooks/useConfirm';

const API = process.env.REACT_APP_API_URL || '/api';

const THEME = {
  primary: '#0F766E',
  primaryLight: '#F0FDFA',
  textMain: '#0F172A',
  textMuted: '#64748B',
  bgApp: '#F1F5F9',
  border: '#E2E8F0',
  success: '#10B981',
  danger: '#EF4444',
};

const STATUS_COLORS = {
  available: '#22C55E',
  occupied: '#EF4444',
  reserved: '#F59E0B',
};

const inputStyle = {
  width: '100%',
  padding: '8px 10px',
  border: `1px solid ${THEME.border}`,
  borderRadius: 8,
  fontSize: 13,
  outline: 'none',
  boxSizing: 'border-box',
  background: '#fff',
};

const labelStyle = {
  fontSize: 11,
  fontWeight: 600,
  color: '#374151',
  display: 'block',
  marginBottom: 3,
};

const cardStyle = {
  background: '#fff',
  borderRadius: 12,
  padding: 16,
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
  border: `1px solid ${THEME.border}`,
};

// Next free numeric table number (max existing + 1)
function nextNumber(tables) {
  const nums = tables
    .map(t => parseInt(String(t.number).replace(/\D/g, ''), 10))
    .filter(n => !Number.isNaN(n));
  return (nums.length ? Math.max(...nums) : 0) + 1;
}

export default function Tables() {
  const [tables, setTables] = useState([]);
  const [selected, setSelected] = useState(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [bulkCount, setBulkCount] = useState(10);
  const [bulkCapacity, setBulkCapacity] = useState(4);

  const { confirm, ConfirmDialog } = useConfirm();
  const gridRef = useRef(null);

  const load = () =>
    axios
      .get(`${API}/tables`)
      .then(r => setTables(Array.isArray(r.data) ? r.data : []))
      .catch(() => toast.error('Failed to load tables'))
      .finally(() => setLoading(false));

  useEffect(() => {
    load();
  }, []);

  const hasChanges = useMemo(
    () => tables.some(t => t.isNew || t.dirty),
    [tables]
  );

  // Warn before leaving the page with unsaved changes
  useEffect(() => {
    if (!hasChanges) return undefined;
    const handler = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasChanges]);

  const scrollGridToBottom = () => {
    setTimeout(() => {
      const el = gridRef.current;
      if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }, 50);
  };

  const scrollGrid = (dir) => {
    const el = gridRef.current;
    if (!el) return;
    el.scrollBy({
      top: dir * Math.max(240, el.clientHeight * 0.8),
      behavior: 'smooth',
    });
  };

  const makeTable = (number, capacity, index) => ({
    id: `new-${Date.now()}-${index}`,
    number: String(number),
    name: '',
    capacity,
    // Positions are no longer used for display (auto grid), but kept for the API
    x_pos: 40 + (index % 10) * 110,
    y_pos: 40 + Math.floor(index / 10) * 110,
    width: 80,
    height: 80,
    shape: 'square',
    status: 'available',
    isNew: true,
  });

  const addTables = (count, capacity) => {
    const n = Math.max(1, Math.min(500, parseInt(count, 10) || 1));
    const cap = Math.max(1, parseInt(capacity, 10) || 4);

    setTables(prev => {
      const start = nextNumber(prev);
      const added = Array.from({ length: n }, (_, i) =>
        makeTable(start + i, cap, prev.length + i)
      );
      if (added.length === 1) setSelected(added[0].id);
      return [...prev, ...added];
    });

    setSearch('');
    setStatusFilter('all');
    scrollGridToBottom();
  };

  const removeTable = async (id) => {
    const t = tables.find(x => x.id === id);
    if (!t) return;

    if (!t.isNew) {
      const ok = await confirm(`Delete Table ${t.number}?`, {
        confirmText: 'Delete',
        danger: true,
      });
      if (!ok) return;

      try {
        await axios.delete(`${API}/tables/${id}`);
      } catch (err) {
        toast.error(err.response?.data?.error || 'Error');
        return;
      }
    }

    setTables(p => p.filter(x => x.id !== id));
    if (selected === id) setSelected(null);
  };

  const updateSelected = (k, v) => {
    setTables(p =>
      p.map(t => (t.id === selected ? { ...t, [k]: v, dirty: true } : t))
    );
  };

  const saveAll = async () => {
    // Validate numbers: required and unique
    const seen = new Set();
    for (const t of tables) {
      const num = String(t.number || '').trim();
      if (!num) {
        toast.error('Every table needs a number');
        setSelected(t.id);
        return;
      }
      if (seen.has(num.toLowerCase())) {
        toast.error(`Duplicate table number: ${num}`);
        setSelected(t.id);
        return;
      }
      seen.add(num.toLowerCase());
    }

    const toSave = tables.filter(t => t.isNew || t.dirty);
    if (!toSave.length) {
      toast.success('Nothing to save');
      return;
    }

    setSaving(true);

    let failed = 0;
    let lastError = '';

    const saveOne = async (t) => {
      const payload = {
        number: String(t.number).trim(),
        name: t.name,
        capacity: parseInt(t.capacity || 4, 10),
        x_pos: t.x_pos,
        y_pos: t.y_pos,
        width: t.width || 80,
        height: t.height || 80,
        shape: t.shape || 'square',
        status: t.status || 'available',
      };

      try {
        if (t.isNew) {
          await axios.post(`${API}/tables`, payload);
        } else {
          await axios.put(`${API}/tables/${t.id}`, payload);
        }
      } catch (err) {
        failed += 1;
        lastError = err.response?.data?.error || lastError;
      }
    };

    // Save in small parallel batches so 100+ tables don't take forever
    const BATCH = 8;
    for (let i = 0; i < toSave.length; i += BATCH) {
      // eslint-disable-next-line no-await-in-loop
      await Promise.all(toSave.slice(i, i + BATCH).map(saveOne));
    }

    await load();
    setSelected(null);
    setSaving(false);

    if (failed) {
      toast.error(
        `${failed} table(s) failed to save${lastError ? `: ${lastError}` : ''}`
      );
    } else {
      toast.success('Floor plan saved');
    }
  };

  const sel = tables.find(t => t.id === selected);

  const counts = useMemo(() => {
    const c = { available: 0, occupied: 0, reserved: 0 };
    tables.forEach(t => {
      if (c[t.status] !== undefined) c[t.status] += 1;
    });
    return c;
  }, [tables]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();

    return [...tables]
      .filter(t => {
        const matchesSearch =
          !q ||
          String(t.number).toLowerCase().includes(q) ||
          String(t.name || '').toLowerCase().includes(q);
        const matchesStatus = statusFilter === 'all' || t.status === statusFilter;
        return matchesSearch && matchesStatus;
      })
      .sort((a, b) =>
        String(a.number).localeCompare(String(b.number), undefined, { numeric: true })
      );
  }, [tables, search, statusFilter]);

  // Tile size shrinks automatically as the number of tables grows
  const tile = useMemo(() => {
    const n = tables.length;
    if (n <= 24) return { min: 110, num: 20, sub: 11, gap: 14, showName: true };
    if (n <= 60) return { min: 88, num: 17, sub: 10, gap: 12, showName: true };
    if (n <= 120) return { min: 72, num: 14, sub: 9, gap: 9, showName: false };
    return { min: 60, num: 12, sub: 8, gap: 7, showName: false };
  }, [tables.length]);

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
      <div style={{ width: '100%', maxWidth: 1600, padding: '28px 32px' }}>
        {ConfirmDialog}

        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 20,
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: THEME.textMain }}>
              Tables — Floor Plan
            </h2>
            <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 4 }}>
              {tables.length} tables
              {hasChanges && (
                <span style={{ color: '#B45309', fontWeight: 700, marginLeft: 10 }}>
                  • Unsaved changes
                </span>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <button
              onClick={() => addTables(1, 4)}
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
              disabled={saving || !hasChanges}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                background: saving || !hasChanges ? '#94A3B8' : THEME.primary,
                color: '#fff',
                border: 'none',
                borderRadius: 10,
                padding: '9px 16px',
                fontSize: 14,
                fontWeight: 600,
                cursor: saving || !hasChanges ? 'not-allowed' : 'pointer',
              }}
            >
              <MdSave /> {saving ? 'Saving...' : 'Save Layout'}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          {/* LEFT: grid */}
          <div style={{ flex: '1 1 560px', minWidth: 0 }}>
            {/* Toolbar */}
            <div
              style={{
                display: 'flex',
                gap: 10,
                flexWrap: 'wrap',
                alignItems: 'center',
                marginBottom: 12,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  background: '#fff',
                  border: `1px solid ${THEME.border}`,
                  borderRadius: 10,
                  padding: '0 11px',
                  flex: '1 1 180px',
                  maxWidth: 280,
                }}
              >
                <MdSearch color="#94A3B8" size={19} />
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search number or name..."
                  style={{
                    width: '100%',
                    padding: '10px 0',
                    border: 'none',
                    outline: 'none',
                    fontSize: 13,
                    background: 'transparent',
                  }}
                />
              </div>

              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                style={{ ...inputStyle, width: 'auto', padding: '10px 12px', borderRadius: 10 }}
              >
                <option value="all">All statuses</option>
                <option value="available">Available</option>
                <option value="occupied">Occupied</option>
                <option value="reserved">Reserved</option>
              </select>

              {/* Bulk add */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  background: '#fff',
                  border: `1px solid ${THEME.border}`,
                  borderRadius: 10,
                  padding: '5px 8px',
                  marginLeft: 'auto',
                }}
              >
                <span style={{ fontSize: 12, color: THEME.textMuted, fontWeight: 600 }}>Add</span>
                <input
                  type="number"
                  min="1"
                  max="500"
                  value={bulkCount}
                  onChange={e => setBulkCount(e.target.value)}
                  style={{ ...inputStyle, width: 62, padding: '6px 8px' }}
                  aria-label="How many tables"
                />
                <span style={{ fontSize: 12, color: THEME.textMuted, fontWeight: 600 }}>
                  tables ×
                </span>
                <input
                  type="number"
                  min="1"
                  value={bulkCapacity}
                  onChange={e => setBulkCapacity(e.target.value)}
                  style={{ ...inputStyle, width: 56, padding: '6px 8px' }}
                  aria-label="Seats per table"
                />
                <span style={{ fontSize: 12, color: THEME.textMuted, fontWeight: 600 }}>seats</span>
                <button
                  onClick={() => addTables(bulkCount, bulkCapacity)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    background: THEME.primary,
                    color: '#fff',
                    border: 'none',
                    borderRadius: 8,
                    padding: '7px 12px',
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <MdPlaylistAdd size={16} /> Add
                </button>
              </div>
            </div>

            {/* Grid + scroll buttons */}
            <div style={{ position: 'relative' }}>
              <div
                ref={gridRef}
                onClick={() => setSelected(null)}
                style={{
                  background: 'linear-gradient(180deg, #ffffff 0%, #F8FAFC 100%)',
                  border: `2px solid ${THEME.border}`,
                  borderRadius: 16,
                  width: '100%',
                  minHeight: 420,
                  maxHeight: 'calc(100vh - 240px)',
                  overflowY: 'auto',
                  overflowX: 'hidden',
                  padding: 20,
                  boxSizing: 'border-box',
                  scrollBehavior: 'smooth',
                }}
              >
                {loading ? (
                  <div style={{ textAlign: 'center', padding: 60, color: THEME.textMuted }}>
                    Loading tables...
                  </div>
                ) : tables.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: 50, color: THEME.textMuted }}>
                    <div style={{ fontSize: 18, fontWeight: 800, color: THEME.textMain }}>
                      No tables yet
                    </div>
                    <div style={{ fontSize: 13, marginTop: 6 }}>
                      Use "Add Table", or add many at once with the bulk add box above.
                    </div>
                  </div>
                ) : visible.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: 40, color: THEME.textMuted }}>
                    No tables match your search or filter.
                  </div>
                ) : (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: `repeat(auto-fill, minmax(${tile.min}px, 1fr))`,
                      gap: tile.gap,
                    }}
                  >
                    {visible.map(t => {
                      const isCircle = t.shape === 'circle';
                      const isSel = selected === t.id;
                      const unsaved = t.isNew || t.dirty;

                      return (
                        <div
                          key={t.id}
                          onClick={e => {
                            e.stopPropagation();
                            setSelected(t.id);
                          }}
                          title={`Table ${t.number}${t.name ? ` — ${t.name}` : ''} · ${t.status}`}
                          style={{
                            aspectRatio: '1 / 1',
                            width: '100%',
                            position: 'relative',
                            background: STATUS_COLORS[t.status] || '#22C55E',
                            borderRadius: isCircle ? '50%' : 10,
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            userSelect: 'none',
                            boxSizing: 'border-box',
                            overflow: 'hidden',
                            border: isSel
                              ? `3px solid ${THEME.textMain}`
                              : '2px solid rgba(0,0,0,0.1)',
                            boxShadow: isSel
                              ? `0 0 0 2px ${THEME.textMain}`
                              : '0 2px 6px rgba(0,0,0,0.12)',
                            color: '#fff',
                            fontWeight: 700,
                          }}
                        >
                          {unsaved && (
                            <div
                              style={{
                                position: 'absolute',
                                top: isCircle ? '14%' : 5,
                                right: isCircle ? '14%' : 5,
                                width: 8,
                                height: 8,
                                borderRadius: '50%',
                                background: '#fff',
                                boxShadow: '0 0 0 2px rgba(0,0,0,0.25)',
                              }}
                            />
                          )}
                          <div style={{ fontSize: tile.num, lineHeight: 1.1 }}>{t.number}</div>
                          <div style={{ fontSize: tile.sub, opacity: 0.9 }}>{t.capacity} seats</div>
                          {tile.showName && t.name && (
                            <div
                              style={{
                                fontSize: tile.sub - 1,
                                opacity: 0.9,
                                maxWidth: '88%',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {t.name}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {!loading && visible.length > 0 && (
                <div
                  style={{
                    position: 'absolute',
                    right: 14,
                    bottom: 14,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    zIndex: 5,
                  }}
                >
                  {[
                    { dir: -1, Icon: MdKeyboardArrowUp, label: 'Scroll up' },
                    { dir: 1, Icon: MdKeyboardArrowDown, label: 'Scroll down' },
                  ].map(({ dir, Icon, label }) => (
                    <button
                      key={label}
                      aria-label={label}
                      title={label}
                      onClick={e => {
                        e.stopPropagation();
                        scrollGrid(dir);
                      }}
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: '50%',
                        border: 'none',
                        background: THEME.primary,
                        color: '#fff',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 4px 12px rgba(15,23,42,0.25)',
                      }}
                    >
                      <Icon size={26} />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <p style={{ marginTop: 12, fontSize: 12, color: THEME.textMuted }}>
              Click a table to edit it. Tables are laid out automatically, sorted by number. A white
              dot marks unsaved changes. Click "Save Layout" when done.
            </p>
          </div>

          {/* RIGHT: side panel */}
          <div
            style={{
              flex: '0 0 300px',
              minWidth: 260,
              position: 'sticky',
              top: 16,
              maxHeight: 'calc(100vh - 32px)',
              overflowY: 'auto',
            }}
          >
            {/* Legend + counts */}
            <div style={{ ...cardStyle, marginBottom: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 10 }}>
                Summary
              </div>
              {Object.entries(STATUS_COLORS).map(([s, c]) => (
                <div
                  key={s}
                  style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}
                >
                  <div style={{ width: 14, height: 14, borderRadius: 3, background: c }} />
                  <span
                    style={{
                      flex: 1,
                      fontSize: 13,
                      color: '#374151',
                      textTransform: 'capitalize',
                    }}
                  >
                    {s}
                  </span>
                  <strong style={{ fontSize: 13, color: THEME.textMain }}>{counts[s]}</strong>
                </div>
              ))}
              <div
                style={{
                  borderTop: `1px solid ${THEME.border}`,
                  marginTop: 8,
                  paddingTop: 8,
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 13,
                }}
              >
                <span style={{ color: '#374151' }}>Total</span>
                <strong style={{ color: THEME.textMain }}>{tables.length}</strong>
              </div>
            </div>

            {/* Properties */}
            {sel ? (
              <div style={cardStyle}>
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
                    onChange={e => updateSelected('number', e.target.value)}
                  />
                </div>

                <div style={{ marginBottom: 10 }}>
                  <label style={labelStyle}>Name / Label</label>
                  <input
                    style={inputStyle}
                    value={sel.name || ''}
                    onChange={e => updateSelected('name', e.target.value)}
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
                    onChange={e => updateSelected('capacity', e.target.value)}
                  />
                </div>

                <div style={{ marginBottom: 10 }}>
                  <label style={labelStyle}>Shape</label>
                  <select
                    style={inputStyle}
                    value={sel.shape || 'square'}
                    onChange={e => updateSelected('shape', e.target.value)}
                  >
                    <option value="square">Square / Rectangle</option>
                    <option value="circle">Circle / Round</option>
                  </select>
                </div>

                <div style={{ marginBottom: 14 }}>
                  <label style={labelStyle}>Status</label>
                  <select
                    style={inputStyle}
                    value={sel.status}
                    onChange={e => updateSelected('status', e.target.value)}
                  >
                    <option value="available">Available</option>
                    <option value="occupied">Occupied</option>
                    <option value="reserved">Reserved</option>
                  </select>
                </div>

                <button
                  onClick={() => removeTable(sel.id)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    background: '#FEF2F2',
                    color: THEME.danger,
                    border: '1px solid #FECACA',
                    borderRadius: 8,
                    padding: '9px 12px',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <MdDelete size={17} /> Delete Table
                </button>
              </div>
            ) : (
              <div
                style={{
                  ...cardStyle,
                  fontSize: 13,
                  color: THEME.textMuted,
                  textAlign: 'center',
                }}
              >
                Select a table to edit its number, name, seats, shape and status.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}