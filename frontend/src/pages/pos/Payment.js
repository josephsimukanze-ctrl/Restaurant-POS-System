
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  MdArrowBack,
  MdCheck,
  MdErrorOutline,
  MdRefresh,
  MdReceiptLong,
  MdPayments,
} from 'react-icons/md';

import toast from '../../utils/toast';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { isStrictLogoutEnabled } from '../../utils/strictLogout';
import SplitPaymentEditor from '../../components/SplitPaymentEditor';

const API = process.env.REACT_APP_API_URL || '/api';

const THEME = {
  primary: '#0F766E',
  primaryDark: '#115E59',
  primaryLight: '#F0FDFA',
  textMain: '#0F172A',
  textMuted: '#64748B',
  bgApp: '#F1F5F9',
  border: '#E2E8F0',
  success: '#059669',
  danger: '#DC2626',
  white: '#FFFFFF',
};

const formatAmount = (amount) => {
  const value = Number(amount);

  return Number.isFinite(value)
    ? `K${value.toFixed(2)}`
    : 'K0.00';
};

const initialSplitState = {
  payments: [],
  totalTendered: 0,
  change: 0,
  balance: 0,
  isEnough: false,
};

const isSettingEnabled = (value) => {
  return ['true', '1', 'yes', 'on'].includes(
    String(value ?? '').trim().toLowerCase()
  );
};

