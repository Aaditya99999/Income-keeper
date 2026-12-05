import React, { useMemo } from 'react';
import {
  Plus,
  TrendingUp,
  TrendingDown,
  Wallet,
  Layers,
  Calendar,
  ArrowUpRight,
  ArrowDownRight,
  Settings as SettingsIcon,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useFinance } from '../context/FinanceContext';
import { CATEGORY_COLORS } from '../utils/constants';
import { formatCurrency, formatDate, round2 } from '../utils/formatters';
import { SourceIcon } from '../components/SourceIcon';

export function DashboardPage({ onNavigate }) {
  const {
    sources,
    incomeTransactions,
    expenses,
    settings,
    dashboard,
    connected,
    loading,
    error,
    openQuickExpense,
  } = useFinance();

  const currency = settings.currency || 'INR';

  const sourceMap = useMemo(() => {
    const map = {};
    sources.forEach((s) => {
      map[s.source_id] = s;
    });
    return map;
  }, [sources]);

  const nonArchivedSources = useMemo(() => {
    const order = { active: 0, upcoming: 1, completed: 2 };
    return sources
      .filter((s) => !s.archived)
      .sort((a, b) => (order[a.status] ?? 3) - (order[b.status] ?? 3));
  }, [sources]);

  const currentAndCompletedSources = useMemo(
    () => nonArchivedSources.filter((s) => s.status !== 'upcoming'),
    [nonArchivedSources]
  );

  const upcomingSources = useMemo(
    () => nonArchivedSources.filter((s) => s.status === 'upcoming'),
    [nonArchivedSources]
  );

  // Monthly Income vs Expense chart data (last 6 months with data or current year)
  const monthlyChartData = useMemo(() => {
    const map = {};
    incomeTransactions.forEach((t) => {
      const m = String(t.transaction_date || '').slice(0, 7);
      if (!m) return;
      if (!map[m]) map[m] = { month: m, income: 0, expense: 0 };
      map[m].income = round2(map[m].income + (Number(t.amount) || 0));
    });
    expenses.forEach((e) => {
      const m = String(e.expense_date || '').slice(0, 7);
      if (!m) return;
      if (!map[m]) map[m] = { month: m, income: 0, expense: 0 };
      map[m].expense = round2(map[m].expense + (Number(e.amount) || 0));
    });
    return Object.values(map)
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-6)
      .map((item) => {
        const [y, m] = item.month.split('-');
        const label = new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('en-IN', {
          month: 'short',
          year: '2-digit',
        });
        return { ...item, label };
      });
  }, [incomeTransactions, expenses]);

  // Expense distribution by category
  const categoryData = useMemo(() => {
    const map = {};
    expenses.forEach((e) => {
      const cat = e.category || 'Other';
      map[cat] = round2((map[cat] || 0) + (Number(e.amount) || 0));
    });
    return Object.entries(map)
      .map(([name, value]) => ({
        name,
        value,
        color: CATEGORY_COLORS[name] || '#64748b',
      }))
      .sort((a, b) => b.value - a.value);
  }, [expenses]);

  // Recent combined transactions
  const recentTransactions = useMemo(() => {
    const inc = incomeTransactions.map((t) => ({
      id: t.transaction_id,
      type: 'income',
      date: t.transaction_date,
      title: t.earning_name || t.description || 'Income Received',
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
      sourceName: sourceMap[e.source_id]?.source_name || 'Unknown Source',
      category: e.category || 'Other',
      amount: Number(e.amount) || 0,
      createdAt: e.created_at || e.expense_date,
    }));
    return [...inc, ...exp]
      .sort((a, b) => {
        const cmp = String(b.date).localeCompare(String(a.date));
        if (cmp !== 0) return cmp;
        return String(b.createdAt).localeCompare(String(a.createdAt));
      })
      .slice(0, 8);
  }, [incomeTransactions, expenses, sourceMap]);

  return (
    <div className="stack-lg">
      {!connected && !loading && (
        <div className="banner banner-warning">
          <div>
            <strong>Google Sheets is not connected yet.</strong>
            <div className="text-muted" style={{ fontSize: '0.86rem' }}>
              Configure your Google Apps Script Web App URL in Settings to start saving and loading
              your financial data.
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onNavigate('settings')}
          >
            <SettingsIcon size={15} />
            Configure Backend
          </button>
        </div>
      )}

      {error && (
        <div className="banner banner-error">
          <div>
            <strong>Connection Error:</strong> {error}
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onNavigate('settings')}
          >
            Check Settings
          </button>
        </div>
      )}

      {/* Top Header Row */}
      <div className="row-between">
        <div>
          <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Financial Overview</h2>
          <p className="text-muted" style={{ margin: '2px 0 0', fontSize: '0.88rem' }}>
            Track total available funds and independent income source balances.
          </p>
        </div>
        <div className="row-gap">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onNavigate('add-income')}
          >
            <Plus size={16} />
            Add Income
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => openQuickExpense('')}
          >
            <Plus size={16} />
            Add Expense
          </button>
        </div>
      </div>

      {/* 4 Main Summary Cards */}
      <div className="grid-4">
        <div className="card stat-card">
          <div className="stat-top">
            <span>Total Income</span>
            <div className="stat-icon" style={{ background: 'var(--income-soft)', color: 'var(--income)' }}>
              <TrendingUp size={18} />
            </div>
          </div>
          <div className="stat-value text-income">
            {formatCurrency(dashboard.totalIncome, currency)}
          </div>
          <div className="stat-sub">Actual recorded earnings</div>
        </div>

        <div className="card stat-card">
          <div className="stat-top">
            <span>Total Expenses</span>
            <div className="stat-icon" style={{ background: 'var(--expense-soft)', color: 'var(--expense)' }}>
              <TrendingDown size={18} />
            </div>
          </div>
          <div className="stat-value text-expense">
            {formatCurrency(dashboard.totalExpenses, currency)}
          </div>
          <div className="stat-sub">
            Today: {formatCurrency(dashboard.todayExpenses, currency)} · Month:{' '}
            {formatCurrency(dashboard.monthExpenses, currency)}
          </div>
        </div>

        <div className="card stat-card">
          <div className="stat-top">
            <span>Remaining Balance</span>
            <div className="stat-icon" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
              <Wallet size={18} />
            </div>
          </div>
          <div
            className={`stat-value ${
              dashboard.remainingBalance >= 0 ? 'text-income' : 'text-expense'
            }`}
          >
            {formatCurrency(dashboard.remainingBalance, currency)}
          </div>
          <div className="stat-sub">Available across all sources</div>
        </div>

        <div className="card stat-card">
          <div className="stat-top">
            <span>Total Income Sources</span>
            <div className="stat-icon" style={{ background: 'var(--bg-hover)', color: 'var(--text-primary)' }}>
              <Layers size={18} />
            </div>
          </div>
          <div className="stat-value">{dashboard.totalSources}</div>
          <div className="stat-sub">
            {dashboard.activeSources} active · {dashboard.upcomingSources} upcoming ·{' '}
            {dashboard.completedSources} completed
          </div>
        </div>
      </div>

      {/* Individual Source Balances Snapshot */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Income Source Balances</h3>
            <span className="text-muted" style={{ fontSize: '0.82rem' }}>
              Each source maintains an independent balance; completed sources retain remaining funds.
            </span>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onNavigate('sources')}
          >
            Manage Sources
          </button>
        </div>

        {nonArchivedSources.length === 0 ? (
          <div className="empty-state" style={{ padding: '24px 12px' }}>
            <p>No income sources yet. Create your first income source to start tracking.</p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onNavigate('sources')}
            >
              <Plus size={15} /> Create Income Source
            </button>
          </div>
        ) : (
          <div className="stack-md">
            {currentAndCompletedSources.length > 0 && (
              <div className="grid-3">
                {currentAndCompletedSources.map((src) => {
                  const spentPct =
                    src.received_income > 0
                      ? Math.min(100, Math.round((src.total_expenses / src.received_income) * 100))
                      : 0;

                  return (
                    <div
                      key={src.source_id}
                      style={{
                        border: '1px solid var(--border-color)',
                        borderLeft: `4px solid ${src.color || 'var(--primary)'}`,
                        borderRadius: 'var(--radius-sm)',
                        padding: 16,
                        background: 'var(--bg-surface-alt)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 12,
                      }}
                    >
                      <div className="row-between" style={{ alignItems: 'flex-start', gap: 8 }}>
                        <div className="row-gap" style={{ minWidth: 0 }}>
                          <span
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: 8,
                              background: `${src.color || '#2563eb'}22`,
                              display: 'grid',
                              placeItems: 'center',
                              flexShrink: 0,
                            }}
                          >
                            <SourceIcon name={src.icon} size={16} color={src.color || '#2563eb'} />
                          </span>
                          <strong style={{ fontSize: '0.95rem', lineHeight: 1.3 }}>
                            {src.source_name}
                          </strong>
                        </div>
                        <span
                          className={`badge badge-${src.status}`}
                          style={{ flexShrink: 0 }}
                        >
                          {src.status}
                        </span>
                      </div>

                      <div>
                        <div
                          className="text-muted"
                          style={{ fontSize: '0.75rem', fontWeight: 600, marginBottom: 2 }}
                        >
                          Remaining Balance
                        </div>
                        <div
                          className={src.remaining_balance >= 0 ? 'text-income' : 'text-expense'}
                          style={{ fontSize: '1.35rem', fontWeight: 700, lineHeight: 1.2 }}
                        >
                          {formatCurrency(src.remaining_balance, currency)}
                        </div>
                        {src.received_income > 0 && (
                          <div style={{ marginTop: 8 }}>
                            <div className="progress-track" style={{ height: 5 }}>
                              <div
                                className="progress-fill"
                                style={{
                                  width: `${spentPct}%`,
                                  background:
                                    spentPct >= 90 ? 'var(--expense)' : src.color || 'var(--primary)',
                                }}
                              />
                            </div>
                            <div
                              className="text-muted"
                              style={{ fontSize: '0.72rem', marginTop: 4 }}
                            >
                              {spentPct}% of received funds spent
                            </div>
                          </div>
                        )}
                      </div>

                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1fr 1fr',
                          gap: 8,
                          paddingTop: 10,
                          borderTop: '1px solid var(--border-color)',
                        }}
                      >
                        <div>
                          <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                            Received
                          </div>
                          <strong className="text-income" style={{ fontSize: '0.88rem' }}>
                            {formatCurrency(src.received_income, currency)}
                          </strong>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                            Spent
                          </div>
                          <strong className="text-expense" style={{ fontSize: '0.88rem' }}>
                            {formatCurrency(src.total_expenses, currency)}
                          </strong>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {upcomingSources.length > 0 && (
              <div>
                <div
                  className="text-muted"
                  style={{ fontSize: '0.8rem', fontWeight: 600, marginBottom: 8 }}
                >
                  Future Income Sources
                </div>
                <div className="grid-4">
                  {upcomingSources.map((src) => (
                    <div
                      key={src.source_id}
                      style={{
                        border: '1px solid var(--border-color)',
                        borderRadius: 'var(--radius-sm)',
                        padding: '10px 12px',
                        background: 'var(--bg-surface-alt)',
                        fontWeight: 600,
                        fontSize: '0.88rem',
                      }}
                    >
                      {src.source_name}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Charts Row */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Income vs Expenses</h3>
            <span className="text-muted" style={{ fontSize: '0.8rem' }}>
              Monthly comparison
            </span>
          </div>
          {monthlyChartData.length === 0 ? (
            <div className="empty-state" style={{ padding: 32 }}>
              <p>Add income or expenses to see the monthly chart.</p>
            </div>
          ) : (
            <div style={{ width: '100%', height: 260 }}>
              <ResponsiveContainer>
                <BarChart data={monthlyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                  <XAxis dataKey="label" stroke="var(--text-muted)" fontSize={12} />
                  <YAxis stroke="var(--text-muted)" fontSize={12} />
                  <Tooltip
                    formatter={(value) => formatCurrency(value, currency)}
                    contentStyle={{
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-color)',
                      borderRadius: 8,
                    }}
                  />
                  <Bar dataKey="income" name="Income" fill="#16a34a" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="expense" name="Expenses" fill="#dc2626" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Expenses by Category</h3>
            <span className="text-muted" style={{ fontSize: '0.8rem' }}>
              All recorded expenses
            </span>
          </div>
          {categoryData.length === 0 ? (
            <div className="empty-state" style={{ padding: 32 }}>
              <p>No expenses recorded yet.</p>
            </div>
          ) : (
            <div className="grid-2" style={{ alignItems: 'center' }}>
              <div style={{ width: '100%', height: 220 }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={80}
                      paddingAngle={2}
                    >
                      {categoryData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val) => formatCurrency(val, currency)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="stack-md" style={{ gap: 8 }}>
                {categoryData.slice(0, 6).map((cat) => (
                  <div key={cat.name} className="row-between" style={{ fontSize: '0.84rem' }}>
                    <div className="row-gap">
                      <span
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: 99,
                          background: cat.color,
                        }}
                      />
                      <span>{cat.name}</span>
                    </div>
                    <strong>{formatCurrency(cat.value, currency)}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Recent Transactions</h3>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onNavigate('transactions')}
          >
            View All
          </button>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="empty-state" style={{ padding: 24 }}>
            <Calendar size={28} />
            <h3>No transactions yet</h3>
            <p>Record an earning or daily expense to see it here.</p>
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
                </tr>
              </thead>
              <tbody>
                {recentTransactions.map((tx) => (
                  <tr key={`${tx.type}_${tx.id}`}>
                    <td>{formatDate(tx.date)}</td>
                    <td>
                      <div className="row-gap">
                        {tx.type === 'income' ? (
                          <ArrowUpRight size={15} color="var(--income)" />
                        ) : (
                          <ArrowDownRight size={15} color="var(--expense)" />
                        )}
                        <span style={{ fontWeight: 500 }}>{tx.title}</span>
                      </div>
                    </td>
                    <td>{tx.sourceName}</td>
                    <td>
                      <span className={`badge badge-${tx.type}`}>{tx.category}</span>
                    </td>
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
  );
}
