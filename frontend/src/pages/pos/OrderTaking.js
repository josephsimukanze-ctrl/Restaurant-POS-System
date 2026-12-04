import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { MdAdd, MdRemove, MdDelete, MdArrowBack, MdSend } from 'react-icons/md';
import toast from '../../utils/toast';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { isStrictLogoutEnabled } from '../../utils/strictLogout';

const API = process.env.REACT_APP_API_URL || '/api';
const THEME = {
  primary: '#0F766E',
  textMain: '#0F172A',
  textMuted: '#64748B',
  bgApp: '#F1F5F9',
  border: '#E2E8F0',
  success: '#10B981',
  blue: '#3B82F6',
  blueLight: '#EFF6FF',
  danger: '#EF4444',
};

function ModifierModal({ item, onConfirm, onCancel }) {
  const { t } = useLanguage();
  const [selections, setSelections] = useState({});
  const [note, setNote] = useState('');

  const toggle = (modId, opt, type) => {
    setSelections((prev) => {
      if (type === 'single') return { ...prev, [modId]: opt };
      const cur = prev[modId] ? [...prev[modId]] : [];
      const idx = cur.findIndex((o) => o.id === opt.id);
      return { ...prev, [modId]: idx >= 0 ? cur.filter((_, i) => i !== idx) : [...cur, opt] };
    });
  };

  const isSelected = (modId, optId, type) => {
    if (type === 'single') return selections[modId]?.id === optId;
    return (selections[modId] || []).some((o) => o.id === optId);
  };

  const extraPrice = Object.values(selections)
    .flat()
    .reduce((sum, o) => sum + (parseFloat(o?.extra_price) || 0), 0);

  const confirm = () => {
    const summary = Object.entries(selections)
      .map(([, v]) => {
        const opts = Array.isArray(v) ? v : [v];
        return opts.filter(Boolean).map((o) => o.name).join(', ');
      })
      .filter(Boolean)
      .join(' | ');
    onConfirm({ modifier_price: extraPrice, modifier_summary: summary, notes: note });
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15,23,42,0.55)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
    >
      <div
        style={{
          background: '#fff',
          borderRadius: 16,
          padding: 28,
          width: 440,
          maxHeight: '80vh',
          overflowY: 'auto',
          boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
        }}
      >
        <h3 style={{ margin: '0 0 4px', fontSize: 17, fontWeight: 800 }}>{item.name}</h3>
        <p style={{ margin: '0 0 20px', fontSize: 13, color: THEME.textMuted }}>
          {t('Customize your order')}
        </p>

        {(item.modifiers || []).map((mod) => (
          <div key={mod.id} style={{ marginBottom: 18 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 8 }}>
              {mod.name}{' '}
              {mod.required ? (
                <span style={{ color: THEME.danger, fontSize: 11 }}>*Required</span>
              ) : (
                <span style={{ fontSize: 11, color: THEME.textLight }}>(Optional)</span>
              )}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {(mod.options || []).map((opt) => {
                const sel = isSelected(mod.id, opt.id, mod.type);
                return (
                  <button
                    key={opt.id}
                    onClick={() => toggle(mod.id, opt, mod.type)}
                    style={{
                      padding: '8px 14px',
                      borderRadius: 8,
                      border: sel ? `2px solid ${THEME.blue}` : `1px solid ${THEME.border}`,
                      background: sel ? THEME.blueLight : '#fff',
                      color: sel ? '#1d4ed8' : '#374151',
                      fontSize: 13,
                      cursor: 'pointer',
                      fontWeight: sel ? 700 : 400,
                    }}
                  >
                    {opt.name}
                    {opt.extra_price > 0 ? ` +$${parseFloat(opt.extra_price).toFixed(2)}` : ''}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        <div style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 6 }}>
            {t('Special Instructions')}
          </div>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. no onions, well done..."
            style={{
              width: '100%',
              padding: '9px 12px',
              border: `1.5px solid ${THEME.border}`,
              borderRadius: 10,
              fontSize: 13,
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: 15, fontWeight: 700 }}>
            {t('Total')}: ${(parseFloat(item.price) + extraPrice).toFixed(2)}
            {extraPrice > 0 && (
              <span style={{ fontSize: 12, color: THEME.textMuted, fontWeight: 400 }}>
                {' '}
                (+${extraPrice.toFixed(2)} modifiers)
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              onClick={onCancel}
              style={{
                padding: '10px 18px',
                background: THEME.bgApp,
                border: 'none',
                borderRadius: 8,
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              {t('Cancel')}
            </button>
            <button
              onClick={confirm}
              style={{
                padding: '10px 18px',
                background: THEME.primary,
                color: '#fff',
                border: 'none',
                borderRadius: 10,
                fontSize: 14,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {t('Add to Order')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function OrderTaking() {
  const { t } = useLanguage();
  const { tableId } = useParams();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [searchParams] = useSearchParams();
  const isRoom = tableId === 'room';
  const preselectedBooking = searchParams.get('bookingId');

  const [table, setTable] = useState(null);
  const [existingOrder, setExistingOrder] = useState(null);
  const [existingItems, setExistingItems] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [cart, setCart] = useState([]);
  const [selCat, setSelCat] = useState('all');
  const [search, setSearch] = useState('');
  const [modalItem, setModalItem] = useState(null);
  const [bookingId, setBookingId] = useState(preselectedBooking || '');
  const [bookings, setBookings] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState(null);

  useEffect(() => {
    axios
      .get(`${API}/menu-items`)
      .then((r) => setMenuItems(r.data.filter((m) => m.status === 'Active')))
      .catch(() => {});
    axios
      .get(`${API}/menu-categories`)
      .then((r) => setCategories(r.data))
      .catch(() => {});

    if (!isRoom) {
      axios
        .get(`${API}/tables`)
        .then((r) => setTable(r.data.find((t) => t.id === parseInt(tableId))))
        .catch(() => {});
      axios
        .get(`${API}/orders?status=open`)
        .then((r) => {
          const open = r.data.find((o) => o.table_id === parseInt(tableId));
          if (open) {
            setExistingOrder(open);
            axios
              .get(`${API}/orders/${open.id}`)
              .then((d) => setExistingItems(d.data.items || []))
              .catch(() => {});
          }
        })
        .catch(() => {});
    } else {
      axios
        .get(`${API}/bookings?status=checked_in`)
        .then((r) => setBookings(r.data))
        .catch(() => {});
      if (preselectedBooking) {
        axios
          .get(`${API}/orders?status=open`)
          .then((r) => {
            const open = r.data.find(
              (o) => o.booking_id === parseInt(preselectedBooking) && o.type === 'room_service'
            );
            if (open) {
              setExistingOrder(open);
              axios
                .get(`${API}/orders/${open.id}`)
                .then((d) => setExistingItems(d.data.items || []))
                .catch(() => {});
            }
          })
          .catch(() => {});
      }
    }
  }, [tableId, isRoom, preselectedBooking]);

  const filteredItems = menuItems.filter((item) => {
    const matchCat = selCat === 'all' || item.category_id === parseInt(selCat);
    const matchSearch = item.name.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  const addItem = (item) => {
    if ((item.modifiers || []).length > 0) {
      setModalItem(item);
      return;
    }
    addToCart(item, { modifier_price: 0, modifier_summary: '', notes: '' });
  };

  const addToCart = (item, opts) => {
    setCart((prev) => {
      const existing = prev.findIndex(
        (i) =>
          i.id === item.id &&
          i.modifier_summary === (opts.modifier_summary || '') &&
          i.notes === (opts.notes || '')
      );
      if (existing >= 0) {
        return prev.map((i, idx) => (idx === existing ? { ...i, qty: i.qty + 1 } : i));
      }
      return [
        ...prev,
        {
          ...item,
          qty: 1,
          modifier_price: opts.modifier_price,
          modifier_summary: opts.modifier_summary,
          notes: opts.notes,
          cartId: Date.now() + Math.random(),
        },
      ];
    });
  };

  const updateQty = (cartId, delta) => {
    setCart((prev) =>
      prev.map((i) => (i.cartId === cartId ? { ...i, qty: Math.max(1, i.qty + delta) } : i))
    );
  };

  const removeItem = (cartId) => setCart((prev) => prev.filter((i) => i.cartId !== cartId));

  const subtotal = cart.reduce(
    (sum, i) => sum + i.qty * (parseFloat(i.price) + i.modifier_price),
    0
  );

  const submitOrder = async () => {
    if (cart.length === 0) return;
    if (isRoom && !bookingId) {
      toast.warning('Please select a room booking');
      return;
    }
    setSubmitting(true);
    try {
      const items = cart.map((i) => ({
        menu_item_id: i.id,
        qty: i.qty,
        modifier_price: i.modifier_price,
        modifier_summary: i.modifier_summary,
        notes: i.notes,
      }));

      const kitchenItems = cart.filter((i) => i.routes_to === 'kitchen' || i.routes_to === 'both');
      const barItems = cart.filter((i) => i.routes_to === 'bar' || i.routes_to === 'both');

      let orderId, orderNumber;
      if (existingOrder) {
        const res = await axios.post(`${API}/orders/${existingOrder.id}/items`, { items });
        orderId = res.data.id;
        orderNumber = res.data.order_number;
      } else {
        const res = await axios.post(`${API}/orders`, {
          type: isRoom ? 'room_service' : 'table',
          table_id: isRoom ? null : parseInt(tableId),
          booking_id: isRoom ? parseInt(bookingId) : null,
          items,
        });
        orderId = res.data.id;
        orderNumber = res.data.order_number;
      }

      if (isStrictLogoutEnabled()) {
        logout();
        navigate('/login');
        return;
      }

      const updated = await axios.get(`${API}/orders/${orderId}`);
      setExistingOrder(updated.data);
      setExistingItems(updated.data.items || []);
      setCart([]);
      setConfirmation({ orderId, orderNumber, kitchenItems, barItems });
    } catch (err) {
      toast.error(err.response?.data?.error || 'Error placing order');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        height: 'calc(100vh - 56px)',
        overflow: 'hidden',
        background: THEME.bgApp,
        fontFamily: 'Inter, system-ui, sans-serif',
      }}
    >
      {/* Left — Menu */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            background: '#1e293b',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            flexShrink: 0,
          }}
        >
          <button
            onClick={() => navigate('/pos')}
            style={{
              background: 'none',
              border: 'none',
              color: '#94a3b8',
              cursor: 'pointer',
              fontSize: 22,
            }}
          >
            <MdArrowBack />
          </button>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: 16 }}>
              {isRoom ? t('Room Service') : `Table ${table?.number || tableId}`}
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8' }}>
              {existingOrder
                ? `Order ${existingOrder.order_number} — adding items`
                : isRoom
                ? 'Select a booking'
                : `${table?.capacity || '—'} seats`}
            </div>
          </div>
          {existingOrder && (
            <button
              onClick={() => navigate(`/pos/billing/${existingOrder.id}`)}
              style={{
                background: '#f59e0b',
                border: 'none',
                borderRadius: 8,
                padding: '8px 14px',
                color: '#000',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              View Bill
            </button>
          )}
        </div>

        {isRoom && !preselectedBooking && (
          <div style={{ padding: '12px 20px', background: '#f8fafc', borderBottom: `1px solid ${THEME.border}` }}>
            <select
              value={bookingId}
              onChange={(e) => setBookingId(e.target.value)}
              style={{
                width: '100%',
                padding: '9px 12px',
                border: `1.5px solid ${THEME.border}`,
                borderRadius: 10,
                fontSize: 14,
                outline: 'none',
              }}
            >
              <option value="">— Select room booking —</option>
              {bookings.map((b) => (
                <option key={b.id} value={b.id}>
                  Room {b.room_number} — {b.guest_name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div style={{ padding: '12px 20px', background: '#f8fafc', borderBottom: `1px solid ${THEME.border}`, flexShrink: 0 }}>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Search menu...')}
            style={{
              width: '100%',
              padding: '9px 12px',
              border: `1.5px solid ${THEME.border}`,
              borderRadius: 10,
              fontSize: 14,
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
        </div>

        <div
          style={{
            display: 'flex',
            gap: 0,
            overflowX: 'auto',
            background: '#f8fafc',
            borderBottom: `1px solid ${THEME.border}`,
            flexShrink: 0,
          }}
        >
          {[{ id: 'all', name: t('All') }, ...categories].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelCat(String(cat.id))}
              style={{
                padding: '10px 18px',
                background: 'none',
                border: 'none',
                borderBottom: selCat === String(cat.id) ? `3px solid ${THEME.primary}` : '3px solid transparent',
                color: selCat === String(cat.id) ? THEME.primary : THEME.textMuted,
                fontSize: 13,
                fontWeight: selCat === String(cat.id) ? 700 : 400,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: 16,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
            gap: 12,
            alignContent: 'start',
          }}
        >
          {filteredItems.map((item) => (
            <div
              key={item.id}
              onClick={() => addItem(item)}
              style={{
                background: '#fff',
                borderRadius: 12,
                padding: 14,
                cursor: 'pointer',
                boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                border: `1px solid ${THEME.border}`,
                transition: 'box-shadow 0.15s, transform 0.15s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.boxShadow = '0 6px 16px rgba(0,0,0,0.1)';
                e.currentTarget.style.transform = 'translateY(-1px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.06)';
                e.currentTarget.style.transform = 'none';
              }}
            >
              <div style={{ fontSize: 14, fontWeight: 700, color: THEME.textMain, marginBottom: 4 }}>
                {item.name}
              </div>
              <div style={{ fontSize: 11, color: THEME.textMuted, marginBottom: 8 }}>
                {item.category_name || ''}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 16, fontWeight: 700, color: THEME.primary }}>
                  ${parseFloat(item.price).toFixed(2)}
                </span>
                <span
                  style={{
                    fontSize: 10,
                    background: item.routes_to === 'bar' ? '#fef3c7' : '#dcfce7',
                    color: item.routes_to === 'bar' ? '#b45309' : '#15803d',
                    padding: '2px 7px',
                    borderRadius: 10,
                    fontWeight: 600,
                  }}
                >
                  {item.routes_to}
                </span>
              </div>
              {(item.modifiers || []).length > 0 && (
                <div style={{ fontSize: 10, color: THEME.textMuted, marginTop: 4 }}>
                  + {item.modifiers.length} modifier(s)
                </div>
              )}
            </div>
          ))}
          {filteredItems.length === 0 && (
            <div
              style={{
                gridColumn: '1/-1',
                textAlign: 'center',
                color: THEME.textMuted,
                padding: '40px 0',
                fontSize: 14,
              }}
            >
              {t('No items found')}
            </div>
          )}
        </div>
      </div>

      {/* Right — Cart */}
      <div
        style={{
          width: 360,
          background: '#fff',
          borderLeft: `1px solid ${THEME.border}`,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div style={{ padding: '16px 20px', borderBottom: `1px solid ${THEME.border}`, flexShrink: 0 }}>
          <div style={{ fontWeight: 800, fontSize: 16, color: THEME.textMain }}>
            {existingOrder ? `Adding to ${existingOrder.order_number}` : t('New Order')}
          </div>
          {existingOrder && (
            <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 4 }}>
              Existing: ${parseFloat(existingOrder.total_amount || 0).toFixed(2)} · New: $
              {subtotal.toFixed(2)}
            </div>
          )}
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '12px 16px' }}>
          {existingItems.length > 0 && (
            <div style={{ marginBottom: 12 }}>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: THEME.textMuted,
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  marginBottom: 8,
                }}
              >
                {t('Already Ordered')}
              </div>
              {existingItems.map((item) => (
                <div
                  key={item.id}
                  style={{
                    marginBottom: 8,
                    background: '#f1f5f9',
                    borderRadius: 8,
                    padding: '8px 10px',
                    opacity: 0.8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#475569' }}>{item.item_name}</div>
                      {item.modifier_summary && (
                        <div style={{ fontSize: 11, color: THEME.textMuted }}>{item.modifier_summary}</div>
                      )}
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontSize: 12, color: THEME.textMuted }}>{item.qty}×</div>
                      <div style={{ fontSize: 12, fontWeight: 600, color: THEME.textMuted }}>
                        ${parseFloat(item.line_total || 0).toFixed(2)}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              <div style={{ borderTop: `1px dashed ${THEME.border}`, margin: '12px 0 8px' }} />
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: THEME.textMuted,
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  marginBottom: 8,
                }}
              >
                {t('New Items')}
              </div>
            </div>
          )}

          {cart.length === 0 && (
            <div
              style={{
                textAlign: 'center',
                color: THEME.textMuted,
                padding: existingItems.length > 0 ? '16px 0' : '40px 0',
                fontSize: 14,
              }}
            >
              {existingItems.length > 0
                ? t('Tap items to add more.')
                : t('No items added yet. Tap a menu item to add.')}
            </div>
          )}

          {cart.map((item) => (
            <div
              key={item.cartId}
              style={{
                marginBottom: 12,
                background: THEME.blueLight,
                borderRadius: 10,
                padding: '10px 12px',
                border: `1px solid #bfdbfe`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: THEME.textMain }}>{item.name}</div>
                  {item.modifier_summary && (
                    <div style={{ fontSize: 11, color: THEME.textMuted, marginTop: 2 }}>
                      {item.modifier_summary}
                    </div>
                  )}
                  {item.notes && (
                    <div style={{ fontSize: 11, color: THEME.textMuted, fontStyle: 'italic', marginTop: 1 }}>
                      {item.notes}
                    </div>
                  )}
                  <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 2 }}>
                    ${(parseFloat(item.price) + item.modifier_price).toFixed(2)} each
                  </div>
                </div>
                <button
                  onClick={() => removeItem(item.cartId)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: THEME.danger,
                    cursor: 'pointer',
                    fontSize: 16,
                    flexShrink: 0,
                  }}
                >
                  <MdDelete />
                </button>
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginTop: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button
                    onClick={() => updateQty(item.cartId, -1)}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      border: `1px solid ${THEME.border}`,
                      background: '#fff',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <MdRemove size={14} />
                  </button>
                  <span style={{ fontWeight: 700, minWidth: 20, textAlign: 'center' }}>{item.qty}</span>
                  <button
                    onClick={() => updateQty(item.cartId, 1)}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      border: `1px solid ${THEME.border}`,
                      background: '#fff',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <MdAdd size={14} />
                  </button>
                </div>
                <span style={{ fontWeight: 700, color: THEME.blue }}>
                  ${(item.qty * (parseFloat(item.price) + item.modifier_price)).toFixed(2)}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div style={{ padding: '16px 20px', borderTop: `1px solid ${THEME.border}`, flexShrink: 0 }}>
          {existingOrder ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ fontSize: 12, color: THEME.textMuted }}>Existing total</span>
                <span style={{ fontSize: 12, color: THEME.textMuted }}>
                  ${parseFloat(existingOrder.total_amount || 0).toFixed(2)}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ fontSize: 13, color: THEME.textMuted }}>New items</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: THEME.blue }}>
                  ${subtotal.toFixed(2)}
                </span>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginBottom: 16,
                  paddingTop: 8,
                  borderTop: `1px solid ${THEME.border}`,
                }}
              >
                <span style={{ fontSize: 15, fontWeight: 700, color: THEME.textMain }}>New Total</span>
                <span style={{ fontSize: 15, fontWeight: 700, color: THEME.textMain }}>
                  ${(parseFloat(existingOrder.total_amount || 0) + subtotal).toFixed(2)}
                </span>
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
              <span style={{ fontSize: 16, fontWeight: 700, color: THEME.textMain }}>{t('Total')}</span>
              <span style={{ fontSize: 16, fontWeight: 700, color: THEME.textMain }}>
                ${subtotal.toFixed(2)}
              </span>
            </div>
          )}
          <button
            onClick={submitOrder}
            disabled={cart.length === 0 || submitting}
            style={{
              width: '100%',
              padding: '14px',
              background: cart.length === 0 ? THEME.border : THEME.primary,
              color: cart.length === 0 ? THEME.textMuted : '#fff',
              border: 'none',
              borderRadius: 10,
              fontSize: 15,
              fontWeight: 700,
              cursor: cart.length === 0 ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
            }}
          >
            <MdSend />{' '}
            {submitting
              ? t('Sending...')
              : existingOrder
              ? t('Add to Order')
              : t('Send to Kitchen / Bar')}
          </button>
        </div>
      </div>

      {modalItem && (
        <ModifierModal
          item={modalItem}
          onConfirm={(opts) => {
            addToCart(modalItem, opts);
            setModalItem(null);
          }}
          onCancel={() => setModalItem(null)}
        />
      )}

      {confirmation && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 2000,
            padding: 24,
          }}
        >
          <div
            style={{
              background: '#fff',
              borderRadius: 16,
              width: '100%',
              maxWidth: 440,
              boxShadow: '0 24px 80px rgba(0,0,0,0.3)',
              overflow: 'hidden',
            }}
          >
            <div style={{ background: THEME.success, padding: '24px 28px', textAlign: 'center' }}>
              <div style={{ fontSize: 48, marginBottom: 8 }}>✓</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: '#fff' }}>{t('Order Sent!')}</div>
              <div style={{ fontSize: 15, color: '#d1fae5', marginTop: 4, fontWeight: 600 }}>
                {confirmation.orderNumber}
              </div>
            </div>

            <div style={{ padding: '20px 28px' }}>
              {confirmation.barItems.length > 0 && (
                <div
                  style={{
                    background: '#fef3c7',
                    border: '1px solid #fcd34d',
                    borderRadius: 10,
                    padding: '12px 16px',
                    marginBottom: 12,
                  }}
                >
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#b45309',
                      textTransform: 'uppercase',
                      letterSpacing: 0.5,
                      marginBottom: 6,
                    }}
                  >
                    🍺 {t('Bar — Collect when ready')}
                  </div>
                  {confirmation.barItems.map((i, idx) => (
                    <div key={idx} style={{ fontSize: 14, color: '#92400e', fontWeight: 600 }}>
                      {i.qty}× {i.name}
                      {i.modifier_summary ? ` (${i.modifier_summary})` : ''}
                    </div>
                  ))}
                </div>
              )}

              {confirmation.kitchenItems.length > 0 && (
                <div
                  style={{
                    background: '#dbeafe',
                    border: '1px solid #93c5fd',
                    borderRadius: 10,
                    padding: '12px 16px',
                    marginBottom: 12,
                  }}
                >
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#1d4ed8',
                      textTransform: 'uppercase',
                      letterSpacing: 0.5,
                      marginBottom: 6,
                    }}
                  >
                    🍽️ {t('Kitchen — Collect when ready')}
                  </div>
                  {confirmation.kitchenItems.map((i, idx) => (
                    <div key={idx} style={{ fontSize: 14, color: '#1e3a8a', fontWeight: 600 }}>
                      {i.qty}× {i.name}
                      {i.modifier_summary ? ` (${i.modifier_summary})` : ''}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ padding: '0 28px 24px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                onClick={() => navigate(`/pos/billing/${confirmation.orderId}`)}
                style={{
                  width: '100%',
                  padding: '13px',
                  background: THEME.primary,
                  color: '#fff',
                  border: 'none',
                  borderRadius: 10,
                  fontSize: 15,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {t('Pay Now')}
              </button>
              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  onClick={() => setConfirmation(null)}
                  style={{
                    flex: 1,
                    padding: '12px',
                    background: THEME.bgApp,
                    color: '#374151',
                    border: 'none',
                    borderRadius: 10,
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {t('+ Add Items')}
                </button>
                <button
                  onClick={() => navigate('/pos')}
                  style={{
                    flex: 1,
                    padding: '12px',
                    background: THEME.bgApp,
                    color: '#374151',
                    border: 'none',
                    borderRadius: 10,
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}