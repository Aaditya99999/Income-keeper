import React, { useMemo, useState } from 'react';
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
  LineChart,
  Line,
  Legend,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { CATEGORY_COLORS } from '../utils/constants';
import { formatCurrency, round2, todayISO } from '../utils/formatters';

export function AnalyticsPage() {
  const { sources, incomeTransactions, expenses, settings } = useFinance();
  const currency = settings.currency || 'INR';

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const applyMonthFilter = (ym) => {
    if (!ym) {
      setStartDate('');
      setEndDate('');
      return;
    }
    const [y, m] = ym.split('-').map(Number);
    const lastDay = y && m ? new Date(y, m, 0).getDate() : 31;
    setStartDate(`${ym}-01`);
    setEndDate(`${ym}-${String(lastDay).padStart(2, '0')}`);
  };

  const applyPreset = (preset) => {
    const today = todayISO();
    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
    } else if (preset === 'month') {
      setStartDate(today.slice(0, 7) + '-01');
      setEndDate(today);
    } else if (preset === '30d') {
      const d = new Date();
      d.setDate(d.getDate() - 29);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      setStartDate(`${y}-${m}-${day}`);
      setEndDate(today);
    }
  };

  const filteredIncome = useMemo(() => {
    return incomeTransactions.filter((t) => {
      if (startDate && t.transaction_date < startDate) return false;
      if (endDate && t.transaction_date > endDate) return false;
      return true;
    });
  }, [incomeTransactions, startDate, endDate]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (startDate && e.expense_date < startDate) return false;
      if (endDate && e.expense_date > endDate) return false;
      return true;
    });
  }, [expenses, startDate, endDate]);

  const totals = useMemo(() => {
    const totalIncome = round2(filteredIncome.reduce((s, t) => s + (Number(t.amount) || 0), 0));
    const totalExpenses = round2(filteredExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0));
    const netBalance = round2(totalIncome - totalExpenses);
    const spentPct = totalIncome > 0 ? Math.round((totalExpenses / totalIncome) * 1000) / 10 : 0;
    return { totalIncome, totalExpenses, netBalance, spentPct };
  }, [filteredIncome, filteredExpenses]);

  // Monthly Expected, Received, Spent & Remaining (Dec, Jan, Feb...)
  const monthlySummaryData = useMemo(() => {
    const map = {};
    const ensureMonth = (ym) => {
      if (!map[ym]) {
        const [y, m] = ym.split('-').map(Number);
        const label =
          y && m
            ? new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
            : ym;
        map[ym] = { month: ym, label, expected: 0, received: 0, spent: 0, remaining: 0 };
      }
    };

    const startMonth = startDate ? startDate.slice(0, 7) : '';
    const endMonth = endDate ? endDate.slice(0, 7) : '';

    sources.forEach((s) => {
      if (s.archived) return;
      const expected = Number(s.expected_income) || 0;
      if (expected <= 0 || !s.start_date || !s.end_date || s.end_date < s.start_date) return;

      const [sy, sm] = s.start_date.split('-').map(Number);
      const [ey, em] = s.end_date.split('-').map(Number);
      if (!sy || !sm || !ey || !em) return;
      const totalMonths = (ey - sy) * 12 + (em - sm) + 1;
      const perMonth = round2(expected / totalMonths);

      let y = sy;
      let m = sm;
      for (let i = 0; i < totalMonths; i++) {
        const ym = `${y}-${String(m).padStart(2, '0')}`;
        if ((!startMonth || ym >= startMonth) && (!endMonth || ym <= endMonth)) {
          ensureMonth(ym);
          map[ym].expected = round2(map[ym].expected + perMonth);
        }
        m += 1;
        if (m > 12) {
          m = 1;
          y += 1;
        }
      }
    });

    filteredIncome.forEach((t) => {
      const ym = String(t.transaction_date || '').slice(0, 7);
      if (!ym) return;
      ensureMonth(ym);
      map[ym].received = round2(map[ym].received + (Number(t.amount) || 0));
    });

    filteredExpenses.forEach((e) => {
      const ym = String(e.expense_date || '').slice(0, 7);
      if (!ym) return;
      ensureMonth(ym);
      map[ym].spent = round2(map[ym].spent + (Number(e.amount) || 0));
    });

    return Object.values(map)
      .map((row) => ({
        ...row,
        remaining: round2(row.received - row.spent),
      }))
      .sort((a, b) => a.month.localeCompare(b.month));
  }, [sources, filteredIncome, filteredExpenses, startDate, endDate]);

  // Expenses by Category
  const categoryData = useMemo(() => {
    const map = {};
    filteredExpenses.forEach((e) => {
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
  }, [filteredExpenses]);

  // Total Income vs Total Spend
  const totalIncomeVsSpendData = useMemo(
    () => [
      { name: 'Total Income', amount: totals.totalIncome, color: '#16a34a' },
      { name: 'Total Spend', amount: totals.totalExpenses, color: '#dc2626' },
    ],
    [totals.totalIncome, totals.totalExpenses]
  );

  return (
    <div className="stack-lg">
      <div className="row-between">
        <div>
          <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Financial Reports & Analytics</h2>
          <p className="text-muted" style={{ margin: '2px 0 0', fontSize: '0.88rem' }}>
            All metrics use actual recorded transactions, never expected income.
          </p>
        </div>

        <div className="row-gap" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyPreset('all')}>
            All Time
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyPreset('month')}>
            This Month
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyPreset('30d')}>
            Last 30 Days
          </button>
          <input
            type="month"
            className="form-control"
            style={{ width: 'auto' }}
            title="Filter all charts by month"
            value={
              startDate && endDate && startDate.slice(0, 7) === endDate.slice(0, 7)
                ? startDate.slice(0, 7)
                : ''
            }
            onChange={(e) => applyMonthFilter(e.target.value)}
          />
          <input
            type="date"
            className="form-control"
            style={{ width: 'auto' }}
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
          <input
            type="date"
            className="form-control"
            style={{ width: 'auto' }}
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>
      </div>

      {/* Balance & Ratio Summary */}
      <div className="grid-4">
        <div className="card stat-card">
          <span className="text-muted" style={{ fontSize: '0.84rem' }}>Actual Income</span>
          <strong className="stat-value text-income" style={{ fontSize: '1.35rem' }}>
            {formatCurrency(totals.totalIncome, currency)}
          </strong>
        </div>
        <div className="card stat-card">
          <span className="text-muted" style={{ fontSize: '0.84rem' }}>Total Expenses</span>
          <strong className="stat-value text-expense" style={{ fontSize: '1.35rem' }}>
            {formatCurrency(totals.totalExpenses, currency)}
          </strong>
        </div>
        <div className="card stat-card">
          <span className="text-muted" style={{ fontSize: '0.84rem' }}>Net Period Balance</span>
          <strong
            className={`stat-value ${totals.netBalance >= 0 ? 'text-income' : 'text-expense'}`}
            style={{ fontSize: '1.35rem' }}
          >
            {formatCurrency(totals.netBalance, currency)}
          </strong>
        </div>
        <div className="card stat-card">
          <span className="text-muted" style={{ fontSize: '0.84rem' }}>% of Income Spent</span>
          <strong className="stat-value" style={{ fontSize: '1.35rem' }}>
            {totals.spentPct}%
          </strong>
        </div>
      </div>

      {monthlySummaryData.length === 0 ? (
        <div className="card empty-state">
          <BarChart3 size={32} />
          <h3>No data for this period</h3>
          <p>Add income sources and transactions to unlock interactive charts.</p>
        </div>
      ) : (
        <>
          {/* Monthly Expected vs Actual & Monthly Expenses/Remaining */}
          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Expected vs Actual Income by Month</h3>
              </div>
              <div style={{ width: '100%', height: 280 }}>
                <ResponsiveContainer>
                  <BarChart data={monthlySummaryData} margin={{ top: 8, right: 12, left: 8, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                    <XAxis dataKey="label" stroke="var(--text-muted)" fontSize={12} minTickGap={16} />
                    <YAxis stroke="var(--text-muted)" fontSize={12} width={72} />
                    <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                    <Legend />
                    <Bar dataKey="expected" name="Expected" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="received" name="Actual Received" fill="#16a34a" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Expenses & Remaining Balance by Month</h3>
              </div>
              <div style={{ width: '100%', height: 280 }}>
                <ResponsiveContainer>
                  <BarChart data={monthlySummaryData} margin={{ top: 8, right: 12, left: 8, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                    <XAxis dataKey="label" stroke="var(--text-muted)" fontSize={12} minTickGap={16} />
                    <YAxis stroke="var(--text-muted)" fontSize={12} width={72} />
                    <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                    <Legend />
                    <Bar dataKey="spent" name="Expenses Deducted" fill="#dc2626" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="remaining" name="Remaining Balance" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Trends & Category Breakdown */}
          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Income & Expense Trend by Month</h3>
              </div>
              <div style={{ width: '100%', height: 270 }}>
                <ResponsiveContainer>
                  <LineChart data={monthlySummaryData} margin={{ top: 8, right: 12, left: 8, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                    <XAxis dataKey="label" stroke="var(--text-muted)" fontSize={12} minTickGap={16} />
                    <YAxis stroke="var(--text-muted)" fontSize={12} width={72} />
                    <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="received"
                      name="Income"
                      stroke="#16a34a"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="spent"
                      name="Expenses"
                      stroke="#dc2626"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Expense Category Distribution</h3>
              </div>
              {categoryData.length === 0 ? (
                <div className="empty-state" style={{ padding: 32 }}>
                  <p>No expenses in selected range.</p>
                </div>
              ) : (
                <div style={{ width: '100%', height: 270 }}>
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie
                        data={categoryData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={90}
                        label={({ name, percent }) => `${name} (${Math.round(percent * 100)}%)`}
                      >
                        {categoryData.map((c) => (
                          <Cell key={c.name} fill={c.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Monthly Income vs Received & Total Income vs Spend */}
          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Total Month Income vs Total Received</h3>
              </div>
              {monthlySummaryData.length === 0 ? (
                <div className="empty-state" style={{ padding: 32 }}>
                  <p>No monthly income data in selected range.</p>
                </div>
              ) : (
                <div style={{ width: '100%', height: 270 }}>
                  <ResponsiveContainer>
                    <BarChart data={monthlySummaryData} margin={{ top: 8, right: 12, left: 8, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                      <XAxis dataKey="label" stroke="var(--text-muted)" fontSize={12} minTickGap={16} />
                      <YAxis stroke="var(--text-muted)" fontSize={12} width={72} />
                      <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                      <Legend />
                      <Bar
                        dataKey="expected"
                        name="Total Month Income"
                        fill="#2563eb"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="received"
                        name="Total Received"
                        fill="#16a34a"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Total Income vs Total Spend</h3>
              </div>
              <div style={{ width: '100%', height: 270 }}>
                <ResponsiveContainer>
                  <BarChart data={totalIncomeVsSpendData} margin={{ top: 8, right: 12, left: 8, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                    <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={12} />
                    <YAxis stroke="var(--text-muted)" fontSize={12} width={72} />
                    <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                    <Bar dataKey="amount" name="Amount" radius={[4, 4, 0, 0]}>
                      {totalIncomeVsSpendData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
