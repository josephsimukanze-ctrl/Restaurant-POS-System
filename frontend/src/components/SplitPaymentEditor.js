
import React, { useEffect, useMemo, useState } from 'react';
import { MdAdd, MdClose } from 'react-icons/md';

const METHODS = ['Cash', 'Card', 'Mobile Money', 'Bank Transfer'];
const CURRENCY = 'K';

const num = (value) => {
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const money = (value) => `${CURRENCY}${num(value).toFixed(2)}`;

const inputStyle = {
  padding: '9px 12px',
  border: '1.5px solid #e2e8f0',
  borderRadius: 8,
  fontSize: 13,
  outline: 'none',
  boxSizing: 'border-box',
  width: '100%',
  minWidth: 0,
  fontFamily: 'inherit',
};

export default function SplitPaymentEditor({
  total = 0,
  initial,
  onChange,
  compact = false,
}) {
  const target = Math.max(0, num(total));

  const [lines, setLines] = useState(() =>
    initial?.length
      ? initial.map((line) => ({
          method: line.method || 'Cash',
          amount: line.amount ?? '',
        }))
      : [{ method: 'Cash', amount: '' }]
  );

  const [userTouched, setUserTouched] = useState(false);

  // Automatically update the first payment amount while the user
  // has not manually edited the payment lines.
  useEffect(() => {
    if (userTouched) return;

    setLines((previous) => {
      if (previous.length !== 1) return previous;

      const amount = target > 0 ? target.toFixed(2) : '';

      if (previous[0].amount === amount) return previous;

      return [{ ...previous[0], amount }];
    });
  }, [target, userTouched]);

  const validPayments = useMemo(
    () =>
      lines
        .map((line) => ({
          method: line.method,
          amount: num(line.amount),
        }))
        .filter((line) => line.amount > 0),
    [lines]
  );

  const tendered = validPayments.reduce(
    (sum, payment) => sum + payment.amount,
    0
  );

  const balance = Math.max(0, target - tendered);
  const change = Math.max(0, tendered - target);
  const isEnough = target === 0 || tendered >= target;

  useEffect(() => {
    onChange?.({
      payments: validPayments,
      totalTendered: tendered,
      change,
      balance,
      isEnough,
    });
  }, [validPayments, tendered, change, balance, isEnough, onChange]);

  const addLine = () => {
    setUserTouched(true);
    setLines((previous) => [
      ...previous,
      { method: 'Cash', amount: '' },
    ]);
  };

  const removeLine = (index) => {
    setUserTouched(true);
    setLines((previous) =>
      previous.filter((_, i) => i !== index)
    );
  };

  const updateLine = (index, key, value) => {
    setUserTouched(true);
    setLines((previous) =>
      previous.map((line, i) =>
        i === index ? { ...line, [key]: value } : line
      )
    );
  };

  const fillRemaining = () => {
    if (balance <= 0) return;

    setUserTouched(true);

    setLines((previous) => {
      const emptyIndex = previous.findIndex(
        (line) => num(line.amount) <= 0
      );

      if (emptyIndex >= 0) {
        return previous.map((line, i) =>
          i === emptyIndex
            ? { ...line, amount: balance.toFixed(2) }
            : line
        );
      }

      return [
        ...previous,
        { method: 'Cash', amount: balance.toFixed(2) },
      ];
    });
  };

  const pad = compact ? '7px 9px' : '9px 12px';

  return (
    <div style={{ width: '100%' }}>
      {/* Payment lines */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        {lines.map((line, index) => (
          <div
            key={index}
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.2fr) 32px',
              gap: 8,
              alignItems: 'center',
            }}
          >
            <select
              value={line.method}
              onChange={(e) =>
                updateLine(index, 'method', e.target.value)
              }
              aria-label={`Payment method ${index + 1}`}
              style={{ ...inputStyle, padding: pad }}
            >
              {METHODS.map((method) => (
                <option key={method} value={method}>
                  {method}
                </option>
              ))}
            </select>

            <input
              type="number"
              min="0"
              step="0.01"
              value={line.amount}
              onChange={(e) =>
                updateLine(index, 'amount', e.target.value)
              }
              placeholder="0.00"
              aria-label={`Payment amount ${index + 1} in ${CURRENCY}`}
              style={{ ...inputStyle, padding: pad }}
            />

            <button
              type="button"
              onClick={() => removeLine(index)}
              disabled={lines.length === 1}
              title="Remove payment"
              aria-label={`Remove payment ${index + 1}`}
              style={{
                width: 32,
                height: 34,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'transparent',
                border: 'none',
                borderRadius: 7,
                color: lines.length === 1 ? '#cbd5e1' : '#dc2626',
                cursor: lines.length === 1 ? 'not-allowed' : 'pointer',
              }}
            >
              <MdClose size={19} />
            </button>
          </div>
        ))}
      </div>

      {/* Actions */}
      <div
        style={{
          display: 'flex',
          gap: 8,
          flexWrap: 'wrap',
          marginTop: 12,
        }}
      >
        <button
          type="button"
          onClick={addLine}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            background: '#f1f5f9',
            border: '1px solid #e2e8f0',
            borderRadius: 8,
            padding: '8px 12px',
            fontSize: 12,
            fontWeight: 700,
            color: '#334155',
            cursor: 'pointer',
          }}
        >
          <MdAdd size={17} />
          Add Payment
        </button>

        {balance > 0 && (
          <button
            type="button"
            onClick={fillRemaining}
            style={{
              background: '#ecfeff',
              border: '1px solid #a5f3fc',
              borderRadius: 8,
              padding: '8px 12px',
              fontSize: 12,
              fontWeight: 700,
              color: '#0e7490',
              cursor: 'pointer',
            }}
          >
            Fill {money(balance)}
          </button>
        )}
      </div>

      {/* Payment summary */}
      <div
        style={{
          marginTop: 14,
          padding: compact ? '12px' : '15px',
          background: '#f8fafc',
          borderRadius: 10,
          border: '1px solid #e2e8f0',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 8,
          }}
        >
          <span style={{ fontSize: 12, color: '#64748b' }}>
            Total Due
          </span>
          <strong style={{ fontSize: 13, color: '#0f172a' }}>
            {money(target)}
          </strong>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 8,
          }}
        >
          <span style={{ fontSize: 12, color: '#64748b' }}>
            Total Tendered
          </span>
          <strong
            style={{
              fontSize: 13,
              color: tendered > 0 ? '#15803d' : '#64748b',
            }}
          >
            {money(tendered)}
          </strong>
        </div>

        <div
          style={{
            height: 1,
            background: '#e2e8f0',
            margin: '9px 0',
          }}
        />

        {balance > 0 ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <strong style={{ fontSize: 13, color: '#dc2626' }}>
              Balance Due
            </strong>
            <strong style={{ fontSize: 15, color: '#dc2626' }}>
              {money(balance)}
            </strong>
          </div>
        ) : change > 0 ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <strong style={{ fontSize: 13, color: '#b45309' }}>
              Change Due
            </strong>
            <strong style={{ fontSize: 15, color: '#b45309' }}>
              {money(change)}
            </strong>
          </div>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <strong style={{ fontSize: 13, color: '#15803d' }}>
              Settled
            </strong>
            <strong style={{ fontSize: 15, color: '#15803d' }}>
              {money(tendered)}
            </strong>
          </div>
        )}
      </div>
    </div>
  );
}
