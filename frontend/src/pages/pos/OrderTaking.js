import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import {
  MdAdd,
  MdRemove,
  MdDelete,
  MdArrowBack,
  MdSend,
} from 'react-icons/md';
import toast from '../../utils/toast';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { isStrictLogoutEnabled } from '../../utils/strictLogout';

const API = process.env.REACT_APP_API_URL || '/api';

/* -------------------------------------------------------------------------- */
/*              Theme: one teal accent + neutral slate, red for alerts        */
/* -------------------------------------------------------------------------- */

const THEME = {
  primary:      '#0F766E',
  primaryDk:    '#115E59',
  primaryLight: '#F0FDFA',
  primaryBdr:   '#A7F3D0',
  textMain:     '#0F172A',
  textMuted:    '#64748B',
  textLight:    '#94A3B8',
  bgApp:        '#F1F5F9',
  bgRow:        '#F8FAFC',
  border:       '#E2E8F0',
  slate:        '#334155',
  slateBdr:     '#CBD5E1',
  danger:       '#DC2626',
  dangerLight:  '#FEF2F2',
  dangerBdr:    '#FECACA',
  warning:      '#B45309',
  warningLight: '#FFFBEB',
  warningBdr:   '#FDE68A',
};

/* -------------------------------------------------------------------------- */
/*                                  Helpers                                   */
/* -------------------------------------------------------------------------- */

const formatMoney = (value) => `K${(Number(value) || 0).toFixed(2)}`;

const toNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const isActive = (item) => String(item?.status || '').toLowerCase() === 'active';

const getItemPrice = (item) => toNumber(item?.price) + toNumber(item?.modifier_price);

const getItemKey = (item) =>
  item.item_type === 'bar' ? `bar-${item.bar_product_id}` : `menu-${item.id}`;

