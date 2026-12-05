import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Edit2, Trash2, ArrowUpRight, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { api } from '../services/api';
import { formatCurrency, formatDate, generateRequestId, round2, todayISO } from '../utils/formatters';
import { ConfirmDialog } from '../components/ConfirmDialog';

export function AddIncomePage({ preselectedSourceId = '' }) {
  const {
    sources,
    incomeTransactions,
    settings,
    runMutation,
    mutating,
    connected,
  } = useFinance();

  const currency = settings.currency || 'INR';
  const availableSources = useMemo(() => sources.filter((s) => !s.archived), [sources]);
  const sourceMap = useMemo(() => {
    const map = {};
    sources.forEach((s) => {
      map[s.source_id] = s;
    });
    return map;
  }, [sources]);

  const [sourceId, setSourceId] = useState('');
  const [earningName, setEarningName] = useState('');
  const [amount, setAmount] = useState('');
  const [txDate, setTxDate] = useState(todayISO());
  const [endDate, setEndDate] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');

  const [editingTx, setEditingTx] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    if (preselectedSourceId) {
      setSourceId(preselectedSourceId);
    } else if (!sourceId && availableSources.length > 0) {
      setSourceId(availableSources[0].source_id);
    }
  }, [preselectedSourceId, availableSources, sourceId]);

  const sortedIncome = useMemo(() => {
    return [...incomeTransactions].sort((a, b) =>
      String(b.transaction_date).localeCompare(String(a.transaction_date))
    );
  }, [incomeTransactions]);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!connected) {
      setFormError('Connect Google Sheets in Settings first.');
      return;
    }
    if (!sourceId) {
      setFormError('Please select an income source.');
      return;
    }
    const parsedAmount = round2(Number(amount));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Amount received must be greater than 0.');
      return;
    }
    if (!txDate) {
      setFormError('Date received is required.');
      return;
    }
    if (endDate && endDate < txDate) {
      setFormError('End date cannot be before date received.');
      return;
    }

    try {
      await runMutation(
        () =>
          api.addIncome({
            source_id: sourceId,
            earning_name: earningName.trim(),
            amount: parsedAmount,
            transaction_date: txDate,
            end_date: endDate,
            description: description.trim(),
            request_id: generateRequestId(),
          }),
        'Income added successfully'
      );
      setEarningName('');
      setAmount('');
      setDescription('');
      setTxDate(todayISO());
      setEndDate('');
    } catch (err) {
      setFormError(err.message);
    }
  };

  const handleUpdateSubmit = async (e) => {
    e.preventDefault();
    if (!editingTx) return;
    const parsedAmount = round2(Number(editingTx.amount));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return;
    if (editingTx.end_date && editingTx.end_date < editingTx.transaction_date) return;

    try {
      await runMutation(
        () =>
          api.updateIncome({
            transaction_id: editingTx.transaction_id,
            source_id: editingTx.source_id,
            earning_name: String(editingTx.earning_name || '').trim(),
            amount: parsedAmount,
            transaction_date: editingTx.transaction_date,
            end_date: editingTx.end_date || '',
            description: String(editingTx.description || '').trim(),
          }),
        'Income transaction updated'
      );
      setEditingTx(null);
    } catch {
      // Toast handled by runMutation
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await runMutation(
        () => api.deleteIncome({ transaction_id: deleteTarget.transaction_id }),
        'Income transaction deleted'
      );
      setDeleteTarget(null);
    } catch {
      // Toast handled by runMutation
    }
  };

  return (
    <div className="stack-lg">
      <div>
        <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Add Income / Earnings</h2>
        <p className="text-muted" style={{ margin: '2px 0 0', fontSize: '0.88rem' }}>
          Record actual money received into any income source. Expected income is never counted
          until recorded here.
        </p>
      </div>

      {/* Add Income Form */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Record New Earning</h3>
        </div>
        <form onSubmit={handleAddSubmit} className="stack-md">
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Select Income Source *</label>
              <select
                className="form-control"
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value)}
                required
              >
                {availableSources.length === 0 && (
                  <option value="">Create an income source first</option>
                )}
                {availableSources.map((src) => (
                  <option key={src.source_id} value={src.source_id}>
                    {src.source_name} (Received: {formatCurrency(src.received_income, currency)})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Earning Name</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g., April Freelance Retainer"
                value={earningName}
                onChange={(e) => setEarningName(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Amount Received ({currency}) *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                className="form-control"
                placeholder="5000.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Date Received *</label>
              <input
                type="date"
                className="form-control"
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">End Date</label>
              <input
                type="date"
                className="form-control"
                value={endDate}
                min={txDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Description / Notes</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g., Website project payment"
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
              {mutating ? 'Saving...' : 'Save Earning'}
            </button>
          </div>
        </form>
      </div>

      {/* Recorded Income List */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Recorded Earnings ({sortedIncome.length})</h3>
        </div>

        {sortedIncome.length === 0 ? (
          <div className="empty-state">
            <ArrowUpRight size={28} />
            <h3>No earnings recorded yet</h3>
            <p>Use the form above to add your first payment received.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>End Date</th>
                  <th>Name</th>
                  <th>Income Source</th>
                  <th>Description</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {sortedIncome.map((tx) => (
                  <tr key={tx.transaction_id}>
                    <td>{formatDate(tx.transaction_date)}</td>
                    <td>{tx.end_date ? formatDate(tx.end_date) : '—'}</td>
                    <td style={{ fontWeight: 600 }}>{tx.earning_name || '—'}</td>
                    <td style={{ fontWeight: 600 }}>
                      {sourceMap[tx.source_id]?.source_name || 'Unknown Source'}
                    </td>
                    <td>{tx.description || '—'}</td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }} className="text-income">
                      +{formatCurrency(tx.amount, currency)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="row-gap" style={{ justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Edit"
                          onClick={() => setEditingTx({ ...tx })}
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
      {editingTx && (
        <div className="modal-overlay" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-header">
              <h3 className="modal-title">Edit Earning</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setEditingTx(null)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleUpdateSubmit} className="stack-md">
              <div className="form-grid">
                <div className="form-group full">
                  <label className="form-label">Income Source *</label>
                  <select
                    className="form-control"
                    value={editingTx.source_id}
                    onChange={(e) => setEditingTx({ ...editingTx, source_id: e.target.value })}
                    required
                  >
                    {sources.map((src) => (
                      <option key={src.source_id} value={src.source_id}>
                        {src.source_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group full">
                  <label className="form-label">Earning Name</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g., April Freelance Retainer"
                    value={editingTx.earning_name || ''}
                    onChange={(e) =>
                      setEditingTx({ ...editingTx, earning_name: e.target.value })
                    }
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Amount ({currency}) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    className="form-control"
                    value={editingTx.amount}
                    onChange={(e) => setEditingTx({ ...editingTx, amount: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Date *</label>
                  <input
                    type="date"
                    className="form-control"
                    value={editingTx.transaction_date}
                    onChange={(e) =>
                      setEditingTx({ ...editingTx, transaction_date: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">End Date</label>
                  <input
                    type="date"
                    className="form-control"
                    value={editingTx.end_date || ''}
                    min={editingTx.transaction_date || undefined}
                    onChange={(e) =>
                      setEditingTx({ ...editingTx, end_date: e.target.value })
                    }
                  />
                </div>
                <div className="form-group full">
                  <label className="form-label">Description</label>
                  <input
                    type="text"
                    className="form-control"
                    value={editingTx.description || ''}
                    onChange={(e) => setEditingTx({ ...editingTx, description: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingTx(null)}
                  disabled={mutating}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={mutating}>
                  {mutating ? 'Saving...' : 'Update Earning'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Income Record"
        message={`Delete this ${formatCurrency(
          deleteTarget?.amount || 0,
          currency
        )} earning? The source balance will be recalculated.`}
        confirmLabel="Delete"
        loading={mutating}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
