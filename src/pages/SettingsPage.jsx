import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  RefreshCw,
  Download,
  Shield,
  Database,
  Sun,
  Moon,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { api, getApiConfig, saveApiConfig } from '../services/api';
import { CURRENCIES, EXPENSE_CATEGORIES } from '../utils/constants';
import { exportToCSV } from '../utils/formatters';

export function SettingsPage() {
  const {
    sources,
    incomeTransactions,
    expenses,
    settings,
    connected,
    tokenConfigured,
    theme,
    setTheme,
    refreshData,
    runMutation,
    showToast,
    mutating,
    loading,
  } = useFinance();

  const initialConfig = getApiConfig();
  const [apiUrl, setApiUrl] = useState(initialConfig.apiUrl);
  const [accessToken, setAccessToken] = useState(initialConfig.accessToken);
  const [testing, setTesting] = useState(false);

  const [currency, setCurrency] = useState(settings.currency || 'INR');
  const [defaultCategory, setDefaultCategory] = useState(settings.default_category || 'Food');
  const [allowOverdraft, setAllowOverdraft] = useState(settings.allow_overdraft === 'true');

  useEffect(() => {
    setCurrency(settings.currency || 'INR');
    setDefaultCategory(settings.default_category || 'Food');
    setAllowOverdraft(settings.allow_overdraft === 'true');
  }, [settings]);

  const sourceMap = useMemo(() => {
    const map = {};
    sources.forEach((s) => {
      map[s.source_id] = s.source_name;
    });
    return map;
  }, [sources]);

  const handleSaveAndConnect = async (e) => {
    e.preventDefault();
    const trimmedUrl = apiUrl.trim();
    if (!trimmedUrl) {
      showToast('error', 'Please enter your Google Apps Script Web App URL.');
      return;
    }

    setTesting(true);
    try {
      saveApiConfig(trimmedUrl, accessToken.trim());
      await api.initDatabase({ apiUrl: trimmedUrl, accessToken: accessToken.trim() });
      await refreshData();
      showToast('success', 'Connected to Google Sheets & initialized database!');
    } catch (err) {
      showToast('error', err.message || 'Failed to connect.');
    } finally {
      setTesting(false);
    }
  };

  const handleSavePreferences = async (e) => {
    e.preventDefault();
    if (!connected) {
      showToast('error', 'Connect Google Sheets first to persist settings.');
      return;
    }
    try {
      await runMutation(
        () =>
          api.updateSettings({
            currency,
            theme,
            default_category: defaultCategory,
            allow_overdraft: allowOverdraft ? 'true' : 'false',
          }),
        'Preferences saved to Google Sheets'
      );
    } catch {
      // Toast handled by runMutation
    }
  };

  const handleExportExpenses = () => {
    exportToCSV(
      'expenses.csv',
      ['Date', 'Title', 'Category', 'Income Source', 'Amount', 'Description'],
      expenses.map((e) => [
        e.expense_date,
        e.expense_title,
        e.category,
        sourceMap[e.source_id] || e.source_id,
        e.amount,
        e.description || '',
      ])
    );
  };

  const handleExportAll = () => {
    const rows = [
      ...incomeTransactions.map((t) => [
        t.transaction_date,
        'Income',
        t.description || 'Income Received',
        'Income',
        sourceMap[t.source_id] || t.source_id,
        t.amount,
      ]),
      ...expenses.map((e) => [
        e.expense_date,
        'Expense',
        e.expense_title,
        e.category,
        sourceMap[e.source_id] || e.source_id,
        -Math.abs(Number(e.amount) || 0),
      ]),
    ].sort((a, b) => String(b[0]).localeCompare(String(a[0])));

    exportToCSV(
      'all_transactions.csv',
      ['Date', 'Type', 'Title', 'Category', 'Income Source', 'Amount'],
      rows
    );
  };

  return (
    <div className="stack-lg">
      <div>
        <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Settings & Backend Configuration</h2>
        <p className="text-muted" style={{ margin: '2px 0 0', fontSize: '0.88rem' }}>
          Configure your private Google Apps Script backend, preferences, and CSV exports.
        </p>
      </div>

      {/* Google Sheets Connection Card */}
      <div className="card">
        <div className="card-header">
          <div className="row-gap">
            <Database size={18} color="var(--primary)" />
            <h3 className="card-title">Google Sheets Backend</h3>
          </div>
          <div className="row-gap">
            {connected ? (
              <span className="badge badge-active">
                <CheckCircle2 size={13} /> Connected
              </span>
            ) : (
              <span className="badge badge-expense">
                <XCircle size={13} /> Not Connected
              </span>
            )}
            {connected && (
              <span className="badge badge-upcoming">
                <Shield size={13} /> {tokenConfigured ? 'Token Protected' : 'Token Optional'}
              </span>
            )}
          </div>
        </div>

        <form onSubmit={handleSaveAndConnect} className="stack-md">
          <div className="form-group">
            <label className="form-label">Apps Script Web App URL *</label>
            <input
              type="url"
              className="form-control"
              placeholder="https://script.google.com/macros/s/.../exec"
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              required
            />
            <span className="form-hint">
              Stored only in your browser&apos;s localStorage. Never committed to GitHub.
            </span>
          </div>

          <div className="form-group">
            <label className="form-label">Private Access Token (if set in Script Properties)</label>
            <input
              type="password"
              className="form-control"
              placeholder="Enter ACCESS_TOKEN configured in Apps Script"
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
            />
          </div>

          <div className="row-gap" style={{ flexWrap: 'wrap' }}>
            <button type="submit" className="btn btn-primary" disabled={testing}>
              {testing ? 'Connecting & Initializing...' : 'Save, Connect & Initialize Sheets'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={refreshData}
              disabled={loading || !connected}
            >
              <RefreshCw size={15} className={loading ? 'spin' : ''} />
              Refresh Data
            </button>
          </div>
        </form>
      </div>

      {/* App Preferences */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Application Preferences</h3>
        </div>

        <form onSubmit={handleSavePreferences} className="stack-md">
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Currency</label>
              <select
                className="form-control"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Default Expense Category</label>
              <select
                className="form-control"
                value={defaultCategory}
                onChange={(e) => setDefaultCategory(e.target.value)}
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Theme</label>
              <div className="row-gap">
                <button
                  type="button"
                  className={`btn btn-sm ${theme === 'light' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setTheme('light')}
                >
                  <Sun size={15} /> Light
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${theme === 'dark' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setTheme('dark')}
                >
                  <Moon size={15} /> Dark
                </button>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Overdraft Protection</label>
              <label className="row-gap" style={{ cursor: 'pointer', fontSize: '0.9rem' }}>
                <input
                  type="checkbox"
                  checked={allowOverdraft}
                  onChange={(e) => setAllowOverdraft(e.target.checked)}
                />
                <span>Allow expenses that exceed a source&apos;s balance</span>
              </label>
            </div>
          </div>

          <div>
            <button type="submit" className="btn btn-primary" disabled={mutating || !connected}>
              {mutating ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>
      </div>

      {/* Export Data */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Export Financial Records</h3>
        </div>
        <div className="row-gap" style={{ flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleExportExpenses}
            disabled={expenses.length === 0}
          >
            <Download size={15} />
            Export Expenses CSV ({expenses.length})
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleExportAll}
            disabled={expenses.length === 0 && incomeTransactions.length === 0}
          >
            <Download size={15} />
            Export All Transactions CSV
          </button>
        </div>
      </div>
    </div>
  );
}