const getImageUrl = (image) => {
  if (!image) return null;
  if (/^https?:\/\//i.test(image)) return image;
  const base = API.replace(/\/api\/?$/, '');
  return `${base}${image.startsWith('/') ? '' : '/'}${image}`;
};

const mapBarProducts = (response) => {
  const products = Array.isArray(response)
    ? response
    : Array.isArray(response?.products)
      ? response.products
      : [];

  return products.filter(isActive).map((product) => ({
    ...product,
    id: `bar-${product.id}`,
    bar_product_id: product.id,
    item_type: 'bar',
    name: product.name,
    price: toNumber(product.selling_price),
    image: product.image,
    stock_quantity: toNumber(product.stock_quantity),
    routes_to: 'bar',
    modifiers: [],
    category_name: product.category_name || 'Bar Products',
  }));
};

/* ---- Where does an item get prepared? ------------------------------------ */
/* 'kitchen' | 'bar' | 'both' | 'other'  (other = no routing set on the item)  */

const routeOf = (item) => {
  if (item.item_type === 'bar' || item.routes_to === 'bar') return 'bar';
  if (item.routes_to === 'both') return 'both';
  if (item.routes_to === 'kitchen') return 'kitchen';
  return 'other';
};

const ROUTE_META = {
  kitchen: { label: 'Kitchen',       bg: THEME.primaryLight, color: THEME.primary, bdr: THEME.primaryBdr },
  bar:     { label: 'Bar',           bg: '#F1F5F9',          color: THEME.slate,   bdr: THEME.slateBdr },
  both:    { label: 'Kitchen & Bar', bg: '#fff',             color: THEME.primary, bdr: THEME.primaryBdr },
  other:   { label: 'Order',         bg: '#F1F5F9',          color: THEME.textMuted, bdr: THEME.border },
};

const destinationsOf = (list) => {
  let kitchen = false;
  let bar = false;
  list.forEach((item) => {
    const route = routeOf(item);
    if (route === 'kitchen') kitchen = true;
    else if (route === 'bar') bar = true;
    else if (route === 'both') {
      kitchen = true;
      bar = true;
    }
  });
  return { kitchen, bar };
};

/** The button says exactly where the items will go. */
const sendLabel = (list, t) => {
  const { kitchen, bar } = destinationsOf(list);
  if (kitchen && bar) return t('Send to Kitchen & Bar');
  if (kitchen) return t('Send to Kitchen');
  if (bar) return t('Send to Bar');
  return t('Send Order');
};

const buttonStyle = {
  border: 'none',
  borderRadius: 10,
  padding: '9px 14px',
  cursor: 'pointer',
  fontSize: 13,
  fontWeight: 600,
  fontFamily: 'inherit',
};

function RouteBadge({ route, label }) {
  const meta = ROUTE_META[route] || ROUTE_META.other;
  return (
    <span
      style={{
        fontSize: 9.5,
        background: meta.bg,
        color: meta.color,
        border: `1px solid ${meta.bdr}`,
        padding: '2px 7px',
        borderRadius: 10,
        fontWeight: 800,
        textTransform: 'uppercase',
        letterSpacing: '0.03em',
        whiteSpace: 'nowrap',
      }}
    >
      {label || meta.label}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*                              Modifier modal                                */
/* -------------------------------------------------------------------------- */

function ModifierModal({ item, onConfirm, onCancel }) {
  const { t } = useLanguage();
  const [selections, setSelections] = useState({});
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const modifiers = Array.isArray(item.modifiers) ? item.modifiers : [];

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const toggle = (modId, option, type) => {
    setError('');
    setSelections((previous) => {
      if (type === 'single') {
        const current = previous[modId];
        return { ...previous, [modId]: current?.id === option.id ? null : option };
      }
      const current = Array.isArray(previous[modId]) ? previous[modId] : [];
      const exists = current.some((selected) => selected.id === option.id);
      return {
        ...previous,
        [modId]: exists ? current.filter((selected) => selected.id !== option.id) : [...current, option],
      };
    });
  };

  const isSelected = (modId, optionId, type) => {
    const selected = selections[modId];
    if (type === 'single') return selected?.id === optionId;
    return Array.isArray(selected) && selected.some((option) => option.id === optionId);
  };

  const selectedOptions = modifiers.flatMap((modifier) => {
    const selected = selections[modifier.id];
    if (!selected) return [];
    return Array.isArray(selected) ? selected : [selected];
  });

  const extraPrice = selectedOptions.reduce((sum, option) => sum + toNumber(option.extra_price), 0);

  const confirm = () => {
    const missingRequired = modifiers.find((modifier) => {
      if (!modifier.required) return false;
      const selected = selections[modifier.id];
      return Array.isArray(selected) ? selected.length === 0 : !selected;
    });

    if (missingRequired) {
      setError(`${t('Please select an option for')} ${missingRequired.name}.`);
      return;
    }

    const summary = modifiers
      .map((modifier) => {
        const selected = selections[modifier.id];
        const options = Array.isArray(selected) ? selected : selected ? [selected] : [];
        if (!options.length) return '';
        return `${modifier.name}: ${options.map((option) => option.name).join(', ')}`;
      })
      .filter(Boolean)
      .join(' | ');

    onConfirm({ modifier_price: extraPrice, modifier_summary: summary, notes: note.trim() });
  };

  return (
    <div
      onClick={onCancel}
      style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(2px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modifier-modal-title"
        onClick={(event) => event.stopPropagation()}
        style={{ background: '#fff', borderRadius: 16, padding: 24, width: '100%', maxWidth: 480, maxHeight: '85vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
          <h3 id="modifier-modal-title" style={{ margin: 0, fontSize: 18, fontWeight: 800, color: THEME.textMain }}>{item.name}</h3>
          <RouteBadge route={routeOf(item)} />
        </div>
        <p style={{ margin: '0 0 20px', fontSize: 13, color: THEME.textMuted }}>{t('Customize your order')}</p>

        {modifiers.map((modifier) => (
          <div key={modifier.id} style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 9 }}>
              {modifier.name}{' '}
              {modifier.required ? (
                <span style={{ color: THEME.danger, fontSize: 11 }}>* {t('Required')}</span>
              ) : (
                <span style={{ color: THEME.textMuted, fontSize: 11 }}>({t('Optional')})</span>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {(modifier.options || []).map((option) => {
                const selected = isSelected(modifier.id, option.id, modifier.type);
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => toggle(modifier.id, option, modifier.type)}
                    aria-pressed={selected}
                    style={{
                      padding: '10px 14px',
                      borderRadius: 10,
                      border: selected ? `2px solid ${THEME.primary}` : `1px solid ${THEME.border}`,
                      background: selected ? THEME.primaryLight : '#fff',
                      color: selected ? THEME.primary : '#374151',
                      fontSize: 13,
                      cursor: 'pointer',
                      fontWeight: selected ? 700 : 500,
                      fontFamily: 'inherit',
                    }}
                  >
                    {option.name}
                    {toNumber(option.extra_price) > 0 ? ` +${formatMoney(option.extra_price)}` : ''}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        <div style={{ marginBottom: 18 }}>
          <label htmlFor="order-special-note" style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 7 }}>
            {t('Special Instructions')}
          </label>
          <textarea
            id="order-special-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={300}
            rows={3}
            placeholder="e.g. no onions, well done..."
            style={{ width: '100%', padding: '10px 12px', border: `1px solid ${THEME.border}`, borderRadius: 10, fontSize: 13, outline: 'none', resize: 'vertical', boxSizing: 'border-box', fontFamily: 'inherit' }}
          />
          <div style={{ textAlign: 'right', fontSize: 10, color: THEME.textMuted }}>{note.length}/300</div>
        </div>

        {error && (
          <div role="alert" style={{ padding: 10, background: THEME.dangerLight, color: THEME.danger, borderRadius: 8, fontSize: 12, marginBottom: 14 }}>
            {error}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', borderTop: `1px solid ${THEME.border}`, paddingTop: 16 }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 800 }}>
              {t('Total')}: {formatMoney(toNumber(item.price) + extraPrice)}
            </div>
            {extraPrice > 0 && (
              <div style={{ fontSize: 11, color: THEME.textMuted }}>+{formatMoney(extraPrice)} {t('modifiers')}</div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={onCancel} style={{ ...buttonStyle, background: THEME.bgApp, color: THEME.textMain }}>
              {t('Cancel')}
            </button>
            <button type="button" onClick={confirm} style={{ ...buttonStyle, background: THEME.primary, color: '#fff', fontWeight: 700 }}>
              {t('Add to Order')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function LoadingMessage({ children }) {
  return <div style={{ padding: 30, textAlign: 'center', color: THEME.textMuted, fontSize: 13 }}>{children}</div>;
}

/* -------------------------------------------------------------------------- */
/*                                   Main                                     */
/* -------------------------------------------------------------------------- */

export default function OrderTaking() {
  const { t } = useLanguage();
  const { tableId } = useParams();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [searchParams] = useSearchParams();

  const isRoom = tableId === 'room';
  const preselectedBooking = searchParams.get('bookingId');
  const strictLogout = isStrictLogoutEnabled();

  // Keep the latest translator in a ref so changing language never re-runs the loaders
  const tRef = useRef(t);
  tRef.current = t;

  const [table, setTable] = useState(null);
  const [existingOrder, setExistingOrder] = useState(null);
  const [existingItems, setExistingItems] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [barProducts, setBarProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [cart, setCart] = useState([]);
  const [selCat, setSelCat] = useState('all');
  const [search, setSearch] = useState('');
  const [modalItem, setModalItem] = useState(null);
  const [bookingId, setBookingId] = useState(preselectedBooking || '');
  const [bookings, setBookings] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingOrder, setLoadingOrder] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [confirmation, setConfirmation] = useState(null);

  /* ------------------------------ Loading ------------------------------- */

  useEffect(() => {
    let cancelled = false;

    const loadData = async () => {
      const tr = tRef.current;
      setLoading(true);
      setLoadError('');

      const requests = [
        axios.get(`${API}/menu-items`),
        axios.get(`${API}/bar-management/products`),
        axios.get(`${API}/menu-categories`),
        isRoom ? axios.get(`${API}/bookings?status=checked_in`) : axios.get(`${API}/tables`),
      ];

      try {
        const results = await Promise.allSettled(requests);
        if (cancelled) return;

        const [menuResult, barResult, categoryResult, locationResult] = results;

        if (menuResult.status === 'fulfilled') {
          const data = Array.isArray(menuResult.value.data) ? menuResult.value.data : [];
          setMenuItems(data.filter(isActive));
        } else {
          setMenuItems([]);
          setLoadError(tr('Could not load menu items'));
        }

        if (barResult.status === 'fulfilled') {
          setBarProducts(mapBarProducts(barResult.value.data));
        } else {
          setBarProducts([]);
          toast.error(tr('Could not load bar products'));
        }

        setCategories(
          categoryResult.status === 'fulfilled' && Array.isArray(categoryResult.value.data)
            ? categoryResult.value.data
            : []
        );

        if (isRoom) {
          if (locationResult.status === 'fulfilled') {
            setBookings(Array.isArray(locationResult.value.data) ? locationResult.value.data : []);
          } else {
            setBookings([]);
            toast.error(tr('Could not load checked-in bookings'));
          }
        } else if (locationResult.status === 'fulfilled') {
          const tables = Array.isArray(locationResult.value.data) ? locationResult.value.data : [];
          setTable(tables.find((entry) => Number(entry.id) === Number(tableId)) || null);
        } else {
          setTable(null);
          toast.error(tr('Could not load table information'));
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Order screen loading error:', error);
          setLoadError(tr('Unable to load order screen'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadData();
    return () => {
      cancelled = true;
    };
  }, [tableId, isRoom]);

  // Find the existing open order for this table / room booking
  useEffect(() => {
    let cancelled = false;

    const loadExistingOrder = async () => {
      setExistingOrder(null);
      setExistingItems([]);

      const referenceId = isRoom ? bookingId : tableId;
      if (!referenceId) return;

      setLoadingOrder(true);
      try {
        const response = await axios.get(`${API}/orders?status=open`);
        const orders = Array.isArray(response.data) ? response.data : [];

        const order = orders.find((entry) =>
          isRoom
            ? Number(entry.booking_id) === Number(referenceId) && entry.type === 'room_service'
            : Number(entry.table_id) === Number(referenceId)
        );

        if (!order || cancelled) return;

        const detailResponse = await axios.get(`${API}/orders/${order.id}`);
        if (cancelled) return;

        setExistingOrder(detailResponse.data);
        setExistingItems(Array.isArray(detailResponse.data.items) ? detailResponse.data.items : []);
      } catch (error) {
        if (!cancelled) {
          console.error('Could not load existing order:', error);
          toast.error(tRef.current('Could not load existing order'));
        }
      } finally {
        if (!cancelled) setLoadingOrder(false);
      }
    };

    if (!isRoom || bookingId) loadExistingOrder();

    return () => {
      cancelled = true;
    };
  }, [tableId, isRoom, bookingId]);

  // After a send, bar stock has changed: refresh it so we never oversell
  const refreshBarProducts = useCallback(async () => {
    try {
      const response = await axios.get(`${API}/bar-management/products`);
      setBarProducts(mapBarProducts(response.data));
    } catch (_) {
      /* stock check on the server still protects us */
    }
  }, []);

  /* ----------------------------- Derived data ---------------------------- */

  const allItems = useMemo(
    () => [
      ...menuItems.map((item) => ({ ...item, item_type: 'menu', price: toNumber(item.price) })),
      ...barProducts,
    ],
    [menuItems, barProducts]
  );

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    return allItems.filter((item) => {
      const matchCategory =
        selCat === 'all' ||
        (selCat === 'bar' && item.item_type === 'bar') ||
        (selCat !== 'bar' && item.item_type === 'menu' && String(item.category_id) === String(selCat));
      const matchSearch = !query || String(item.name || '').toLowerCase().includes(query);
      return matchCategory && matchSearch;
    });
  }, [allItems, selCat, search]);

  const subtotal = useMemo(() => cart.reduce((sum, item) => sum + item.qty * getItemPrice(item), 0), [cart]);
  const totalCartQuantity = useMemo(() => cart.reduce((sum, item) => sum + toNumber(item.qty), 0), [cart]);

  // Cart grouped by where each item will be prepared
  const cartGroups = useMemo(
    () =>
      ['kitchen', 'bar', 'both', 'other']
        .map((route) => ({ route, items: cart.filter((item) => routeOf(item) === route) }))
        .filter((group) => group.items.length > 0),
    [cart]
  );

  const kitchenOnlyItems = useMemo(() => cart.filter((item) => routeOf(item) === 'kitchen'), [cart]);
  const barOnlyItems = useMemo(() => cart.filter((item) => routeOf(item) === 'bar'), [cart]);
  const canSplit = !strictLogout && kitchenOnlyItems.length > 0 && barOnlyItems.length > 0;
  const qtyOf = (list) => list.reduce((sum, item) => sum + toNumber(item.qty), 0);

  /* ------------------------------ Cart logic ----------------------------- */

  const addToCart = (item, options = {}) => {
    setCart((previous) => {
      const isBar = item.item_type === 'bar';
      const availableStock = toNumber(item.stock_quantity);

      const currentBarQuantity = isBar
        ? previous
            .filter((entry) => entry.item_type === 'bar' && Number(entry.bar_product_id) === Number(item.bar_product_id))
            .reduce((sum, entry) => sum + toNumber(entry.qty), 0)
        : 0;

      if (isBar && currentBarQuantity + 1 > availableStock) {
        toast.warning(
          `${t('Insufficient stock for')} ${item.name}. ${t('Available')}: ${Math.max(0, availableStock - currentBarQuantity)}`
        );
        return previous;
      }

      const modifierSummary = options.modifier_summary || '';
      const notes = options.notes || '';

      const existingIndex = previous.findIndex(
        (entry) =>
          getItemKey(entry) === getItemKey(item) &&
          (entry.modifier_summary || '') === modifierSummary &&
          (entry.notes || '') === notes &&
          toNumber(entry.modifier_price) === toNumber(options.modifier_price)
      );

      if (existingIndex >= 0) {
        return previous.map((entry, index) =>
          index === existingIndex ? { ...entry, qty: toNumber(entry.qty) + 1 } : entry
        );
      }

      return [
        ...previous,
        {
          ...item,
          qty: 1,
          modifier_price: toNumber(options.modifier_price),
          modifier_summary: modifierSummary,
          notes,
          cartId: `${Date.now()}-${Math.random()}`,
        },
      ];
    });
  };

  const addItem = (item) => {
    if (submitting) return;

    if (item.item_type === 'bar') {
      const availableStock = toNumber(item.stock_quantity);
      const alreadyInCart = cart
        .filter((entry) => entry.item_type === 'bar' && Number(entry.bar_product_id) === Number(item.bar_product_id))
        .reduce((sum, entry) => sum + toNumber(entry.qty), 0);

      if (availableStock <= 0) {
        toast.warning(t('This bar product is out of stock'));
        return;
      }
      if (alreadyInCart >= availableStock) {
        toast.warning(t('Insufficient bar product stock'));
        return;
      }
    }

    if ((item.modifiers || []).length > 0) {
      setModalItem(item);
      return;
    }

    addToCart(item, { modifier_price: 0, modifier_summary: '', notes: '' });
  };

  const updateQty = (cartId, delta) => {
    setCart((previous) => {
      const currentItem = previous.find((entry) => entry.cartId === cartId);
      if (!currentItem) return previous;

      const newQuantity = Math.max(1, toNumber(currentItem.qty) + delta);

      if (currentItem.item_type === 'bar' && delta > 0) {
        const otherQuantity = previous
          .filter(
            (entry) =>
              entry.item_type === 'bar' &&
              Number(entry.bar_product_id) === Number(currentItem.bar_product_id) &&
              entry.cartId !== cartId
          )
          .reduce((sum, entry) => sum + toNumber(entry.qty), 0);

        const availableStock = toNumber(currentItem.stock_quantity);

        if (newQuantity + otherQuantity > availableStock) {
          toast.warning(`${t('Insufficient stock')}. ${t('Available')}: ${Math.max(0, availableStock - otherQuantity)}`);
          return previous;
        }
      }

      return previous.map((entry) => (entry.cartId === cartId ? { ...entry, qty: newQuantity } : entry));
    });
  };

  const removeItem = (cartId) => setCart((previous) => previous.filter((item) => item.cartId !== cartId));

  // Validate combined bar quantities for the items being sent
  const validateBarStock = (list) => {
    const quantities = new Map();

    list.forEach((item) => {
      if (item.item_type !== 'bar') return;
      const id = Number(item.bar_product_id);
      const current = quantities.get(id) || { qty: 0, stock: toNumber(item.stock_quantity), name: item.name };
      current.qty += toNumber(item.qty);
      current.stock = Math.min(current.stock, toNumber(item.stock_quantity));
      quantities.set(id, current);
    });

    for (const product of quantities.values()) {
      if (product.qty > product.stock) {
        toast.warning(`${t('Insufficient stock for')} ${product.name}. ${t('Available')}: ${product.stock}`);
        return false;
      }
    }
    return true;
  };

  /* ------------------------------ Sending -------------------------------- */

  // scope: 'all' sends the whole cart; 'kitchen' / 'bar' send only that department's items
  const submitOrder = async (scope = 'all') => {
    if (submitting) return;

    const sendItems = scope === 'kitchen' ? kitchenOnlyItems : scope === 'bar' ? barOnlyItems : cart;

    if (sendItems.length === 0) {
      toast.warning(t('Please add items to the order'));
      return;
    }
    if (isRoom && !bookingId) {
      toast.warning(t('Please select a room booking'));
      return;
    }
    if (!validateBarStock(sendItems)) return;
    if (sendItems.some((item) => !Number.isInteger(Number(item.qty)) || Number(item.qty) < 1)) {
      toast.warning(t('Please check item quantities'));
      return;
    }

    setSubmitting(true);

    try {
      const items = sendItems.map((item) => ({
        item_type: item.item_type === 'bar' ? 'bar' : 'menu',
        menu_item_id: item.item_type === 'bar' ? null : Number(item.id),
        bar_product_id: item.item_type === 'bar' ? Number(item.bar_product_id) : null,
        qty: Number(item.qty),
        modifier_price: toNumber(item.modifier_price),
        modifier_summary: item.modifier_summary || '',
        notes: item.notes || '',
      }));

      // What the confirmation screen lists, by destination
      const sentKitchen = sendItems.filter((item) => ['kitchen', 'both'].includes(routeOf(item)));
      const sentBar = sendItems.filter((item) => ['bar', 'both'].includes(routeOf(item)));
      const sentOther = sendItems.filter((item) => routeOf(item) === 'other');

      let orderId;
      let orderNumber;

      if (existingOrder) {
        const response = await axios.post(`${API}/orders/${existingOrder.id}/items`, { items });
        orderId = response.data.id || existingOrder.id;
        orderNumber = response.data.order_number || existingOrder.order_number;
      } else {
        const response = await axios.post(`${API}/orders`, {
          type: isRoom ? 'room_service' : 'table',
          table_id: isRoom ? null : Number(tableId),
          booking_id: isRoom ? Number(bookingId) : null,
          items,
        });
        orderId = response.data.id;
        orderNumber = response.data.order_number;
      }

      if (!orderId) throw new Error(t('The server did not return an order ID'));

      if (strictLogout) {
        logout();
        navigate('/login');
        return;
      }

      const updatedResponse = await axios.get(`${API}/orders/${orderId}`);
      const updatedOrder = updatedResponse.data;

      setExistingOrder(updatedOrder);
      setExistingItems(Array.isArray(updatedOrder.items) ? updatedOrder.items : []);

      // Remove only what was sent; anything else stays in the cart
      const sentIds = new Set(sendItems.map((item) => item.cartId));
      const remaining = cart.filter((item) => !sentIds.has(item.cartId));
      setCart(remaining);

      setConfirmation({
        orderId,
        orderNumber: orderNumber || updatedOrder.order_number || '',
        kitchenItems: sentKitchen,
        barItems: sentBar,
        otherItems: sentOther,
        remaining: qtyOf(remaining),
      });

      refreshBarProducts();
    } catch (error) {
      console.error('Order submission failed:', error);
      toast.error(
        error.response?.data?.error ||
          error.response?.data?.message ||
          error.message ||
          t('Error placing order')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const isVoided = (item) => Boolean(item.voided_at);
  const sendDisabled = cart.length === 0 || submitting || loading || loadingOrder || (isRoom && !bookingId);
  const mainSendLabel = canSplit
    ? `${t('Send all')} · ${sendLabel(cart, t).replace(`${t('Send')} `, '')}`
    : sendLabel(cart, t);

  const bigBtn = (disabled) => ({
    width: '100%',
    padding: '14px 12px',
    background: disabled ? '#CBD5E1' : THEME.primary,
    color: '#fff',
    border: 'none',
    borderRadius: 12,
    fontSize: 14.5,
    fontWeight: 800,
    cursor: disabled ? 'not-allowed' : 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    fontFamily: 'inherit',
    boxShadow: disabled ? 'none' : '0 4px 12px rgba(15,118,110,0.25)',
  });

  /* ------------------------------- Render -------------------------------- */

  return (
    <div style={{ display: 'flex', height: 'calc(100vh - 56px)', minHeight: 420, overflow: 'hidden', background: THEME.bgApp, fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}>
      {/* LEFT: MENU */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>
        {/* Header */}
        <div style={{ padding: '14px 18px', background: '#fff', borderBottom: `1px solid ${THEME.border}`, display: 'flex', alignItems: 'center', gap: 14, flexShrink: 0 }}>
          <button
            type="button"
            aria-label={t('Back')}
            onClick={() => navigate('/pos')}
            style={{ background: THEME.bgApp, border: 'none', color: THEME.textMain, cursor: 'pointer', width: 38, height: 38, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <MdArrowBack size={21} />
          </button>

          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 17, color: THEME.textMain }}>
              {isRoom ? t('Room Service') : `${t('Table')} ${table?.number || tableId}`}
            </div>
            <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 2 }}>
              {existingOrder
                ? `${t('Order')} ${existingOrder.order_number} — ${t('adding items')}`
                : isRoom
                  ? t('Select a checked-in booking')
                  : `${table?.capacity || '—'} ${t('seats')}`}
            </div>
          </div>

          {existingOrder && (
            <button
              type="button"
              onClick={() => navigate(`/pos/billing/${existingOrder.id}`)}
              style={{ ...buttonStyle, background: '#fff', color: THEME.primary, border: `1.5px solid ${THEME.primary}`, fontWeight: 700 }}
            >
              {t('View Bill')}
            </button>
          )}
        </div>

        {/* Room booking selector */}
        {isRoom && !preselectedBooking && (
          <div style={{ padding: '11px 16px', background: THEME.bgRow, borderBottom: `1px solid ${THEME.border}`, flexShrink: 0 }}>
            <label htmlFor="room-booking" style={{ display: 'block', fontSize: 11, fontWeight: 700, color: THEME.textMuted, marginBottom: 5 }}>
              {t('ROOM BOOKING')}
            </label>
            <select
              id="room-booking"
              value={bookingId}
              onChange={(event) => setBookingId(event.target.value)}
              style={{ width: '100%', padding: '10px 12px', border: `1px solid ${THEME.border}`, borderRadius: 10, fontSize: 14, outline: 'none', background: '#fff', fontFamily: 'inherit' }}
            >
              <option value="">— {t('Select room booking')} —</option>
              {bookings.map((booking) => (
                <option key={booking.id} value={booking.id}>
                  {t('Room')} {booking.room_number} — {booking.guest_name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Search */}
        <div style={{ padding: '11px 16px', background: THEME.bgRow, borderBottom: `1px solid ${THEME.border}`, flexShrink: 0 }}>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('Search menu...')}
            aria-label={t('Search menu')}
            style={{ width: '100%', padding: '10px 12px', border: `1px solid ${THEME.border}`, borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box', background: '#fff', fontFamily: 'inherit' }}
          />
        </div>

        {/* Categories */}
        <div style={{ display: 'flex', overflowX: 'auto', background: '#fff', borderBottom: `1px solid ${THEME.border}`, flexShrink: 0 }}>
          {[{ id: 'all', name: t('All') }, ...categories, { id: 'bar', name: '🍺 Bar Products' }].map((category) => {
            const active = selCat === String(category.id);
            return (
              <button
                type="button"
                key={category.id}
                onClick={() => setSelCat(String(category.id))}
                style={{
                  padding: '12px 16px',
                  background: 'none',
                  border: 'none',
                  borderBottom: active ? `3px solid ${THEME.primary}` : '3px solid transparent',
                  color: active ? THEME.primary : THEME.textMuted,
                  fontSize: 13,
                  fontWeight: active ? 800 : 500,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  fontFamily: 'inherit',
                }}
              >
                {category.name}
              </button>
            );
          })}
        </div>

        {/* Menu items */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(155px, 1fr))', gap: 12, alignContent: 'start' }}>
          {loading ? (
            <div style={{ gridColumn: '1 / -1' }}>
              <LoadingMessage>{t('Loading menu...')}</LoadingMessage>
            </div>
          ) : (
            <>
              {loadError && (
                <div style={{ gridColumn: '1 / -1', background: THEME.dangerLight, color: THEME.danger, padding: 12, borderRadius: 10, fontSize: 12 }}>
                  {loadError}
                </div>
              )}

              {filteredItems.map((item) => {
                const isBar = item.item_type === 'bar';
                const stock = toNumber(item.stock_quantity);
                const outOfStock = isBar && stock <= 0;
                const imageUrl = getImageUrl(item.image);
                const route = routeOf(item);

                return (
                  <button
                    type="button"
                    key={`${item.item_type}-${item.id}`}
                    disabled={outOfStock || submitting}
                    onClick={() => addItem(item)}
                    style={{
                      textAlign: 'left',
                      background: outOfStock ? THEME.bgRow : '#fff',
                      borderRadius: 14,
                      padding: 12,
                      cursor: outOfStock || submitting ? 'not-allowed' : 'pointer',
                      opacity: outOfStock ? 0.55 : 1,
                      boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                      border: `1px solid ${THEME.border}`,
                      transition: 'box-shadow 0.15s, transform 0.15s',
                      minWidth: 0,
                      fontFamily: 'inherit',
                    }}
                    onMouseEnter={(event) => {
                      if (!outOfStock && !submitting) {
                        event.currentTarget.style.boxShadow = '0 6px 16px rgba(0,0,0,0.10)';
                        event.currentTarget.style.transform = 'translateY(-1px)';
                      }
                    }}
                    onMouseLeave={(event) => {
                      event.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.05)';
                      event.currentTarget.style.transform = 'none';
                    }}
                  >
                    <div style={{ width: '100%', height: 110, borderRadius: 10, overflow: 'hidden', background: THEME.bgApp, marginBottom: 10 }}>
                      {imageUrl ? (
                        <img
                          src={imageUrl}
                          alt={item.name}
                          loading="lazy"
                          onError={(event) => { event.currentTarget.style.display = 'none'; }}
                          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        />
                      ) : (
                        <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: THEME.textLight, fontSize: 12 }}>
                          {t('No Image')}
                        </div>
                      )}
                    </div>

                    <div style={{ fontSize: 14, fontWeight: 800, color: THEME.textMain, marginBottom: 3, overflowWrap: 'anywhere' }}>
                      {item.name}
                    </div>

                    <div style={{ fontSize: 11, color: THEME.textMuted, marginBottom: 9 }}>
                      {isBar ? `Bar product${item.base_unit ? ` · ${item.base_unit}` : ''}` : item.category_name || ''}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 16, fontWeight: 800, color: THEME.primary }}>{formatMoney(item.price)}</span>
                      {/* Where this item is prepared */}
                      <RouteBadge route={route} label={route === 'other' ? t('Menu') : undefined} />
                    </div>

                    {isBar && (
                      <div style={{ fontSize: 11, color: outOfStock ? THEME.danger : THEME.textMuted, marginTop: 7, fontWeight: 700 }}>
                        {outOfStock ? t('Out of stock') : `${t('Available')}: ${stock} ${item.base_unit || t('units')}`}
                      </div>
                    )}

                    {(item.modifiers || []).length > 0 && (
                      <div style={{ fontSize: 10, color: THEME.textMuted, marginTop: 5 }}>
                        + {item.modifiers.length} {t('modifier(s)')}
                      </div>
                    )}
                  </button>
                );
              })}

              {filteredItems.length === 0 && (
                <div style={{ gridColumn: '1 / -1', textAlign: 'center', color: THEME.textMuted, padding: '45px 0', fontSize: 14 }}>
                  {t('No items found')}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* RIGHT: CART */}
      <div style={{ width: 370, minWidth: 300, maxWidth: '42%', background: '#fff', borderLeft: `1px solid ${THEME.border}`, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Cart heading */}
        <div style={{ padding: '15px 18px', borderBottom: `1px solid ${THEME.border}`, flexShrink: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div style={{ fontWeight: 800, fontSize: 16, color: THEME.textMain }}>
              {existingOrder ? `${t('Adding to')} ${existingOrder.order_number}` : t('New Order')}
            </div>
            <span style={{ background: THEME.primaryLight, color: THEME.primary, border: `1px solid ${THEME.primaryBdr}`, borderRadius: 20, padding: '3px 10px', fontSize: 11, fontWeight: 800 }}>
              {totalCartQuantity} {t('items')}
            </span>
          </div>

          {existingOrder && (
            <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 5 }}>
              {t('Existing')}: {formatMoney(existingOrder.total_amount)} · {t('New')}: {formatMoney(subtotal)}
            </div>
          )}
          {loadingOrder && (
            <div style={{ fontSize: 11, color: THEME.textMuted, marginTop: 5 }}>{t('Checking existing order...')}</div>
          )}
        </div>

        {/* Cart contents */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '12px 14px' }}>
          {/* Existing order items */}
          {existingItems.length > 0 && (
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: THEME.textMuted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 }}>
                {t('Already Ordered')}
              </div>

              {existingItems.map((item) => {
                const voided = isVoided(item);
                const isBarItem =
                  item.item_type === 'bar' ||
                  item.item_type === 'bar_product' ||
                  (item.bar_product_id != null && item.bar_product_id !== '');
                const route = isBarItem ? 'bar' : item.routes_to === 'both' ? 'both' : item.routes_to === 'kitchen' ? 'kitchen' : 'other';

                return (
                  <div
                    key={item.id}
                    style={{
                      marginBottom: 8,
                      background: voided ? THEME.dangerLight : THEME.bgRow,
                      borderRadius: 10,
                      padding: '9px 10px',
                      opacity: voided ? 0.75 : 1,
                      border: `1px solid ${voided ? THEME.dangerBdr : THEME.border}`,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 13, fontWeight: 700, color: THEME.textMain, overflowWrap: 'anywhere', textDecoration: voided ? 'line-through' : 'none' }}>
                            {item.item_name || item.name || t('Order item')}
                          </span>
                          {route !== 'other' && <RouteBadge route={route} />}
                        </div>

                        {voided && (
                          <div style={{ fontSize: 10, color: THEME.danger, fontWeight: 800, marginTop: 3, textTransform: 'uppercase' }}>
                            {t('Voided')} — {item.void_reason || t('Item removed')}
                          </div>
                        )}
                        {item.modifier_summary && (
                          <div style={{ fontSize: 11, color: THEME.textMuted, marginTop: 3 }}>{item.modifier_summary}</div>
                        )}
                        {item.notes && (
                          <div style={{ fontSize: 10, color: THEME.textMuted, fontStyle: 'italic', marginTop: 2 }}>{item.notes}</div>
                        )}
                      </div>

                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <div style={{ fontSize: 11, color: THEME.textMuted }}>{item.qty}×</div>
                        <div style={{ fontSize: 12, fontWeight: 700, color: voided ? THEME.danger : THEME.textMuted }}>
                          {formatMoney(item.line_total)}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              <div style={{ borderTop: `1px dashed ${THEME.border}`, margin: '13px 0 9px' }} />
              <div style={{ fontSize: 11, fontWeight: 800, color: THEME.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                {t('New Items')}
              </div>
            </div>
          )}

          {cart.length === 0 && (
            <div style={{ textAlign: 'center', color: THEME.textMuted, padding: existingItems.length > 0 ? '18px 0' : '45px 10px', fontSize: 13 }}>
              {existingItems.length > 0 ? t('Tap items to add more.') : t('No items added yet. Tap a menu item to add.')}
            </div>
          )}

          {/* New cart items, grouped by where they will be prepared */}
          {cartGroups.map((group) => {
            const meta = ROUTE_META[group.route];
            return (
              <div key={group.route} style={{ marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <span style={{ width: 4, height: 13, background: group.route === 'bar' ? THEME.slate : THEME.primary, borderRadius: 2 }} />
                  <span style={{ fontSize: 11.5, fontWeight: 800, color: meta.color, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    {group.route === 'other' ? t('Other items') : `→ ${t(meta.label)}`}
                  </span>
                  <span style={{ fontSize: 11, color: THEME.textMuted, fontWeight: 600 }}>({qtyOf(group.items)})</span>
                  <div style={{ flex: 1, height: 1, background: THEME.border }} />
                </div>

                {group.items.map((item) => {
                  const unitPrice = getItemPrice(item);
                  const lineTotal = toNumber(item.qty) * unitPrice;

                  return (
                    <div
                      key={item.cartId}
                      style={{
                        marginBottom: 9,
                        background: '#fff',
                        borderRadius: 12,
                        padding: '10px 11px',
                        border: `1px solid ${THEME.border}`,
                        borderLeft: `4px solid ${group.route === 'bar' ? THEME.slateBdr : THEME.primaryBdr}`,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 800, color: THEME.textMain, overflowWrap: 'anywhere' }}>{item.name}</div>
                          {item.modifier_summary && (
                            <div style={{ fontSize: 11, color: THEME.textMuted, marginTop: 3 }}>{item.modifier_summary}</div>
                          )}
                          {item.notes && (
                            <div style={{ fontSize: 11, color: THEME.textMuted, fontStyle: 'italic', marginTop: 2 }}>“{item.notes}”</div>
                          )}
                          <div style={{ fontSize: 11, color: THEME.textMuted, marginTop: 4 }}>
                            {formatMoney(unitPrice)} {t('each')}
                          </div>
                        </div>

                        <button
                          type="button"
                          aria-label={`${t('Remove')} ${item.name}`}
                          onClick={() => removeItem(item.cartId)}
                          style={{ background: 'none', border: 'none', color: THEME.danger, cursor: 'pointer', fontSize: 19, padding: 3, flexShrink: 0, display: 'flex' }}
                        >
                          <MdDelete />
                        </button>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 9, gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <button
                            type="button"
                            aria-label={t('Decrease quantity')}
                            onClick={() => updateQty(item.cartId, -1)}
                            style={{ width: 32, height: 32, borderRadius: '50%', border: `1px solid ${THEME.border}`, background: '#fff', color: THEME.textMain, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          >
                            <MdRemove size={16} />
                          </button>
                          <span style={{ fontWeight: 800, minWidth: 20, textAlign: 'center', fontSize: 14 }}>{item.qty}</span>
                          <button
                            type="button"
                            aria-label={t('Increase quantity')}
                            onClick={() => updateQty(item.cartId, 1)}
                            style={{ width: 32, height: 32, borderRadius: '50%', border: `1px solid ${THEME.border}`, background: '#fff', color: THEME.textMain, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          >
                            <MdAdd size={16} />
                          </button>
                        </div>
                        <span style={{ fontWeight: 800, color: THEME.textMain, fontSize: 14 }}>{formatMoney(lineTotal)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Totals and send */}
        <div style={{ padding: '14px 17px 16px', borderTop: `1px solid ${THEME.border}`, flexShrink: 0, background: '#fff' }}>
          {existingOrder && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, gap: 8 }}>
                <span style={{ fontSize: 12, color: THEME.textMuted }}>{t('Existing total')}</span>
                <span style={{ fontSize: 12, color: THEME.textMuted }}>{formatMoney(existingOrder.total_amount)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 7, gap: 8 }}>
                <span style={{ fontSize: 12, color: THEME.textMuted }}>{t('New items')}</span>
                <span style={{ fontSize: 12, fontWeight: 700, color: THEME.primary }}>{formatMoney(subtotal)}</span>
              </div>
            </>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 13, paddingTop: existingOrder ? 9 : 0, borderTop: existingOrder ? `1px solid ${THEME.border}` : 'none' }}>
            <span style={{ fontSize: 15, fontWeight: 800, color: THEME.textMain }}>{existingOrder ? t('New Total') : t('Total')}</span>
            <span style={{ fontSize: 19, fontWeight: 900, color: THEME.textMain, fontVariantNumeric: 'tabular-nums' }}>
              {formatMoney(existingOrder ? toNumber(existingOrder.total_amount) + subtotal : subtotal)}
            </span>
          </div>

          {/* Main send button: says exactly where the items go */}
          <button
            type="button"
            onClick={() => submitOrder('all')}
            disabled={sendDisabled}
            style={bigBtn(sendDisabled)}
            onMouseEnter={(e) => { if (!sendDisabled) e.currentTarget.style.background = THEME.primaryDk; }}
            onMouseLeave={(e) => { if (!sendDisabled) e.currentTarget.style.background = THEME.primary; }}
          >
            <MdSend size={18} />
            {submitting ? t('Sending...') : mainSendLabel}
          </button>

          {/* Optional: send just one department's items now, keep the rest in the cart */}
          {canSplit && (
            <div style={{ marginTop: 8 }}>
              <div style={{ fontSize: 11, color: THEME.textMuted, fontWeight: 600, margin: '2px 0 6px', textAlign: 'center' }}>
                {t('or send one department now')}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => submitOrder('kitchen')}
                  disabled={sendDisabled}
                  style={{ flex: 1, padding: '11px 8px', background: THEME.primaryLight, color: THEME.primary, border: `1.5px solid ${THEME.primaryBdr}`, borderRadius: 10, fontSize: 13, fontWeight: 800, cursor: sendDisabled ? 'not-allowed' : 'pointer', opacity: sendDisabled ? 0.5 : 1, fontFamily: 'inherit' }}
                >
                  {t('Kitchen only')} · {qtyOf(kitchenOnlyItems)}
                </button>
                <button
                  type="button"
                  onClick={() => submitOrder('bar')}
                  disabled={sendDisabled}
                  style={{ flex: 1, padding: '11px 8px', background: THEME.bgApp, color: THEME.slate, border: `1.5px solid ${THEME.slateBdr}`, borderRadius: 10, fontSize: 13, fontWeight: 800, cursor: sendDisabled ? 'not-allowed' : 'pointer', opacity: sendDisabled ? 0.5 : 1, fontFamily: 'inherit' }}
                >
                  {t('Bar only')} · {qtyOf(barOnlyItems)}
                </button>
              </div>
            </div>
          )}

          {isRoom && !bookingId && cart.length > 0 && (
            <div style={{ marginTop: 8, fontSize: 12, color: THEME.warning, textAlign: 'center', fontWeight: 600 }}>
              {t('Select a room booking to send this order')}
            </div>
          )}
        </div>
      </div>

      {/* Modifier modal */}
      {modalItem && (
        <ModifierModal
          item={modalItem}
          onConfirm={(options) => {
            addToCart(modalItem, options);
            setModalItem(null);
          }}
          onCancel={() => setModalItem(null)}
        />
      )}

      {/* Order confirmation */}
      {confirmation && (
        <div
          onClick={() => setConfirmation(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.65)', backdropFilter: 'blur(2px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: 16 }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-confirmation-title"
            onClick={(event) => event.stopPropagation()}
            style={{ background: '#fff', borderRadius: 16, width: '100%', maxWidth: 460, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 24px 80px rgba(0,0,0,0.3)' }}
          >
            <div style={{ background: THEME.primary, padding: '24px 25px', textAlign: 'center' }}>
              <div style={{ width: 55, height: 55, borderRadius: '50%', background: 'rgba(255,255,255,0.2)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 32, fontWeight: 900, margin: '0 auto 9px' }}>
                ✓
              </div>
              <div id="order-confirmation-title" style={{ fontSize: 20, fontWeight: 900, color: '#fff' }}>
                {confirmation.kitchenItems.length > 0 && confirmation.barItems.length > 0
                  ? t('Sent to Kitchen & Bar')
                  : confirmation.kitchenItems.length > 0
                    ? t('Sent to Kitchen')
                    : confirmation.barItems.length > 0
                      ? t('Sent to Bar')
                      : t('Order Sent!')}
              </div>
              <div style={{ fontSize: 14, color: '#CCFBF1', marginTop: 5, fontWeight: 700 }}>{confirmation.orderNumber}</div>
            </div>

            <div style={{ padding: '19px 22px' }}>
              {confirmation.kitchenItems.length > 0 && (
                <div style={{ background: THEME.primaryLight, border: `1px solid ${THEME.primaryBdr}`, borderRadius: 12, padding: '12px 14px', marginBottom: 12 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: THEME.primary, textTransform: 'uppercase', marginBottom: 7 }}>
                    {t('Kitchen — collect when ready')}
                  </div>
                  {confirmation.kitchenItems.map((item, index) => (
                    <div key={`${getItemKey(item)}-k-${index}`} style={{ fontSize: 13, color: THEME.textMain, fontWeight: 600, marginBottom: 3 }}>
                      {item.qty}× {item.name}
                      {item.modifier_summary ? ` (${item.modifier_summary})` : ''}
                    </div>
                  ))}
                </div>
              )}

              {confirmation.barItems.length > 0 && (
                <div style={{ background: THEME.bgApp, border: `1px solid ${THEME.slateBdr}`, borderRadius: 12, padding: '12px 14px', marginBottom: 12 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: THEME.slate, textTransform: 'uppercase', marginBottom: 7 }}>
                    {t('Bar — collect when ready')}
                  </div>
                  {confirmation.barItems.map((item, index) => (
                    <div key={`${getItemKey(item)}-b-${index}`} style={{ fontSize: 13, color: THEME.textMain, fontWeight: 600, marginBottom: 3 }}>
                      {item.qty}× {item.name}
                      {item.modifier_summary ? ` (${item.modifier_summary})` : ''}
                    </div>
                  ))}
                </div>
              )}

              {confirmation.otherItems.length > 0 && (
                <div style={{ background: THEME.bgRow, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: '12px 14px', marginBottom: 12 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: THEME.textMuted, textTransform: 'uppercase', marginBottom: 7 }}>
                    {t('Order sent')}
                  </div>
                  {confirmation.otherItems.map((item, index) => (
                    <div key={`${getItemKey(item)}-o-${index}`} style={{ fontSize: 13, color: THEME.textMain, fontWeight: 600, marginBottom: 3 }}>
                      {item.qty}× {item.name}
                      {item.modifier_summary ? ` (${item.modifier_summary})` : ''}
                    </div>
                  ))}
                </div>
              )}

              {confirmation.remaining > 0 && (
                <div style={{ background: THEME.warningLight, border: `1px solid ${THEME.warningBdr}`, color: '#92400E', borderRadius: 10, padding: '10px 12px', fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
                  {confirmation.remaining} {t('item(s) are still in the cart and have not been sent.')}
                </div>
              )}
            </div>

            <div style={{ padding: '0 22px 22px', display: 'flex', flexDirection: 'column', gap: 9 }}>
              <button
                type="button"
                onClick={() => navigate(`/pos/billing/${confirmation.orderId}`)}
                style={{ width: '100%', padding: 13, background: THEME.primary, color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' }}
              >
                {t('Pay Now')}
              </button>

              <div style={{ display: 'flex', gap: 9 }}>
                <button
                  type="button"
                  onClick={() => setConfirmation(null)}
                  style={{ flex: 1, padding: 12, background: THEME.bgApp, color: THEME.textMain, border: 'none', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  {confirmation.remaining > 0 ? t('Back to cart') : t('+ Add Items')}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/pos')}
                  style={{ flex: 1, padding: 12, background: THEME.bgApp, color: THEME.textMain, border: 'none', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  {t('Done')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}