import React, { useMemo, useState } from 'react';
import { Search, Edit2, Trash2, ArrowUpRight, ArrowDownRight, History, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { api } from '../services/api';
import { EXPENSE_CATEGORIES } from '../utils/constants';
import { formatCurrency, formatDate, round2 } from '../utils/formatters';
import { ConfirmDialog } from '../components/ConfirmDialog';

export function TransactionsPage() {
  const { sources, incomeTransactions, expenses, settings, runMutation, mutating } = useFinance();
  const currency = settings.currency || 'INR';

  const sourceMap = useMemo(() => {
    const map = {};
    sources.forEach((s) => {
      map[s.source_id] = s;
    });
    return map;
  }, [sources]);

  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterSource, setFilterSource] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [editingItem, setEditingItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const unifiedTransactions = useMemo(() => {
    const inc = incomeTransactions.map((t) => ({
      id: t.transaction_id,
      type: 'income',
      date: t.transaction_date,
      end_date: t.end_date || '',
      earning_name: t.earning_name || '',
      title: t.earning_name || t.description || 'Income Received',
      description: t.description || '',
      source_id: t.source_id,
      sourceName: sourceMap[t.source_id]?.source_name || 'Unknown Source',
      category: 'Income',
      amount: Number(t.amount) || 0,
      createdAt: t.created_at || t.transaction_date,
    }));

    const exp = expenses.map((e) => ({
      id: e.expense_id,
      type: 'expense',
      date: e.expense_date,
      title: e.expense_title,
      description: e.description || '',
      source_id: e.source_id,
      sourceName: sourceMap[e.source_id]?.source_name || 'Unknown Source',
      category: e.category || 'Other',
      amount: Number(e.amount) || 0,
      createdAt: e.created_at || e.expense_date,
    }));

    const q = search.trim().toLowerCase();

    return [...inc, ...exp]
      .filter((tx) => {
        if (q) {
          const matchTitle = tx.title.toLowerCase().includes(q);
          const matchDesc = tx.description.toLowerCase().includes(q);
          if (!matchTitle && !matchDesc) return false;
        }
        if (filterType !== 'all' && tx.type !== filterType) return false;
        if (filterSource !== 'all' && tx.source_id !== filterSource) return false;
        if (filterCategory !== 'all' && tx.category !== filterCategory) return false;
        if (startDate && tx.date < startDate) return false;
        if (endDate && tx.date > endDate) return false;
        return true;
      })
      .sort((a, b) => {
        const cmp = String(b.date).localeCompare(String(a.date));
        if (cmp !== 0) return cmp;
        return String(b.createdAt).localeCompare(String(a.createdAt));
      });
  }, [
    incomeTransactions,
    expenses,
    sourceMap,
    search,
    filterType,
    filterSource,
    filterCategory,
    startDate,
    endDate,
  ]);

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingItem) return;
    const parsedAmount = round2(Number(editingItem.amount));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return;

    try {
      if (editingItem.type === 'income') {
        await runMutation(
          () =>
            api.updateIncome({
              transaction_id: editingItem.id,
              source_id: editingItem.source_id,
              earning_name: String(editingItem.earning_name || '').trim(),
              amount: parsedAmount,
              transaction_date: editingItem.date,
              end_date: editingItem.end_date || '',
              description: editingItem.description.trim(),
            }),
          'Income transaction updated'
        );
      } else {
        await runMutation(
          () =>
            api.updateExpense({
              expense_id: editingItem.id,
              expense_title: editingItem.title.trim(),
              amount: parsedAmount,
              expense_date: editingItem.date,
              source_id: editingItem.source_id,
              category: editingItem.category,
              description: editingItem.description.trim(),
            }),
          'Expense updated'
        );
      }
      setEditingItem(null);
    } catch {
      // Toast handled by runMutation
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.type === 'income') {
        await runMutation(
          () => api.deleteIncome({ transaction_id: deleteTarget.id }),
          'Income transaction deleted'
        );
      } else {
        await runMutation(
          () => api.deleteExpense({ expense_id: deleteTarget.id }),
          'Expense deleted and balance restored'
        );
      }
      setDeleteTarget(null);
    } catch {
      // Toast handled by runMutation
    }
  };

  return (
    <div className="stack-lg">
      <div>
        <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Transaction History</h2>
        <p className="text-muted" style={{ margin: '2px 0 0', fontSize: '0.88rem' }}>
          Unified ledger of all earnings and expenses across your income sources.
        </p>
      </div>

      <div className="card">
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
              placeholder="Search title..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="form-control"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
          >
            <option value="all">All Types</option>
            <option value="income">Income Only</option>
            <option value="expense">Expenses Only</option>
          </select>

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
            <option value="Income">Income</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <input
            type="date"
            className="form-control"
            title="From Date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
          <input
            type="date"
            className="form-control"
            title="To Date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>

        {unifiedTransactions.length === 0 ? (
          <div className="empty-state">
            <History size={28} />
            <h3>No matching transactions</h3>
            <p>Adjust your search filters or record a new income or expense.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Title / Description</th>
                  <th>Income Source</th>
                  <th>Category</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {unifiedTransactions.map((tx) => (
                  <tr key={`${tx.type}_${tx.id}`}>
                    <td>{formatDate(tx.date)}</td>
                    <td>
                      <span className={`badge badge-${tx.type}`}>
                        {tx.type === 'income' ? (
                          <ArrowUpRight size={13} />
                        ) : (
                          <ArrowDownRight size={13} />
                        )}
                        {tx.type === 'income' ? 'Income' : 'Expense'}
                      </span>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{tx.title}</div>
                      {tx.type === 'expense' && tx.description && (
                        <div className="text-muted" style={{ fontSize: '0.78rem' }}>
                          {tx.description}
                        </div>
                      )}
                    </td>
                    <td>{tx.sourceName}</td>
                    <td>{tx.category}</td>
                    <td
                      style={{ textAlign: 'right', fontWeight: 600 }}
                      className={tx.type === 'income' ? 'text-income' : 'text-expense'}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {formatCurrency(tx.amount, currency)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="row-gap" style={{ justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Edit"
                          onClick={() => setEditingItem({ ...tx })}
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Delete"
                          onClick={() => setDeleteTarget(tx)}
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

      {/* Edit Modal */}
      {editingItem && (
        <div className="modal-overlay" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">
                Edit {editingItem.type === 'income' ? 'Income' : 'Expense'}
              </h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setEditingItem(null)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="stack-md">
              <div className="form-grid">
                {editingItem.type === 'expense' ? (
                  <div className="form-group full">
                    <label className="form-label">Expense Title *</label>
                    <input
                      type="text"
                      className="form-control"
                      value={editingItem.title}
                      onChange={(e) => setEditingItem({ ...editingItem, title: e.target.value })}
                      required
                    />
                  </div>
                ) : (
                  <div className="form-group full">
                    <label className="form-label">Earning Name</label>
                    <input
                      type="text"
                      className="form-control"
                      value={editingItem.earning_name || ''}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, earning_name: e.target.value })
                      }
                    />
                  </div>
                )}
                <div className="form-group">
                  <label className="form-label">Amount ({currency}) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    className="form-control"
                    value={editingItem.amount}
                    onChange={(e) => setEditingItem({ ...editingItem, amount: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Date *</label>
                  <input
                    type="date"
                    className="form-control"
                    value={editingItem.date}
                    onChange={(e) => setEditingItem({ ...editingItem, date: e.target.value })}
                    required
                  />
                </div>
                {editingItem.type === 'income' && (
                  <div className="form-group">
                    <label className="form-label">End Date</label>
                    <input
                      type="date"
                      className="form-control"
                      value={editingItem.end_date || ''}
                      min={editingItem.date || undefined}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, end_date: e.target.value })
                      }
                    />
                  </div>
                )}
                <div className="form-group">
                  <label className="form-label">Income Source *</label>
                  <select
                    className="form-control"
                    value={editingItem.source_id}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, source_id: e.target.value })
                    }
                    required
                  >
                    {sources.map((s) => (
                      <option key={s.source_id} value={s.source_id}>
                        {s.source_name}
                      </option>
                    ))}
                  </select>
                </div>
                {editingItem.type === 'expense' && (
                  <div className="form-group">
                    <label className="form-label">Category</label>
                    <select
                      className="form-control"
                      value={editingItem.category}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, category: e.target.value })
                      }
                    >
                      {EXPENSE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="form-group full">
                  <label className="form-label">Description</label>
                  <input
                    type="text"
                    className="form-control"
                    value={editingItem.description}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, description: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingItem(null)}
                  disabled={mutating}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={mutating}>
                  {mutating ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.type === 'income' ? 'Income' : 'Expense'}`}
        message={`Are you sure you want to delete "${deleteTarget?.title}" (${formatCurrency(
          deleteTarget?.amount || 0,
          currency
        )})?`}
        confirmLabel="Delete"
        loading={mutating}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
