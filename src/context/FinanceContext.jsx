import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getApiConfig } from '../services/api';

const FinanceContext = createContext(null);

const LOCAL_PREFS = {
  THEME: 'ledgerflow_theme',
  LAST_CATEGORY: 'ledgerflow_last_category',
};

const EMPTY_DASHBOARD = {
  totalIncome: 0,
  totalExpenses: 0,
  remainingBalance: 0,
  totalSources: 0,
  activeSources: 0,
  upcomingSources: 0,
  completedSources: 0,
  todayExpenses: 0,
  monthExpenses: 0,
  todayDate: '',
};

const DEFAULT_SETTINGS = {
  currency: 'INR',
  theme: 'light',
  default_category: 'Food',
  allow_overdraft: 'false',
};

export function FinanceProvider({ children }) {
  const [sources, setSources] = useState([]);
  const [incomeTransactions, setIncomeTransactions] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [dashboard, setDashboard] = useState(EMPTY_DASHBOARD);
  const [tokenConfigured, setTokenConfigured] = useState(false);

  const [loading, setLoading] = useState(true);
  const [mutating, setMutating] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');

  const [theme, setThemeState] = useState(
    () => localStorage.getItem(LOCAL_PREFS.THEME) || 'light'
  );
  const [lastCategory, setLastCategoryState] = useState(
    () => localStorage.getItem(LOCAL_PREFS.LAST_CATEGORY) || 'Food'
  );

  const [toasts, setToasts] = useState([]);
  const [quickExpenseOpen, setQuickExpenseOpen] = useState(false);
  const [quickExpenseDefaultSource, setQuickExpenseDefaultSource] = useState('');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(LOCAL_PREFS.THEME, theme);
  }, [theme]);

  const setLastCategory = useCallback((cat) => {
    setLastCategoryState(cat);
    localStorage.setItem(LOCAL_PREFS.LAST_CATEGORY, cat);
  }, []);

  const showToast = useCallback((type, message) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const applyBootstrap = useCallback((data) => {
    if (!data) return;
    setSources(data.sources || []);
    setIncomeTransactions(data.incomeTransactions || []);
    setExpenses(data.expenses || []);
    if (data.settings) {
      setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
      if (data.settings.theme && !localStorage.getItem(LOCAL_PREFS.THEME)) {
        setThemeState(data.settings.theme);
      }
    }
    setDashboard(data.dashboard || EMPTY_DASHBOARD);
    setTokenConfigured(Boolean(data.tokenConfigured));
    setConnected(true);
    setError('');
  }, []);

  const refreshData = useCallback(async () => {
    const config = getApiConfig();
    if (!config.apiUrl) {
      setConnected(false);
      setLoading(false);
      setError('');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await api.getBootstrap();
      applyBootstrap(res.data);
    } catch (err) {
      setConnected(false);
      setError(err.message || 'Failed to load data from Google Sheets.');
    } finally {
      setLoading(false);
    }
  }, [applyBootstrap]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const runMutation = useCallback(
    async (apiCallFn, successFallback) => {
      setMutating(true);
      try {
        const res = await apiCallFn();
        if (res.data && res.data.sources) {
          applyBootstrap(res.data);
        } else if (res.data && typeof res.data === 'object' && res.data.currency) {
          setSettings((prev) => ({ ...prev, ...res.data }));
        }
        showToast('success', res.message || successFallback);
        return res;
      } catch (err) {
        showToast('error', err.message || 'Operation failed.');
        throw err;
      } finally {
        setMutating(false);
      }
    },
    [applyBootstrap, showToast]
  );

  const toggleTheme = useCallback(async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setThemeState(next);
    if (connected) {
      try {
        await api.updateSettings({ theme: next });
      } catch {
        // Local theme already updated
      }
    }
  }, [theme, connected]);

  const setTheme = useCallback(
    async (nextTheme) => {
      setThemeState(nextTheme);
      if (connected) {
        try {
          await api.updateSettings({ theme: nextTheme });
        } catch {
          // Local theme already updated
        }
      }
    },
    [connected]
  );

  const openQuickExpense = useCallback((sourceId = '') => {
    setQuickExpenseDefaultSource(sourceId);
    setQuickExpenseOpen(true);
  }, []);

  const value = {
    sources,
    incomeTransactions,
    expenses,
    settings,
    dashboard,
    tokenConfigured,
    loading,
    mutating,
    connected,
    error,
    theme,
    lastCategory,
    toasts,
    quickExpenseOpen,
    quickExpenseDefaultSource,
    setQuickExpenseOpen,
    openQuickExpense,
    setLastCategory,
    toggleTheme,
    setTheme,
    showToast,
    dismissToast,
    refreshData,
    runMutation,
    applyBootstrap,
  };

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used inside FinanceProvider');
  return ctx;
}
