import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Edit2, Trash2, Wallet, X, Receipt } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { api } from '../services/api';
import { EXPENSE_CATEGORIES } from '../utils/constants';
import { formatCurrency, formatDate, generateRequestId, round2, todayISO } from '../utils/formatters';
import { ConfirmDialog } from '../components/ConfirmDialog';

export function ExpensesPage() {
  const {
    sources,
    incomeTransactions,
    expenses,
    settings,
    lastCategory,
    setLastCategory,
    runMutation,
    mutating,
    connected,
  } = useFinance();

  const currency = settings.currency || 'INR';
  const allowOverdraft = settings.allow_overdraft === 'true';

  const availableSources = useMemo(() => sources.filter((s) => !s.archived), [sources]);
  const sourceMap = useMemo(() => {
    const map = {};
    sources.forEach((s) => {
      map[s.source_id] = s;
    });
    return map;
  }, [sources]);

  // Add Expense Form state
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(todayISO());
  const [sourceId, setSourceId] = useState('');
  const [category, setCategory] = useState(lastCategory || settings.default_category || 'Food');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [filterSource, setFilterSource] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterDate, setFilterDate] = useState('');
  const [sortOrder, setSortOrder] = useState('newest');

  // Edit / Delete modals
  const [editingExp, setEditingExp] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    if (!sourceId && availableSources.length > 0) {
      const firstPositive = availableSources.find((s) => s.remaining_balance > 0);
      setSourceId((firstPositive || availableSources[0]).source_id);
    }
  }, [availableSources, sourceId]);

  const selectedSource = availableSources.find((s) => s.source_id === sourceId);

  const monthlyAvailableBalance = useMemo(() => {
    const monthPrefix = (expenseDate || todayISO()).slice(0, 7);
    const monthIncome = incomeTransactions.reduce((sum, t) => {
      if (String(t.transaction_date || '').slice(0, 7) === monthPrefix) {
        return sum + (Number(t.amount) || 0);
      }
      return sum;
    }, 0);
    const monthExpenses = expenses.reduce((sum, e) => {
      if (String(e.expense_date || '').slice(0, 7) === monthPrefix) {
        return sum + (Number(e.amount) || 0);
      }
      return sum;
    }, 0);
    return round2(monthIncome - monthExpenses);
  }, [incomeTransactions, expenses, expenseDate]);

  // Daily, Weekly, Monthly totals
  const totals = useMemo(() => {
    const today = todayISO();
    const monthPrefix = today.slice(0, 7);
    const now = new Date();
    const weekAgo = new Date(now);
    weekAgo.setDate(now.getDate() - 6);
    const weekAgoStr = `${weekAgo.getFullYear()}-${String(weekAgo.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(weekAgo.getDate()).padStart(2, '0')}`;

    let daily = 0;
    let weekly = 0;
    let monthly = 0;

    expenses.forEach((e) => {
      const amt = Number(e.amount) || 0;
      const d = String(e.expense_date || '');
      if (d === today) daily = round2(daily + amt);
      if (d >= weekAgoStr && d <= today) weekly = round2(weekly + amt);
      if (d.slice(0, 7) === monthPrefix) monthly = round2(monthly + amt);
    });

    return { daily, weekly, monthly };
  }, [expenses]);

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses
      .filter((e) => {
        if (q) {
          const matchTitle = String(e.expense_title || '').toLowerCase().includes(q);
          const matchDesc = String(e.description || '').toLowerCase().includes(q);
          if (!matchTitle && !matchDesc) return false;
        }
        if (filterSource !== 'all' && e.source_id !== filterSource) return false;
        if (filterCategory !== 'all' && e.category !== filterCategory) return false;
        if (filterDate && e.expense_date !== filterDate) return false;
        return true;
      })
      .sort((a, b) => {
        const cmp = String(a.expense_date).localeCompare(String(b.expense_date));
        return sortOrder === 'newest' ? -cmp : cmp;
      });
  }, [expenses, search, filterSource, filterCategory, filterDate, sortOrder]);

  const handleAddSubmit = async (e) => {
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
      setFormError('Amount must be greater than 0.');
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
        'Expense recorded'
      );
      setLastCategory(category);
      setTitle('');
      setAmount('');
      setDescription('');
      setExpenseDate(todayISO());
    } catch (err) {
      setFormError(err.message);
    }
  };

  const handleUpdateSubmit = async (e) => {
    e.preventDefault();
    if (!editingExp) return;
    const parsedAmount = round2(Number(editingExp.amount));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return;

    try {
      await runMutation(
        () =>
          api.updateExpense({
            expense_id: editingExp.expense_id,
            expense_title: String(editingExp.expense_title || '').trim(),
            amount: parsedAmount,
            expense_date: editingExp.expense_date,
            source_id: editingExp.source_id,
            category: editingExp.category,
            description: String(editingExp.description || '').trim(),
          }),
        'Expense updated'
      );
      setEditingExp(null);
    } catch {
      // Toast handled by runMutation
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await runMutation(
        () => api.deleteExpense({ expense_id: deleteTarget.expense_id }),
        'Expense deleted and balance restored'
      );
      setDeleteTarget(null);
    } catch {
      // Toast handled by runMutation
    }
  };

  return (
    <div className="stack-lg">
      <div>
        <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Daily Expense Notebook</h2>
        <p className="text-muted" style={{ margin: '2px 0 0', fontSize: '0.88rem' }}>
          Deduct each expense from a specific income source while keeping all other sources
          untouched.
        </p>
      </div>

      {/* Daily / Weekly / Monthly Totals */}
      <div className="grid-3">
        <div className="card stat-card">
          <span className="text-muted" style={{ fontSize: '0.84rem' }}>Today&apos;s Expenses</span>
          <strong className="stat-value text-expense" style={{ fontSize: '1.35rem' }}>
            {formatCurrency(totals.daily, currency)}
          </strong>
        </div>
        <div className="card stat-card">
          <span className="text-muted" style={{ fontSize: '0.84rem' }}>Last 7 Days</span>
          <strong className="stat-value text-expense" style={{ fontSize: '1.35rem' }}>
            {formatCurrency(totals.weekly, currency)}
          </strong>
        </div>
        <div className="card stat-card">
          <span className="text-muted" style={{ fontSize: '0.84rem' }}>This Month</span>
          <strong className="stat-value text-expense" style={{ fontSize: '1.35rem' }}>
            {formatCurrency(totals.monthly, currency)}
          </strong>
        </div>
      </div>

      {/* Add Expense Form */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Add Daily Expense</h3>
        </div>
        <form onSubmit={handleAddSubmit} className="stack-md">
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Expense Title *</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g., Food, Petrol, Shopping"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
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
              <label className="form-label">Expense Date *</label>
              <input
                type="date"
                className="form-control"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                required
              />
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
              <label className="form-label">Deduct From Income Source *</label>
              <select
                className="form-control"
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value)}
                required
              >
                {availableSources.length === 0 && (
                  <option value="">No active income sources</option>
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
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    color: monthlyAvailableBalance > 0 ? 'var(--income)' : 'var(--expense)',
                  }}
                >
                  <Wallet size={14} />
                  <span>
                    Available balance: {formatCurrency(monthlyAvailableBalance, currency)}
                  </span>
                </div>
              )}
            </div>

            <div className="form-group">
              <label className="form-label">Description (optional)</label>
              <input
                type="text"
                className="form-control"
                placeholder="Notes about this expense"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>

          {formError && <div className="form-error">{formError}</div>}

          <div>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={mutating || availableSources.length === 0}
            >
              <Plus size={16} />
              {mutating ? 'Saving...' : 'Record Expense'}
            </button>
          </div>
        </form>
      </div>

      {/* Expense List & Filters */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Expenses ({filteredExpenses.length})</h3>
        </div>

        <div className="filter-bar">
          <div style={{ position: 'relative', flex: '1 1 200px' }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              type="text"
              className="form-control"
              style={{ width: '100%', paddingLeft: 32 }}
              placeholder="Search expenses..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="form-control"
            value={filterSource}
            onChange={(e) => setFilterSource(e.target.value)}
          >
            <option value="all">All Sources</option>
            {sources.map((s) => (
              <option key={s.source_id} value={s.source_id}>
                {s.source_name}
              </option>
            ))}
          </select>

          <select
            className="form-control"
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
          >
            <option value="all">All Categories</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <input
            type="date"
            className="form-control"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
          />

          <select
            className="form-control"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
          </select>
        </div>

        {filteredExpenses.length === 0 ? (
          <div className="empty-state">
            <Receipt size={28} />
            <h3>No expenses found</h3>
            <p>Try adjusting your filters or add a new daily expense above.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Title</th>
                  <th>Income Source</th>
                  <th>Category</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredExpenses.map((exp) => (
                  <tr key={exp.expense_id}>
                    <td>{formatDate(exp.expense_date)}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{exp.expense_title}</div>
                      {exp.description && (
                        <div className="text-muted" style={{ fontSize: '0.78rem' }}>
                          {exp.description}
                        </div>
                      )}
                    </td>
                    <td>{sourceMap[exp.source_id]?.source_name || 'Unknown Source'}</td>
                    <td>
                      <span className="badge badge-completed">{exp.category}</span>
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }} className="text-expense">
                      -{formatCurrency(exp.amount, currency)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="row-gap" style={{ justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Edit Expense"
                          onClick={() => setEditingExp({ ...exp })}
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Delete Expense"
                          onClick={() => setDeleteTarget(exp)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Expense Modal */}
      {editingExp && (
        <div className="modal-overlay" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Edit Expense</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setEditingExp(null)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleUpdateSubmit} className="stack-md">
              <div className="form-grid">
                <div className="form-group full">
                  <label className="form-label">Expense Title *</label>
                  <input
                    type="text"
                    className="form-control"
                    value={editingExp.expense_title}
                    onChange={(e) =>
                      setEditingExp({ ...editingExp, expense_title: e.target.value })
                    }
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
                    value={editingExp.amount}
                    onChange={(e) => setEditingExp({ ...editingExp, amount: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Date *</label>
                  <input
                    type="date"
                    className="form-control"
                    value={editingExp.expense_date}
                    onChange={(e) =>
                      setEditingExp({ ...editingExp, expense_date: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Income Source *</label>
                  <select
                    className="form-control"
                    value={editingExp.source_id}
                    onChange={(e) => setEditingExp({ ...editingExp, source_id: e.target.value })}
                    required
                  >
                    {sources.map((src) => (
                      <option key={src.source_id} value={src.source_id}>
                        {src.source_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Category</label>
                  <select
                    className="form-control"
                    value={editingExp.category}
                    onChange={(e) => setEditingExp({ ...editingExp, category: e.target.value })}
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group full">
                  <label className="form-label">Description</label>
                  <input
                    type="text"
                    className="form-control"
                    value={editingExp.description || ''}
                    onChange={(e) =>
                      setEditingExp({ ...editingExp, description: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingExp(null)}
                  disabled={mutating}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={mutating}>
                  {mutating ? 'Saving...' : 'Update Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Expense"
        message={`Delete "${deleteTarget?.expense_title}" (${formatCurrency(
          deleteTarget?.amount || 0,
          currency
        )})? This amount will be restored to "${
          sourceMap[deleteTarget?.source_id]?.source_name || 'the income source'
        }".`}
        confirmLabel="Delete & Restore"
        loading={mutating}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
