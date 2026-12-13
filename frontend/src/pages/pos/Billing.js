
import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  MdArrowBack,
  MdPayment,
  MdAdd,
  MdPrint,
  MdRefresh,
  MdCheckCircle,
  MdHourglassEmpty,
  MdErrorOutline,
  MdRestaurant,
  MdLocalBar,
  MdReceipt,
  MdAccessTime,
  MdDeleteOutline,
  MdClose,
  MdLock,
} from 'react-icons/md';
import { useAuth } from '../../context/AuthContext';
import { isStrictLogoutEnabled } from '../../utils/strictLogout';

const API = process.env.REACT_APP_API_URL || '/api';

const C = {
  primary: '#0F766E',
  primaryLight: '#F0FDFA',
  text: '#0F172A',
  muted: '#64748B',
  background: '#F1F5F9',
  border: '#E2E8F0',
  success: '#059669',
  successLight: '#ECFDF5',
  warning: '#D97706',
  warningLight: '#FFFBEB',
  danger: '#DC2626',
  dangerLight: '#FEF2F2',
};

const STATUS = {
  pending: { label: 'Pending', bg: '#F1F5F9', color: '#64748B' },
  in_kitchen: { label: 'In Kitchen', bg: '#DBEAFE', color: '#1D4ED8' },
  in_bar: { label: 'In Bar', bg: '#FEF3C7', color: '#B45309' },
  ready: { label: 'Ready', bg: '#DCFCE7', color: '#15803D' },
  served: { label: 'Served', bg: '#F0FDF4', color: '#15803D' },
};

