import React, { useEffect, useMemo, useState } from 'react';
import { X, Wallet } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { api } from '../services/api';
import { EXPENSE_CATEGORIES } from '../utils/constants';
import { formatCurrency, generateRequestId, round2, todayISO } from '../utils/formatters';

export function QuickExpenseModal() {
  const {
    quickExpenseOpen,
    setQuickExpenseOpen,
    quickExpenseDefaultSource,
    sources,
    settings,
    lastCategory,
    setLastCategory,
    runMutation,
    mutating,
    connected,
  } = useFinance();

  const availableSources = useMemo(
    () => sources.filter((s) => !s.archived),
    [sources]
  );

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [sourceId, setSourceId] = useState('');
  const [category, setCategory] = useState(lastCategory || settings.default_category || 'Food');
  const [expenseDate, setExpenseDate] = useState(todayISO());
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (quickExpenseOpen) {
      setTitle('');
      setAmount('');
      setExpenseDate(todayISO());
      setDescription('');
      setFormError('');
      setCategory(lastCategory || settings.default_category || 'Food');
      if (quickExpenseDefaultSource) {
        setSourceId(quickExpenseDefaultSource);
      } else if (availableSources.length > 0) {
        const firstPositive = availableSources.find((s) => s.remaining_balance > 0);
        setSourceId((firstPositive || availableSources[0]).source_id);
      } else {
        setSourceId('');
      }
    }
  }, [quickExpenseOpen, quickExpenseDefaultSource, availableSources, lastCategory, settings.default_category]);

  if (!quickExpenseOpen) return null;

  const selectedSource = availableSources.find((s) => s.source_id === sourceId);
  const allowOverdraft = settings.allow_overdraft === 'true';
  const currency = settings.currency || 'INR';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!connected) {
      setFormError('Connect Google Sheets in Settings first.');
      return;
    }
    if (!title.trim()) {
      setFormError('Expense title is required.');
      return;
    }
    const parsedAmount = round2(Number(amount));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Enter a valid amount greater than 0.');
      return;
    }
    if (!sourceId || !selectedSource) {
      setFormError('Please select an income source.');
      return;
    }
    if (!allowOverdraft && parsedAmount > selectedSource.remaining_balance) {
      setFormError(
        `Insufficient balance in "${selectedSource.source_name}". Available: ${formatCurrency(
          selectedSource.remaining_balance,
          currency
        )}`
      );
      return;
    }

    try {
      await runMutation(
        () =>
          api.addExpense({
            expense_title: title.trim(),
            amount: parsedAmount,
            expense_date: expenseDate,
            source_id: sourceId,
            category,
            description: description.trim(),
            request_id: generateRequestId(),
          }),
        'Expense added successfully'
      );
      setLastCategory(category);
      setQuickExpenseOpen(false);
    } catch (err) {
      setFormError(err.message);
    }
  };

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div className="modal-header">
          <h3 className="modal-title">Quick Add Expense</h3>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setQuickExpenseOpen(false)}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="stack-md">
          <div className="form-grid">
            <div className="form-group full">
              <label className="form-label">Expense Name *</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g., Food, Petrol, Electricity Bill"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                autoFocus
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Amount ({currency}) *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                className="form-control"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Date *</label>
              <input
                type="date"
                className="form-control"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                required
              />
            </div>

            <div className="form-group full">
              <label className="form-label">Deduct From Income Source *</label>
              <select
                className="form-control"
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value)}
                required
              >
                {availableSources.length === 0 && (
                  <option value="">No active income sources available</option>
                )}
                {availableSources.map((src) => (
                  <option key={src.source_id} value={src.source_id}>
                    {src.source_name} ({formatCurrency(src.remaining_balance, currency)} left)
                  </option>
                ))}
              </select>
              {selectedSource && (
                <div
                  className="row-gap"
                  style={{
                    marginTop: 4,
                    fontSize: '0.82rem',
                    color:
                      selectedSource.remaining_balance > 0 ? 'var(--income)' : 'var(--expense)',
                    fontWeight: 600,
                  }}
                >
                  <Wallet size={14} />
                  <span>
                    Available balance: {formatCurrency(selectedSource.remaining_balance, currency)}
                  </span>
                </div>
              )}
            </div>

            <div className="form-group">
              <label className="form-label">Category</label>
              <select
                className="form-control"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Notes (optional)</label>
              <input
                type="text"
                className="form-control"
                placeholder="Short note"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>

          {formError && <div className="form-error">{formError}</div>}

          <div className="modal-footer" style={{ marginTop: 6 }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setQuickExpenseOpen(false)}
              disabled={mutating}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={mutating || availableSources.length === 0}
            >
              {mutating ? 'Saving...' : 'Save Expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
