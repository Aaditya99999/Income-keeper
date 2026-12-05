import React, { useMemo, useState } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  Archive,
  RotateCcw,
  Eye,
  X,
  Wallet,
  Calendar,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { api } from '../services/api';
import { SOURCE_COLORS, SOURCE_ICONS } from '../utils/constants';
import { formatCurrency, formatDate, generateRequestId, round2, todayISO } from '../utils/formatters';
import { SourceIcon } from '../components/SourceIcon';
import { ConfirmDialog } from '../components/ConfirmDialog';

const EMPTY_FORM = {
  source_name: '',
  expected_mode: 'total',
  expected_income: '',
  monthly_income: '',
  start_date: todayISO(),
  end_date: todayISO(),
  description: '',
  color: SOURCE_COLORS[0],
  icon: SOURCE_ICONS[0],
};

function countInclusiveMonths(startDate, endDate) {
  if (!startDate || !endDate || endDate < startDate) return 0;
  const [sy, sm] = startDate.split('-').map(Number);
  const [ey, em] = endDate.split('-').map(Number);
  if (!sy || !sm || !ey || !em) return 0;
  return (ey - sy) * 12 + (em - sm) + 1;
}

export function SourcesPage({ onNavigate }) {
  const {
    sources,
    incomeTransactions,
    expenses,
    settings,
    runMutation,
    mutating,
    connected,
    openQuickExpense,
  } = useFinance();

  const currency = settings.currency || 'INR';
  const [filterStatus, setFilterStatus] = useState('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editingSource, setEditingSource] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');

  const [detailSource, setDetailSource] = useState(null);
  const [confirmTarget, setConfirmTarget] = useState(null);

  const filteredSources = useMemo(() => {
    if (filterStatus === 'archived') {
      return sources.filter((s) => s.archived);
    }
    const activeList = sources.filter((s) => !s.archived);
    if (filterStatus === 'all') return activeList;
    return activeList.filter((s) => s.status === filterStatus);
  }, [sources, filterStatus]);

  const openCreateModal = () => {
    setEditingSource(null);
    setForm({ ...EMPTY_FORM, start_date: todayISO(), end_date: todayISO() });
    setFormError('');
    setFormOpen(true);
  };

  const openEditModal = (src) => {
    setEditingSource(src);
    setForm({
      source_name: src.source_name || '',
      expected_mode: 'total',
      expected_income: src.expected_income > 0 ? String(src.expected_income) : '',
      monthly_income: '',
      start_date: src.start_date || todayISO(),
      end_date: src.end_date || todayISO(),
      description: src.description || '',
      color: src.color || SOURCE_COLORS[0],
      icon: src.icon || SOURCE_ICONS[0],
    });
    setFormError('');
    setFormOpen(true);
  };

  const monthCount = useMemo(
    () => countInclusiveMonths(form.start_date, form.end_date),
    [form.start_date, form.end_date]
  );

  const computedMonthlyTotal = useMemo(() => {
    const monthly = Number(form.monthly_income);
    if (!Number.isFinite(monthly) || monthly <= 0 || monthCount <= 0) return 0;
    return round2(monthly * monthCount);
  }, [form.monthly_income, monthCount]);

  const handleSaveSource = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!connected) {
      setFormError('Connect Google Sheets in Settings first.');
      return;
    }
    if (!form.source_name.trim()) {
      setFormError('Income source name is required.');
      return;
    }
    if (!form.start_date || !form.end_date) {
      setFormError('Start date and end date are required.');
      return;
    }
    if (form.end_date < form.start_date) {
      setFormError('End date must be on or after start date.');
      return;
    }
    let expected = 0;
    if (form.expected_mode === 'monthly') {
      const monthly = form.monthly_income === '' ? 0 : round2(Number(form.monthly_income));
      if (!Number.isFinite(monthly) || monthly < 0) {
        setFormError('Monthly amount must be 0 or greater.');
        return;
      }
      expected = round2(monthly * monthCount);
    } else {
      expected = form.expected_income === '' ? 0 : round2(Number(form.expected_income));
      if (!Number.isFinite(expected) || expected < 0) {
        setFormError('Expected income must be 0 or greater.');
        return;
      }
    }

    try {
      if (editingSource) {
        await runMutation(
          () =>
            api.updateSource({
              source_id: editingSource.source_id,
              source_name: form.source_name.trim(),
              expected_income: expected,
              start_date: form.start_date,
              end_date: form.end_date,
              description: form.description.trim(),
              color: form.color,
              icon: form.icon,
            }),
          'Income source updated'
        );
      } else {
        await runMutation(
          () =>
            api.createSource({
              source_name: form.source_name.trim(),
              expected_income: expected,
              start_date: form.start_date,
              end_date: form.end_date,
              description: form.description.trim(),
              color: form.color,
              icon: form.icon,
              request_id: generateRequestId(),
            }),
          'Income source created'
        );
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(err.message);
    }
  };

  const handleArchiveOrDelete = async () => {
    if (!confirmTarget) return;
    try {
      await runMutation(
        () =>
          api.archiveSource({
            source_id: confirmTarget.source_id,
            archived: !confirmTarget.archived,
            hardDeleteIfEmpty: !confirmTarget.archived,
          }),
        'Source updated'
      );
      setConfirmTarget(null);
    } catch {
      // Toast handled by runMutation
    }
  };

  const detailTransactions = useMemo(() => {
    if (!detailSource) return [];
    const inc = incomeTransactions
      .filter((t) => t.source_id === detailSource.source_id)
      .map((t) => ({
        id: t.transaction_id,
        type: 'income',
        date: t.transaction_date,
        title: t.earning_name || t.description || 'Income Received',
        amount: t.amount,
      }));
    const exp = expenses
      .filter((e) => e.source_id === detailSource.source_id)
      .map((e) => ({
        id: e.expense_id,
        type: 'expense',
        date: e.expense_date,
        title: `${e.expense_title} (${e.category})`,
        amount: e.amount,
      }));
    return [...inc, ...exp].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }, [detailSource, incomeTransactions, expenses]);

  return (
    <div className="stack-lg">
      <div className="row-between">
        <div>
          <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Income Sources</h2>
          <p className="text-muted" style={{ margin: '2px 0 0', fontSize: '0.88rem' }}>
            Create unlimited custom income streams with independent balances and date ranges.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreateModal}>
          <Plus size={16} />
          New Income Source
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="filter-bar">
        {['all', 'active', 'upcoming', 'completed', 'archived'].map((status) => (
          <button
            key={status}
            type="button"
            className={`btn btn-sm ${filterStatus === status ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setFilterStatus(status)}
            style={{ textTransform: 'capitalize' }}
          >
            {status}
          </button>
        ))}
      </div>

      {/* Sources Grid */}
      {filteredSources.length === 0 ? (
        <div className="card empty-state">
          <Wallet size={32} />
          <h3>No {filterStatus === 'all' ? '' : filterStatus} income sources</h3>
          <p>
            {filterStatus === 'archived'
              ? 'Archived sources will appear here while keeping their transaction history.'
              : 'Add a custom income source (e.g., Freelancing, Part-time Job, Project) to get started.'}
          </p>
          {filterStatus !== 'archived' && (
            <button type="button" className="btn btn-primary" onClick={openCreateModal}>
              <Plus size={16} /> Create Income Source
            </button>
          )}
        </div>
      ) : (
        <div className="grid-3">
          {filteredSources.map((src) => {
            const progressPct =
              src.expected_income > 0
                ? Math.min(100, Math.round((src.received_income / src.expected_income) * 100))
                : src.received_income > 0
                ? 100
                : 0;

            return (
              <div key={src.source_id} className="card stack-md">
                <div className="row-between">
                  <div className="row-gap">
                    <span
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 10,
                        background: `${src.color || '#2563eb'}22`,
                        display: 'grid',
                        placeItems: 'center',
                      }}
                    >
                      <SourceIcon name={src.icon} size={18} color={src.color || '#2563eb'} />
                    </span>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '1rem' }}>{src.source_name}</div>
                      <div className="row-gap" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        <Calendar size={12} />
                        <span>
                          {formatDate(src.start_date)} – {formatDate(src.end_date)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <span className={`badge badge-${src.archived ? 'archived' : src.status}`}>
                    {src.archived ? 'archived' : src.status}
                  </span>
                </div>

                {src.description && (
                  <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                    {src.description}
                  </p>
                )}

                <div
                  style={{
                    background: 'var(--bg-surface-alt)',
                    borderRadius: 'var(--radius-sm)',
                    padding: 12,
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 10,
                    fontSize: '0.84rem',
                  }}
                >
                  <div>
                    <div className="text-muted">Remaining Balance</div>
                    <strong
                      className={src.remaining_balance >= 0 ? 'text-income' : 'text-expense'}
                      style={{ fontSize: '1.1rem' }}
                    >
                      {formatCurrency(src.remaining_balance, currency)}
                    </strong>
                  </div>
                  <div>
                    <div className="text-muted">Expected</div>
                    <strong>
                      {src.expected_income > 0
                        ? formatCurrency(src.expected_income, currency)
                        : 'Not set'}
                    </strong>
                  </div>
                  <div>
                    <div className="text-muted">Received</div>
                    <strong className="text-income">
                      {formatCurrency(src.received_income, currency)}
                    </strong>
                  </div>
                  <div>
                    <div className="text-muted">Expenses</div>
                    <strong className="text-expense">
                      {formatCurrency(src.total_expenses, currency)}
                    </strong>
                  </div>
                </div>

                <div>
                  <div className="row-between" style={{ fontSize: '0.76rem', marginBottom: 5 }}>
                    <span className="text-muted">Earnings Progress</span>
                    <span style={{ fontWeight: 600 }}>{progressPct}%</span>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{
                        width: `${progressPct}%`,
                        background: src.color || 'var(--primary)',
                      }}
                    />
                  </div>
                </div>

                <div className="row-between" style={{ paddingTop: 4 }}>
                  <div className="row-gap">
                    {!src.archived && (
                      <>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onNavigate('add-income', { sourceId: src.source_id })}
                        >
                          + Income
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => openQuickExpense(src.source_id)}
                        >
                          - Expense
                        </button>
                      </>
                    )}
                  </div>
                  <div className="row-gap">
                    <button
                      type="button"
                      className="icon-btn"
                      title="View Transactions & Stats"
                      onClick={() => setDetailSource(src)}
                    >
                      <Eye size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Edit Source"
                      onClick={() => openEditModal(src)}
                    >
                      <Edit2 size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      title={src.archived ? 'Restore Source' : 'Archive / Delete Source'}
                      onClick={() => setConfirmTarget(src)}
                    >
                      {src.archived ? <RotateCcw size={15} /> : <Archive size={15} />}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {formOpen && (
        <div className="modal-overlay" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">
                {editingSource ? 'Edit Income Source' : 'Add Income Source'}
              </h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setFormOpen(false)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveSource} className="stack-md">
              <div className="form-grid">
                <div className="form-group full">
                  <label className="form-label">Income Source Name *</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g., Freelancing, Part-time Job, Website Project"
                    value={form.source_name}
                    onChange={(e) => setForm({ ...form, source_name: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group full">
                  <div className="row-between" style={{ marginBottom: 4 }}>
                    <label className="form-label" style={{ margin: 0 }}>
                      Expected Income ({currency}, optional)
                    </label>
                    <div className="row-gap" style={{ gap: 6 }}>
                      <button
                        type="button"
                        className={`btn btn-sm ${
                          form.expected_mode === 'total' ? 'btn-primary' : 'btn-secondary'
                        }`}
                        onClick={() => setForm({ ...form, expected_mode: 'total' })}
                      >
                        Total Amount
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${
                          form.expected_mode === 'monthly' ? 'btn-primary' : 'btn-secondary'
                        }`}
                        onClick={() => setForm({ ...form, expected_mode: 'monthly' })}
                      >
                        Per Month
                      </button>
                    </div>
                  </div>
                  {form.expected_mode === 'monthly' ? (
                    <>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="form-control"
                        placeholder="3000.00"
                        value={form.monthly_income}
                        onChange={(e) => setForm({ ...form, monthly_income: e.target.value })}
                      />
                      <span className="form-hint">
                        {monthCount > 0 ? (
                          <>
                            {monthCount} {monthCount === 1 ? 'month' : 'months'} ×{' '}
                            {formatCurrency(Number(form.monthly_income) || 0, currency)} ={' '}
                            <strong>{formatCurrency(computedMonthlyTotal, currency)}</strong> total
                            expected
                          </>
                        ) : (
                          'Select a valid Start Date and End Date to calculate total.'
                        )}
                      </span>
                    </>
                  ) : (
                    <>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="form-control"
                        placeholder="0.00"
                        value={form.expected_income}
                        onChange={(e) => setForm({ ...form, expected_income: e.target.value })}
                      />
                      <span className="form-hint">
                        Expected income is only a target and is never counted as actual balance.
                      </span>
                    </>
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label">Start Date *</label>
                  <input
                    type="date"
                    className="form-control"
                    value={form.start_date}
                    onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">End Date *</label>
                  <input
                    type="date"
                    className="form-control"
                    value={form.end_date}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group full">
                  <label className="form-label">Description (optional)</label>
                  <textarea
                    rows={2}
                    className="form-control"
                    placeholder="Notes about this income source"
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Color</label>
                  <div className="row-gap" style={{ flexWrap: 'wrap' }}>
                    {SOURCE_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setForm({ ...form, color: c })}
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 99,
                          background: c,
                          border: form.color === c ? '3px solid var(--text-primary)' : 'none',
                          cursor: 'pointer',
                        }}
                        aria-label={`Color ${c}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Icon</label>
                  <div className="row-gap" style={{ flexWrap: 'wrap' }}>
                    {SOURCE_ICONS.map((ic) => (
                      <button
                        key={ic}
                        type="button"
                        className="icon-btn"
                        style={{
                          borderColor: form.icon === ic ? 'var(--primary)' : 'var(--border-color)',
                          background: form.icon === ic ? 'var(--primary-soft)' : 'var(--bg-surface)',
                        }}
                        onClick={() => setForm({ ...form, icon: ic })}
                        title={ic}
                      >
                        <SourceIcon name={ic} size={15} color={form.color} />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {formError && <div className="form-error">{formError}</div>}

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setFormOpen(false)}
                  disabled={mutating}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={mutating}>
                  {mutating ? 'Saving...' : editingSource ? 'Update Source' : 'Create Source'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail & Transactions Modal */}
      {detailSource && (
        <div className="modal-overlay" role="dialog" aria-modal="true">
          <div className="modal-card" style={{ maxWidth: 640 }}>
            <div className="modal-header">
              <div className="row-gap">
                <SourceIcon name={detailSource.icon} size={20} color={detailSource.color} />
                <h3 className="modal-title">{detailSource.source_name} — Details</h3>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setDetailSource(null)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid-3" style={{ marginBottom: 16 }}>
              <div className="card" style={{ padding: 12 }}>
                <div className="text-muted" style={{ fontSize: '0.78rem' }}>Received</div>
                <strong className="text-income">
                  {formatCurrency(detailSource.received_income, currency)}
                </strong>
              </div>
              <div className="card" style={{ padding: 12 }}>
                <div className="text-muted" style={{ fontSize: '0.78rem' }}>Expenses</div>
                <strong className="text-expense">
                  {formatCurrency(detailSource.total_expenses, currency)}
                </strong>
              </div>
              <div className="card" style={{ padding: 12 }}>
                <div className="text-muted" style={{ fontSize: '0.78rem' }}>Remaining</div>
                <strong>{formatCurrency(detailSource.remaining_balance, currency)}</strong>
              </div>
            </div>

            <h4 style={{ margin: '0 0 10px', fontSize: '0.94rem' }}>
              Transactions ({detailTransactions.length})
            </h4>
            {detailTransactions.length === 0 ? (
              <p className="text-muted" style={{ fontSize: '0.88rem' }}>
                No income or expense transactions recorded for this source yet.
              </p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Type</th>
                      <th>Description</th>
                      <th style={{ textAlign: 'right' }}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailTransactions.map((tx) => (
                      <tr key={`${tx.type}_${tx.id}`}>
                        <td>{formatDate(tx.date)}</td>
                        <td>
                          <span className={`badge badge-${tx.type}`}>{tx.type}</span>
                        </td>
                        <td>{tx.title}</td>
                        <td
                          style={{ textAlign: 'right', fontWeight: 600 }}
                          className={tx.type === 'income' ? 'text-income' : 'text-expense'}
                        >
                          {tx.type === 'income' ? '+' : '-'}
                          {formatCurrency(tx.amount, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirm Archive / Delete Dialog */}
      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title={confirmTarget?.archived ? 'Restore Income Source' : 'Archive or Delete Source'}
        message={
          confirmTarget?.archived
            ? `Restore "${confirmTarget?.source_name}" back to active sources?`
            : `Are you sure you want to remove "${confirmTarget?.source_name}"? If it has transactions, it will be safely archived so your financial history stays intact.`
        }
        confirmLabel={confirmTarget?.archived ? 'Restore' : 'Confirm'}
        danger={!confirmTarget?.archived}
        loading={mutating}
        onConfirm={handleArchiveOrDelete}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