const money = (value) =>
  `K${(Number(value) || 0).toLocaleString('en-ZM', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatDateTime = (value) => {
  if (!value) return '—';

  let dateValue = String(value);

  if (
    !dateValue.endsWith('Z') &&
    !/[+-]\d{2}:\d{2}$/.test(dateValue)
  ) {
    dateValue = dateValue.replace(' ', 'T') + 'Z';
  }

  const date = new Date(dateValue);

  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString('en-ZM', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
};

const isVoided = (item) => Boolean(item.voided_at);

const isCompleted = (item) =>
  ['ready', 'served'].includes(
    String(item.status || '').toLowerCase()
  );

const isRemovable = (item) =>
  !isVoided(item) && !isCompleted(item);

const getItemType = (item) =>
  item.item_type === 'bar' ||
  item.bar_product_id ||
  item.routes_to === 'bar'
    ? 'bar'
    : 'menu';

const button = {
  border: 'none',
  borderRadius: 7,
  cursor: 'pointer',
  fontWeight: 700,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  fontSize: 12,
  transition: 'background .2s ease',
};

const card = {
  background: '#fff',
  border: `1px solid ${C.border}`,
  borderRadius: 10,
  overflow: 'hidden',
};

export default function Billing() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const { logout } = useAuth();

  const [order, setOrder] = useState(null);
  const [vatEnabled, setVatEnabled] = useState(false);
  const [vatRate, setVatRate] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [printing, setPrinting] = useState(false);
  const [printMessage, setPrintMessage] = useState('');

  const [voidItem, setVoidItem] = useState(null);
  const [managerPassword, setManagerPassword] = useState('');
  const [voidReason, setVoidReason] = useState('');
  const [voiding, setVoiding] = useState(false);
  const [voidError, setVoidError] = useState('');

  const mountedRef = useRef(false);
  const requestRef = useRef(0);
  const loadingRef = useRef(false);
// Load VAT settings from the same settings endpoint used by Settings.js.
useEffect(() => {
  let cancelled = false;

  const loadVatSettings = async () => {
    try {
      const response = await axios.get(`${API}/settings`);

      // Settings API returns a flat key/value object.
      const settings = response.data || {};

      const enabled = ['true', '1', 'yes', 'on'].includes(
        String(settings.vat_enabled ?? '').trim().toLowerCase()
      );

      const rate = Number(settings.vat_rate);

      if (!cancelled) {
        setVatEnabled(enabled);
        setVatRate(
          Number.isFinite(rate)
            ? Math.max(0, Math.min(100, rate))
            : 0
        );
      }
    } catch (error) {
      console.error('Failed to load VAT settings:', error);
    }
  };

  loadVatSettings();

  return () => {
    cancelled = true;
  };
}, []);
  // Load this particular customer's order.
  const load = useCallback(async (silent = false) => {
    if (loadingRef.current || !orderId) return;

    loadingRef.current = true;
    const requestId = ++requestRef.current;

    if (!silent) setRefreshing(true);

    try {
      const response = await axios.get(`${API}/orders/${orderId}`);

      if (
        !mountedRef.current ||
        requestId !== requestRef.current
      ) return;

      if (
        !response.data?.id ||
        String(response.data.id) !== String(orderId)
      ) {
        throw new Error('Invalid order response');
      }

      setOrder(response.data);
      setLoadError('');
    } catch (error) {
      if (
        !mountedRef.current ||
        requestId !== requestRef.current
      ) return;

      setLoadError(
        error.response?.data?.error ||
        'Unable to load order details. Please try again.'
      );
    } finally {
      if (
        mountedRef.current &&
        requestId === requestRef.current
      ) {
        loadingRef.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [orderId]);

  useEffect(() => {
    mountedRef.current = true;
    load();

    const timer = setInterval(() => load(true), 10000);

    return () => {
      mountedRef.current = false;
      requestRef.current += 1;
      loadingRef.current = false;
      clearInterval(timer);
    };
  }, [load]);

  const allItems = Array.isArray(order?.items) ? order.items : [];
  const activeItems = allItems.filter((item) => !isVoided(item));
  const voidedItems = allItems.filter(isVoided);

  const isOpen =
    String(order?.status || '').toLowerCase() === 'open';

  const readyCount = activeItems.filter(isCompleted).length;
  const notReadyCount = activeItems.length - readyCount;

  const allReady =
    activeItems.length > 0 &&
    readyCount === activeItems.length;

  const canPay = isOpen && activeItems.length > 0;

  const progress =
    activeItems.length > 0
      ? (readyCount / activeItems.length) * 100
      : 0;

  const totalQty = activeItems.reduce(
    (sum, item) => sum + (Number(item.qty) || 0),
    0
  );
  // VAT is informational only. It must never change the order total.
const vatBase = Number(order?.subtotal ?? order?.total_amount) || 0;

const vatAmount = vatEnabled && vatRate > 0
  ? Math.round((vatBase * vatRate / 100) * 100) / 100
  : 0;

 const orderType = (() => {
  if (order?.type === 'table') {
    return order.table_number
      ? `Table ${order.table_number}`
      : 'Table Order';
  }

  if (order?.type === 'room_service') {
    return order.guest_name
      ? `Room Service — ${order.guest_name}`
      : 'Room Service';
  }

  return order?.type
    ? order.type.replace(/_/g, ' ').replace(/\b\w/g, char => char.toUpperCase())
    : 'Order';
})();

  const addMoreItems = () => {
    if (!order) return;

    if (order.table_id) {
      navigate(`/pos/order/${order.table_id}`);
      return;
    }

    const booking = order.booking_id
      ? `?bookingId=${encodeURIComponent(order.booking_id)}`
      : '';

    navigate(`/pos/order/room${booking}`);
  };

  const printBill = async () => {
    if (printing || !order) return;

    setPrinting(true);
    setPrintMessage('');

    try {
      await axios.post(`${API}/orders/${orderId}/print-bill`);

      setPrintMessage('Bill sent to printer.');

      if (isStrictLogoutEnabled()) {
        logout();
        navigate('/login');
      }
    } catch (error) {
      setPrintMessage(
        error.response?.data?.error ||
        'Unable to print bill. Check the printer connection.'
      );
    } finally {
      setPrinting(false);
    }
  };

  const openVoidModal = (item) => {
    setVoidItem(item);
    setManagerPassword('');
    setVoidReason('');
    setVoidError('');
  };

  const closeVoidModal = () => {
    if (voiding) return;

    setVoidItem(null);
    setManagerPassword('');
    setVoidReason('');
    setVoidError('');
  };

  const submitVoid = async (event) => {
    event.preventDefault();

    if (!voidItem || voiding) return;

    if (!managerPassword.trim()) {
      setVoidError('Enter the manager password.');
      return;
    }

    if (!voidReason.trim()) {
      setVoidError('Please provide a reason for removing this item.');
      return;
    }

    setVoiding(true);
    setVoidError('');

    try {
      await axios.post(
        `${API}/orders/${orderId}/items/${voidItem.id}/void`,
        {
          manager_password: managerPassword,
          reason: voidReason.trim(),
        }
      );

      setVoidItem(null);
      setManagerPassword('');
      setVoidReason('');
      setPrintMessage('Item successfully removed from the order.');

      await load();
    } catch (error) {
      setVoidError(
        error.response?.data?.error ||
        'Unable to remove this item. Please check the manager password and try again.'
      );
    } finally {
      setVoiding(false);
    }
  };

  if (loading && !order) {
    return (
      <div style={{
        minHeight: 260,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        color: C.muted,
        fontFamily: 'Inter, sans-serif',
      }}>
        <MdRefresh size={23} />
        Loading order...
      </div>
    );
  }

  if (!order) {
    return (
      <div style={{
        padding: 24,
        maxWidth: 420,
        margin: '40px auto',
        textAlign: 'center',
        background: '#fff',
        border: `1px solid ${C.border}`,
        borderRadius: 12,
        fontFamily: 'Inter, sans-serif',
      }}>
        <MdErrorOutline size={38} color={C.danger} />
        <h3>{loadError ? 'Unable to load order' : 'Order not found'}</h3>
        <p style={{ color: C.muted, fontSize: 13 }}>{loadError}</p>

        <div style={{
          display: 'flex',
          gap: 8,
          justifyContent: 'center',
          flexWrap: 'wrap',
        }}>
          <button
            onClick={() => navigate('/pos')}
            style={{ ...button, padding: 10, background: C.background }}
          >
            <MdArrowBack /> Back to POS
          </button>

          <button
            onClick={() => load()}
            style={{ ...button, padding: 10, background: C.primary, color: '#fff' }}
          >
            <MdRefresh /> Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      width: '100%',
      minWidth: 0,
      boxSizing: 'border-box',
      background: C.background,
      fontFamily: 'Inter, system-ui, sans-serif',
      color: C.text,
      display: 'flex',
      flexDirection: 'column',
    }}>

      {/* HEADER */}
      <header style={{
        background: '#0F172A',
        color: '#fff',
        padding: '11px 15px',
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        minWidth: 0,
      }}>
        <button
          onClick={() => navigate('/pos')}
          aria-label="Back to POS"
          style={{
            ...button,
            width: 34,
            height: 34,
            background: 'rgba(255,255,255,.12)',
            color: '#fff',
            flexShrink: 0,
          }}
        >
          <MdArrowBack size={19} />
        </button>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontSize: 15,
            fontWeight: 800,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}>
            {order.order_number}
          </div>

          <div style={{
            fontSize: 11,
            color: '#CBD5E1',
            marginTop: 3,
            display: 'flex',
            flexWrap: 'wrap',
            gap: 5,
            alignItems: 'center',
          }}>
            <span>{orderType}</span>
            <span>·</span>
            <MdAccessTime size={12} />
            <span>{formatDateTime(order.created_at)}</span>
          </div>
        </div>

        <button
          onClick={() => load()}
          disabled={refreshing}
          aria-label="Refresh order"
          style={{
            ...button,
            width: 34,
            height: 34,
            background: 'rgba(255,255,255,.12)',
            color: '#fff',
            flexShrink: 0,
            opacity: refreshing ? 0.6 : 1,
          }}
        >
          <MdRefresh size={19} />
        </button>

        <span style={{
          padding: '5px 8px',
          borderRadius: 20,
          fontSize: 10,
          fontWeight: 800,
          background: isOpen ? C.success : '#475569',
          color: '#fff',
          whiteSpace: 'nowrap',
        }}>
          {String(order.status || 'unknown').toUpperCase()}
        </span>
      </header>

      {/* CONTENT */}
      <main style={{
        width: '100%',
        maxWidth: 760,
        minWidth: 0,
        boxSizing: 'border-box',
        padding: '14px 14px 18px',
        margin: '0 auto',
      }}>

        {loadError && (
          <div style={{
            background: C.dangerLight,
            border: '1px solid #FECACA',
            color: '#991B1B',
            padding: 10,
            borderRadius: 8,
            marginBottom: 12,
            fontSize: 12,
          }}>
            {loadError}
            <button
              onClick={() => load()}
              style={{
                ...button,
                marginLeft: 10,
                color: '#991B1B',
                background: 'transparent',
              }}
            >
              Retry
            </button>
          </div>
        )}

        {/* ORDER SUMMARY */}
        <section style={{
          ...card,
          padding: 14,
          marginBottom: 12,
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}>
            <div>
              <div style={{
                color: C.muted,
                fontSize: 10,
                fontWeight: 800,
                textTransform: 'uppercase',
              }}>
                Order Summary
              </div>

              <div style={{
                fontSize: 16,
                fontWeight: 800,
                marginTop: 4,
              }}>
                {order.order_number}
              </div>

              <div style={{
  color: C.text,
  fontSize: 12,
  fontWeight: 700,
  marginTop: 5,
}}>
  Customer: {
    order.customer_name ||
    order.guest_name ||
    'Not provided'
  }
</div>
            </div>

            <div style={{ textAlign: 'right' }}>
              <div style={{ color: C.muted, fontSize: 10 }}>
                Active Items
              </div>

              <div style={{
                fontSize: 20,
                fontWeight: 900,
                color: C.primary,
              }}>
                {activeItems.length}
              </div>
            </div>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr 1fr',
            gap: 8,
            borderTop: `1px solid ${C.border}`,
            marginTop: 12,
            paddingTop: 11,
          }}>
            <div>
              <div style={{ color: C.muted, fontSize: 10 }}>Quantity</div>
              <strong style={{ fontSize: 13 }}>{totalQty} units</strong>
            </div>

            <div>
              <div style={{ color: C.muted, fontSize: 10 }}>Voided</div>
              <strong style={{
                fontSize: 13,
                color: voidedItems.length ? C.danger : C.text,
              }}>
                {voidedItems.length}
              </strong>
            </div>

            <div>
              <div style={{ color: C.muted, fontSize: 10 }}>Order Type</div>
              <strong style={{ fontSize: 12 }}>
  {order.type === 'table'
    ? 'Table'
    : order.type === 'room_service'
      ? 'Room Service'
      : 'Other'}
</strong>
            </div>
          </div>
        </section>

        {/* PREPARATION PROGRESS */}
        {isOpen && activeItems.length > 0 && (
          <section style={{
            ...card,
            padding: 13,
            marginBottom: 12,
            background: allReady ? C.successLight : C.warningLight,
            borderColor: allReady ? '#A7F3D0' : '#FDE68A',
          }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
            }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}>
                {allReady
                  ? <MdCheckCircle color={C.success} size={20} />
                  : <MdHourglassEmpty color={C.warning} size={20} />}

                <div>
                  <div style={{ fontSize: 13, fontWeight: 800 }}>
                    {allReady
                      ? 'All items ready!'
                      : `Waiting for ${notReadyCount} item(s)`}
                  </div>

                  <div style={{
                    color: C.muted,
                    fontSize: 10,
                    marginTop: 2,
                  }}>
                    {readyCount} of {activeItems.length} items ready
                  </div>
                </div>
              </div>

              <strong style={{ fontSize: 15 }}>
                {readyCount}/{activeItems.length}
              </strong>
            </div>

            <div style={{
              height: 6,
              borderRadius: 10,
              background: '#E2E8F0',
              marginTop: 10,
              overflow: 'hidden',
            }}>
              <div style={{
                height: '100%',
                width: `${progress}%`,
                background: allReady ? C.success : C.warning,
                transition: 'width .3s ease',
              }} />
            </div>
          </section>
        )}

        {/* EMPTY ORDER */}
        {activeItems.length === 0 && isOpen && (
          <section style={{
            ...card,
            padding: 20,
            marginBottom: 12,
            textAlign: 'center',
          }}>
            <MdReceipt size={30} color={C.muted} />

            <div style={{
              fontWeight: 800,
              marginTop: 7,
              fontSize: 14,
            }}>
              No active items
            </div>

            <p style={{ color: C.muted, fontSize: 11 }}>
              Add items to this order before proceeding to payment.
            </p>

            <button
              onClick={addMoreItems}
              style={{
                ...button,
                padding: '9px 14px',
                background: C.primary,
                color: '#fff',
                margin: '5px auto 0',
              }}
            >
              <MdAdd /> Add Items
            </button>
          </section>
        )}

        {/* ORDER ITEMS */}
        <section style={{ ...card, marginBottom: 12 }}>
          <div style={{
            padding: '12px 14px',
            borderBottom: `1px solid ${C.border}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}>
            <strong style={{ fontSize: 13 }}>Order Items</strong>

            <span style={{ color: C.muted, fontSize: 10 }}>
              {activeItems.length} active
            </span>
          </div>

          {allItems.length === 0 && (
            <div style={{
              padding: 20,
              textAlign: 'center',
              color: C.muted,
              fontSize: 12,
            }}>
              No items found.
            </div>
          )}

          {allItems.map((item, index) => {
            const voided = isVoided(item);
            const statusKey = String(item.status || 'pending').toLowerCase();
            const status = STATUS[statusKey] || STATUS.pending;
            const completed = isCompleted(item);
            const type = getItemType(item);

            const qty = Number(item.qty) || 0;
            const unitPrice = Number(item.unit_price ?? item.price ?? 0);
            const lineTotal = Number(
              item.line_total ?? unitPrice * qty
            );

            return (
              <div
                key={item.id || index}
                style={{
                  padding: '11px 13px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 9,
                  borderBottom: index < allItems.length - 1
                    ? `1px solid ${C.border}`
                    : 'none',
                  background: voided ? C.dangerLight : '#fff',
                  minWidth: 0,
                }}
              >
                <div style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: voided
                    ? '#FEE2E2'
                    : completed
                      ? '#DCFCE7'
                      : C.background,
                  color: voided
                    ? C.danger
                    : completed
                      ? C.success
                      : C.muted,
                  fontSize: 12,
                  fontWeight: 800,
                }}>
                  {qty}×
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    fontWeight: 750,
                    fontSize: 12,
                    overflowWrap: 'anywhere',
                    color: voided ? C.muted : C.text,
                    textDecoration: voided ? 'line-through' : 'none',
                  }}>
                    {item.item_name || item.name || 'Unnamed item'}
                  </div>

                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    marginTop: 3,
                    fontSize: 9,
                    fontWeight: 700,
                    color: type === 'bar' ? '#B45309' : C.primary,
                  }}>
                    {type === 'bar'
                      ? <MdLocalBar size={12} />
                      : <MdRestaurant size={12} />}

                    {type === 'bar' ? 'BAR' : 'KITCHEN / MENU'}
                  </div>

                  {item.modifier_summary && (
                    <div style={{
                      color: C.warning,
                      fontSize: 10,
                      marginTop: 3,
                    }}>
                      {item.modifier_summary}
                    </div>
                  )}

                  {item.notes && (
                    <div style={{
                      color: C.muted,
                      fontSize: 10,
                      fontStyle: 'italic',
                      marginTop: 2,
                    }}>
                      {item.notes}
                    </div>
                  )}

                  <div style={{
                    color: C.muted,
                    fontSize: 10,
                    marginTop: 3,
                  }}>
                    {money(unitPrice)} each
                  </div>

                  {voided && (
                    <div style={{
                      color: '#991B1B',
                      fontSize: 10,
                      fontWeight: 700,
                      marginTop: 4,
                    }}>
                      VOIDED {item.void_reason ? `— ${item.void_reason}` : ''}
                    </div>
                  )}
                </div>

                <div style={{
                  textAlign: 'right',
                  flexShrink: 0,
                  minWidth: 75,
                }}>
                  <div style={{
                    fontSize: 12,
                    fontWeight: 900,
                    color: voided ? C.muted : C.text,
                    textDecoration: voided ? 'line-through' : 'none',
                  }}>
                    {money(lineTotal)}
                  </div>

                  {!voided && (
                    <span style={{
                      display: 'inline-block',
                      marginTop: 5,
                      padding: '3px 6px',
                      borderRadius: 12,
                      fontSize: 9,
                      fontWeight: 800,
                      background: status.bg,
                      color: status.color,
                      whiteSpace: 'nowrap',
                    }}>
                      {status.label}
                    </span>
                  )}

                  {!voided && isOpen && (
                    <div>
                      {isRemovable(item) ? (
                        <button
                          type="button"
                          onClick={() => openVoidModal(item)}
                          style={{
                            ...button,
                            marginTop: 6,
                            padding: '5px 7px',
                            background: C.dangerLight,
                            color: C.danger,
                            fontSize: 10,
                            width: '100%',
                          }}
                          title="Remove item"
                        >
                          <MdDeleteOutline size={14} />
                          Remove
                        </button>
                      ) : (
                        <span style={{
                          display: 'block',
                          fontSize: 9,
                          color: C.muted,
                          marginTop: 6,
                        }}>
                          Locked
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </section>

        {/* BILL SUMMARY */}
        <section style={{ ...card, padding: 14 }}>
          <strong style={{
            fontSize: 13,
            display: 'block',
            marginBottom: 12,
          }}>
            Bill Summary
          </strong>

         <div style={{
  display: 'flex',
  justifyContent: 'space-between',
  fontSize: 12,
  color: C.muted,
  marginBottom: 9,
}}>
  <span>Subtotal</span>
  <strong style={{ color: C.text }}>
    {money(order.subtotal)}
  </strong>
</div>

{/* VAT — display only; does not increase the total */}
{vatEnabled && vatRate > 0 && (
  <div style={{
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: 12,
    color: C.muted,
    marginBottom: 9,
  }}>
    <span>VAT ({vatRate}%)</span>
    <strong style={{ color: C.text }}>
      {money(vatAmount)}
    </strong>
  </div>
)}

          {Number(order.discount_amount) > 0 && (
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 12,
              color: C.success,
              marginBottom: 9,
            }}>
              <span>Discount</span>
              <strong>-{money(order.discount_amount)}</strong>
            </div>
          )}

          {Number(order.tax_amount) > 0 && (
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 12,
              color: C.muted,
              marginBottom: 9,
            }}>
              <span>Tax</span>
              <strong style={{ color: C.text }}>
                {money(order.tax_amount)}
              </strong>
            </div>
          )}

          <div style={{
            borderTop: `1px solid ${C.border}`,
            paddingTop: 11,
            marginTop: 11,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}>
            <strong style={{ fontSize: 14 }}>Total</strong>

            <strong style={{
              fontSize: 21,
              color: C.primary,
            }}>
              {money(order.total_amount)}
            </strong>
          </div>

          {voidedItems.length > 0 && (
            <div style={{
              marginTop: 10,
              padding: 9,
              borderRadius: 7,
              background: C.dangerLight,
              color: '#991B1B',
              fontSize: 10,
            }}>
              {voidedItems.length} voided item(s) are retained for audit purposes.
              They should not be included in the payable total.
            </div>
          )}
        </section>
      </main>

      {/* ACTION BAR */}
      {isOpen && (
        <footer style={{
          width: '100%',
          minWidth: 0,
          boxSizing: 'border-box',
          background: '#fff',
          borderTop: `1px solid ${C.border}`,
          padding: '10px 14px',
          marginTop: 2,
        }}>
          <div style={{
            width: '100%',
            maxWidth: 760,
            margin: '0 auto',
          }}>
            {printMessage && (
              <div style={{
                fontSize: 10,
                marginBottom: 7,
                color: printMessage.toLowerCase().includes('unable')
                  ? C.danger
                  : C.success,
              }}>
                {printMessage}
              </div>
            )}

            <div style={{
              display: 'flex',
              gap: 8,
              alignItems: 'stretch',
            }}>
              <button
                onClick={addMoreItems}
                style={{
                  ...button,
                  flex: 1,
                  minWidth: 0,
                  padding: '10px 8px',
                  background: C.background,
                  color: C.text,
                }}
              >
                <MdAdd size={17} /> Add Items
              </button>

              <button
                onClick={printBill}
                disabled={printing}
                style={{
                  ...button,
                  flex: 1,
                  minWidth: 0,
                  padding: '10px 8px',
                  background: C.background,
                  color: C.text,
                  opacity: printing ? 0.6 : 1,
                }}
              >
                <MdPrint size={17} />
                {printing ? 'Printing...' : 'Print Bill'}
              </button>

              <button
                onClick={() => canPay && navigate(`/pos/payment/${orderId}`)}
                disabled={!canPay}
                style={{
                  ...button,
                  flex: 1.4,
                  minWidth: 0,
                  padding: '10px 8px',
                  background: canPay ? C.primary : '#CBD5E1',
                  color: '#fff',
                  cursor: canPay ? 'pointer' : 'not-allowed',
                }}
              >
                <MdPayment size={17} />
                {canPay ? 'Payment' : 'No Items'}
              </button>
            </div>
          </div>
        </footer>
      )}

      {!isOpen && (
        <footer style={{
          width: '100%',
          boxSizing: 'border-box',
          padding: 13,
          background: C.successLight,
          borderTop: '1px solid #BBF7D0',
          color: '#15803D',
          textAlign: 'center',
          fontSize: 12,
          fontWeight: 800,
        }}>
          <MdCheckCircle
            size={17}
            style={{ verticalAlign: 'middle', marginRight: 6 }}
          />
          Order Closed
        </footer>
      )}

      {/* REMOVE ITEM APPROVAL MODAL */}
      {voidItem && (
        <div
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeVoidModal();
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10000,
            background: 'rgba(15,23,42,.58)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 15,
            boxSizing: 'border-box',
          }}
        >
          <form
            onSubmit={submitVoid}
            style={{
              width: '100%',
              maxWidth: 390,
              background: '#fff',
              borderRadius: 12,
              padding: 19,
              boxShadow: '0 15px 50px rgba(0,0,0,.2)',
              boxSizing: 'border-box',
            }}
          >
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 12,
            }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}>
                <div style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: C.dangerLight,
                  color: C.danger,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <MdDeleteOutline size={19} />
                </div>

                <strong style={{ fontSize: 14 }}>
                  Remove Order Item
                </strong>
              </div>

              <button
                type="button"
                onClick={closeVoidModal}
                disabled={voiding}
                style={{
                  ...button,
                  background: C.background,
                  color: C.muted,
                  width: 28,
                  height: 28,
                }}
              >
                <MdClose size={17} />
              </button>
            </div>

            <div style={{
              background: C.background,
              borderRadius: 8,
              padding: 10,
              marginBottom: 13,
              fontSize: 12,
            }}>
              <strong>
                {voidItem.item_name || voidItem.name || 'Order item'}
              </strong>

              <div style={{ color: C.muted, marginTop: 3 }}>
                Quantity: {voidItem.qty} · {money(
                  voidItem.line_total ??
                  (
                    Number(voidItem.unit_price ?? voidItem.price ?? 0) *
                    Number(voidItem.qty || 0)
                  )
                )}
              </div>
            </div>

            <div style={{
              background: C.warningLight,
              color: '#92400E',
              borderRadius: 7,
              padding: 9,
              fontSize: 10,
              marginBottom: 13,
            }}>
              This action will void the item and retain its details in the audit history.
              Manager approval is required.
            </div>

            <label style={{
              display: 'block',
              fontSize: 11,
              fontWeight: 700,
              marginBottom: 5,
            }}>
              Manager Password
            </label>

            <div style={{ position: 'relative', marginBottom: 12 }}>
              <MdLock style={{
                position: 'absolute',
                left: 10,
                top: 11,
                color: C.muted,
              }} />

              <input
                type="password"
                autoComplete="current-password"
                value={managerPassword}
                onChange={(event) => setManagerPassword(event.target.value)}
                placeholder="Enter manager password"
                disabled={voiding}
                required
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '10px 10px 10px 34px',
                  border: `1px solid ${C.border}`,
                  borderRadius: 7,
                  fontSize: 12,
                  outlineColor: C.primary,
                }}
              />
            </div>

            <label style={{
              display: 'block',
              fontSize: 11,
              fontWeight: 700,
              marginBottom: 5,
            }}>
              Reason for Removal
            </label>

            <textarea
              value={voidReason}
              onChange={(event) => setVoidReason(event.target.value)}
              placeholder="Explain why this item is being removed..."
              rows={3}
              disabled={voiding}
              required
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: 10,
                border: `1px solid ${C.border}`,
                borderRadius: 7,
                fontSize: 12,
                resize: 'vertical',
                outlineColor: C.primary,
                fontFamily: 'inherit',
              }}
            />

            {voidError && (
              <div style={{
                color: C.danger,
                background: C.dangerLight,
                padding: 9,
                borderRadius: 7,
                fontSize: 11,
                marginTop: 10,
              }}>
                {voidError}
              </div>
            )}

            <div style={{
              display: 'flex',
              gap: 8,
              marginTop: 15,
            }}>
              <button
                type="button"
                onClick={closeVoidModal}
                disabled={voiding}
                style={{
                  ...button,
                  flex: 1,
                  padding: 10,
                  background: C.background,
                  color: C.text,
                }}
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={voiding}
                style={{
                  ...button,
                  flex: 1.3,
                  padding: 10,
                  background: C.danger,
                  color: '#fff',
                  opacity: voiding ? 0.6 : 1,
                }}
              >
                <MdDeleteOutline size={16} />
                {voiding ? 'Removing...' : 'Confirm Removal'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