export default function Payment() {
  const { t } = useLanguage();
  const { orderId } = useParams();
  const navigate = useNavigate();
  const { logout } = useAuth();

  const [order, setOrder] = useState(null);
  const [notes, setNotes] = useState('');
  const [splitState, setSplitState] = useState(initialSplitState);

  const [vatEnabled, setVatEnabled] = useState(false);
  const [vatRate, setVatRate] = useState(0);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Actual amount payable. VAT must never be added here.
  const total = useMemo(() => {
    const amount = Number(order?.total_amount);
    return Number.isFinite(amount) ? Math.max(0, amount) : 0;
  }, [order?.total_amount]);

  // Subtotal is displayed separately from the payable total.
  const subtotal = useMemo(() => {
    const amount = Number(order?.subtotal ?? total);
    return Number.isFinite(amount) ? Math.max(0, amount) : 0;
  }, [order?.subtotal, total]);

  // VAT is informational only.
  const vatAmount = useMemo(() => {
    if (!vatEnabled || vatRate <= 0) return 0;

    return Math.round((subtotal * vatRate / 100) * 100) / 100;
  }, [vatEnabled, vatRate, subtotal]);

  const validOrderId = useMemo(() => {
    const id = Number(orderId);
    return Number.isSafeInteger(id) && id > 0;
  }, [orderId]);

  // Load VAT settings.
  useEffect(() => {
    let cancelled = false;

    const loadVatSettings = async () => {
      try {
        const response = await axios.get(`${API}/settings`);
        const settings = response.data || {};

        const enabled = isSettingEnabled(settings.vat_enabled);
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

  const fetchOrder = useCallback(async (signal) => {
    if (!validOrderId) {
      setLoadError(t('Invalid order reference'));
      setOrder(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError('');

    try {
      const response = await axios.get(
        `${API}/orders/${orderId}`,
        { signal }
      );

      if (!response.data) {
        throw new Error('Order not found');
      }

      setOrder(response.data);
    } catch (error) {
      if (error.code === 'ERR_CANCELED') return;

      setOrder(null);
      setLoadError(
        error.response?.data?.error ||
        error.message ||
        t('Unable to load order')
      );
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, [orderId, validOrderId, t]);

  useEffect(() => {
    const controller = new AbortController();

    fetchOrder(controller.signal);

    return () => controller.abort();
  }, [fetchOrder]);

  const handleSplitChange = useCallback((nextState) => {
    setSplitState({
      ...initialSplitState,
      ...nextState,
    });
  }, []);

  const handleBack = useCallback(() => {
    navigate(`/pos/billing/${orderId}`);
  }, [navigate, orderId]);

  const confirm = useCallback(async () => {
    if (submitting) return;

    if (!order || !validOrderId) {
      toast.error(t('Invalid order'));
      return;
    }

    if (total <= 0) {
      toast.error(t('Invalid payment amount'));
      return;
    }

    if (!splitState.isEnough) {
      toast.warning(t('Total tendered is less than the bill'));
      return;
    }

    const payments = Array.isArray(splitState.payments)
      ? splitState.payments
      : [];

    if (!payments.length) {
      toast.warning(t('Please select a payment method'));
      return;
    }

    const totalTendered = Number(splitState.totalTendered);

    if (!Number.isFinite(totalTendered) || totalTendered < total) {
      toast.warning(t('Invalid tendered amount'));
      return;
    }

    const invalidPayment = payments.some((payment) => {
      const amount = Number(payment.amount);

      return (
        !payment.method ||
        !Number.isFinite(amount) ||
        amount <= 0
      );
    });

    if (invalidPayment) {
      toast.warning(t('Please check your payment methods and amounts'));
      return;
    }

    setSubmitting(true);

    try {
      await axios.post(`${API}/payments`, {
        order_id: Number(orderId),
        amount: total,
        tendered: totalTendered,
        payments,
        notes: notes.trim(),
      });

      toast.success(t('Payment completed successfully'));

      if (isStrictLogoutEnabled()) {
        await logout();
        navigate('/login', { replace: true });
      } else {
        navigate('/pos', { replace: true });
      }
    } catch (error) {
      toast.error(
        error.response?.data?.error ||
        error.response?.data?.message ||
        t('Payment failed. Please try again.')
      );
    } finally {
      setSubmitting(false);
    }
  }, [
    submitting,
    order,
    validOrderId,
    total,
    splitState,
    orderId,
    notes,
    logout,
    navigate,
    t,
  ]);

  const inputStyle = {
    width: '100%',
    padding: '13px 14px',
    border: `1px solid ${THEME.border}`,
    borderRadius: 10,
    fontSize: 14,
    color: THEME.textMain,
    outline: 'none',
    boxSizing: 'border-box',
    background: THEME.white,
    fontFamily: 'inherit',
  };

  const cardStyle = {
    background: THEME.white,
    borderRadius: 16,
    border: `1px solid ${THEME.border}`,
    padding: 20,
    marginBottom: 16,
    boxShadow: '0 2px 6px rgba(15,23,42,0.03)',
  };

  const sectionTitleStyle = {
    fontSize: 14,
    fontWeight: 750,
    color: THEME.textMain,
    marginBottom: 14,
    display: 'flex',
    alignItems: 'center',
    gap: 9,
  };

  const sectionIndicator = {
    width: 4,
    height: 16,
    background: THEME.primary,
    borderRadius: 4,
  };

  // Loading
  if (loading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: THEME.bgApp,
          color: THEME.textMuted,
          gap: 14,
          fontFamily: 'Inter, system-ui, sans-serif',
        }}
      >
        <div
          style={{
            width: 36,
            height: 36,
            border: `3px solid ${THEME.border}`,
            borderTopColor: THEME.primary,
            borderRadius: '50%',
            animation: 'paymentSpin 0.8s linear infinite',
          }}
        />

        <span style={{ fontSize: 14, fontWeight: 600 }}>
          {t('Loading payment details...')}
        </span>

        <style>
          {`
            @keyframes paymentSpin {
              to { transform: rotate(360deg); }
            }
          `}
        </style>
      </div>
    );
  }

  // Error / order not found
  if (!order) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: THEME.bgApp,
          padding: 20,
          fontFamily: 'Inter, system-ui, sans-serif',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: 420,
            padding: 30,
            background: THEME.white,
            border: `1px solid ${THEME.border}`,
            borderRadius: 18,
            textAlign: 'center',
          }}
        >
          <MdErrorOutline size={44} color={THEME.danger} />

          <h3 style={{ color: THEME.textMain, marginBottom: 8 }}>
            {t('Unable to load order')}
          </h3>

          <p
            style={{
              color: THEME.textMuted,
              fontSize: 13,
              lineHeight: 1.6,
              marginBottom: 22,
            }}
          >
            {loadError || t('Order not found')}
          </p>

          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              onClick={() => navigate('/pos')}
              style={{
                flex: 1,
                padding: 12,
                borderRadius: 10,
                border: `1px solid ${THEME.border}`,
                background: THEME.white,
                color: THEME.textMain,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {t('Back to POS')}
            </button>

            <button
              type="button"
              onClick={() => {
                const controller = new AbortController();
                fetchOrder(controller.signal);
              }}
              style={{
                flex: 1,
                padding: 12,
                borderRadius: 10,
                border: 'none',
                background: THEME.primary,
                color: THEME.white,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 7,
              }}
            >
              <MdRefresh size={18} />
              {t('Retry')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const orderLocation = order.table_number
    ? `${t('Table')} ${order.table_number}`
    : order.guest_name
      ? `${t('Room')} — ${order.guest_name}`
      : t('Take Away');

  return (
    <div
      style={{
        minHeight: '100vh',
        background: THEME.bgApp,
        fontFamily: 'Inter, system-ui, sans-serif',
        padding: '24px 16px 40px',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ maxWidth: 540, margin: '0 auto' }}>

        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            marginBottom: 24,
          }}
        >
          <button
            type="button"
            onClick={handleBack}
            aria-label={t('Back to billing')}
            style={{
              background: THEME.white,
              border: `1px solid ${THEME.border}`,
              color: THEME.textMain,
              cursor: 'pointer',
              width: 42,
              height: 42,
              flexShrink: 0,
              borderRadius: 11,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MdArrowBack size={21} />
          </button>

          <div style={{ flex: 1, minWidth: 0 }}>
            <h2
              style={{
                margin: 0,
                fontSize: 21,
                fontWeight: 800,
                color: THEME.textMain,
              }}
            >
              {t('Payment')}
            </h2>

            <div
              style={{
                fontSize: 13,
                color: THEME.textMuted,
                marginTop: 3,
              }}
            >
              {t('Order')} #{order.order_number}
            </div>
          </div>

          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              background: THEME.primaryLight,
              color: THEME.primary,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MdReceiptLong size={22} />
          </div>
        </div>

        {/* Total Due */}
        <div
          style={{
            background: 'linear-gradient(135deg, #0F172A, #1E293B)',
            borderRadius: 18,
            padding: '26px 22px',
            marginBottom: 20,
            textAlign: 'center',
            color: THEME.white,
            boxShadow: '0 8px 22px rgba(15,23,42,0.12)',
          }}
        >
          <div
            style={{
              fontSize: 13,
              color: '#CBD5E1',
              marginBottom: 8,
              fontWeight: 600,
            }}
          >
            {t('Total Due')}
          </div>

          {/* Actual payable amount - unchanged */}
          <div
            style={{
              fontSize: 'clamp(32px, 8vw, 42px)',
              fontWeight: 850,
              letterSpacing: '-1.5px',
              lineHeight: 1.2,
              overflowWrap: 'anywhere',
            }}
          >
            {formatAmount(total)}
          </div>

          {/* VAT breakdown - informational only */}
          {vatEnabled && vatRate > 0 && (
            <div
              style={{
                marginTop: 16,
                padding: '12px 14px',
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.12)',
                borderRadius: 10,
                display: 'grid',
                gap: 9,
                textAlign: 'left',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  fontSize: 12,
                  color: '#CBD5E1',
                }}
              >
                <span>{t('Subtotal')}</span>
                <strong style={{ color: THEME.white }}>
                  {formatAmount(subtotal)}
                </strong>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  fontSize: 12,
                  color: '#CBD5E1',
                }}
              >
                <span>{`VAT (${vatRate}%)`}</span>
                <strong style={{ color: THEME.white }}>
                  {formatAmount(vatAmount)}
                </strong>
              </div>

              <div
                style={{
                  fontSize: 10,
                  color: '#94A3B8',
                  textAlign: 'center',
                }}
              >
                VAT displayed separately — not added to the payment total.
              </div>
            </div>
          )}

          <div
            style={{
              fontSize: 13,
              color: '#94A3B8',
              marginTop: 10,
            }}
          >
            {orderLocation}
          </div>
        </div>

        {/* Payment Methods */}
        <div style={cardStyle}>
          <div style={sectionTitleStyle}>
            <span style={sectionIndicator} />
            <MdPayments size={19} color={THEME.primary} />
            {t('Payment Methods')}
          </div>

          <SplitPaymentEditor
            total={total}
            initial={[
              {
                method: 'Cash',
                amount: total.toFixed(2),
              },
            ]}
            onChange={handleSplitChange}
          />

          {/* Payment Summary */}
          <div
            style={{
              marginTop: 18,
              padding: 15,
              background: '#F8FAFC',
              border: `1px solid ${THEME.border}`,
              borderRadius: 12,
              display: 'grid',
              gap: 11,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 12,
                fontSize: 13,
                color: THEME.textMuted,
              }}
            >
              <span>{t('Total Tendered')}</span>
              <strong style={{ color: THEME.textMain }}>
                {formatAmount(splitState.totalTendered)}
              </strong>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 12,
                fontSize: 13,
                color: THEME.textMuted,
              }}
            >
              <span>{t('Balance')}</span>
              <strong
                style={{
                  color: Number(splitState.balance) > 0
                    ? THEME.danger
                    : THEME.success,
                }}
              >
                {formatAmount(splitState.balance)}
              </strong>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 12,
                fontSize: 13,
                color: THEME.textMuted,
              }}
            >
              <span>{t('Change')}</span>
              <strong style={{ color: THEME.success }}>
                {formatAmount(splitState.change)}
              </strong>
            </div>

            <div
              style={{
                borderTop: `1px solid ${THEME.border}`,
                paddingTop: 10,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 700 }}>
                {t('Payment Status')}
              </span>

              <span
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  padding: '6px 10px',
                  borderRadius: 20,
                  background: splitState.isEnough
                    ? '#D1FAE5'
                    : '#FEF2F2',
                  color: splitState.isEnough
                    ? '#047857'
                    : THEME.danger,
                }}
              >
                {splitState.isEnough
                  ? t('FULLY TENDERED')
                  : t('PAYMENT INCOMPLETE')}
              </span>
            </div>
          </div>
        </div>

        {/* Payment Notes */}
        <div style={cardStyle}>
          <div style={sectionTitleStyle}>
            <span style={sectionIndicator} />
            {t('Notes (optional)')}
          </div>

          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('Any payment notes...')}
            rows={3}
            maxLength={500}
            style={{
              ...inputStyle,
              resize: 'vertical',
              minHeight: 85,
              lineHeight: 1.5,
            }}
          />

          <div
            style={{
              textAlign: 'right',
              fontSize: 11,
              color: THEME.textMuted,
              marginTop: 6,
            }}
          >
            {notes.length}/500
          </div>
        </div>

        {/* Confirm Payment */}
        <button
          type="button"
          onClick={confirm}
          disabled={!splitState.isEnough || submitting || total <= 0}
          style={{
            width: '100%',
            minHeight: 54,
            padding: '15px 18px',
            background:
              splitState.isEnough && !submitting
                ? THEME.primary
                : '#CBD5E1',
            color: THEME.white,
            border: 'none',
            borderRadius: 13,
            fontSize: 15,
            fontWeight: 800,
            cursor:
              splitState.isEnough && !submitting
                ? 'pointer'
                : 'not-allowed',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            boxShadow:
              splitState.isEnough && !submitting
                ? '0 5px 15px rgba(15,118,110,0.22)'
                : 'none',
            transition: 'background 0.2s ease, box-shadow 0.2s ease',
          }}
        >
          <MdCheck size={22} />

          {submitting
            ? t('Processing...')
            : t('Confirm Payment')}
        </button>

        <div
          style={{
            textAlign: 'center',
            marginTop: 14,
            color: THEME.textMuted,
            fontSize: 11,
          }}
        >
          {t('Please verify the payment details before confirming.')}
        </div>
      </div>
    </div>
  );
}
