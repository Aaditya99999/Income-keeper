import React, { useState } from 'react';
import {
  LayoutDashboard,
  Layers,
  PlusCircle,
  Receipt,
  History,
  BarChart3,
  Settings,
  Sun,
  Moon,
  RefreshCw,
  Menu,
  Plus,
  Wallet,
} from 'lucide-react';
import { FinanceProvider, useFinance } from './context/FinanceContext';
import { DashboardPage } from './pages/DashboardPage';
import { SourcesPage } from './pages/SourcesPage';
import { AddIncomePage } from './pages/AddIncomePage';
import { ExpensesPage } from './pages/ExpensesPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { SettingsPage } from './pages/SettingsPage';
import { QuickExpenseModal } from './components/QuickExpenseModal';
import { ToastContainer } from './components/ToastContainer';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'sources', label: 'Income Sources', icon: Layers },
  { id: 'add-income', label: 'Add Income', icon: PlusCircle },
  { id: 'expenses', label: 'Expenses', icon: Receipt },
  { id: 'transactions', label: 'Transactions', icon: History },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const MOBILE_BOTTOM_ITEMS = [
  { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
  { id: 'sources', label: 'Sources', icon: Layers },
  { id: 'expenses', label: 'Expenses', icon: Receipt },
  { id: 'transactions', label: 'History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function AppShell() {
  const { theme, toggleTheme, refreshData, loading, connected, openQuickExpense } = useFinance();
  const [activePage, setActivePage] = useState('dashboard');
  const [incomeSourcePrefill, setIncomeSourcePrefill] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navigate = (pageId, opts = {}) => {
    setActivePage(pageId);
    setIncomeSourcePrefill(opts.sourceId || '');
    setMobileMenuOpen(false);
  };

  const currentNav = NAV_ITEMS.find((item) => item.id === activePage) || NAV_ITEMS[0];

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage onNavigate={navigate} />;
      case 'sources':
        return <SourcesPage onNavigate={navigate} />;
      case 'add-income':
        return <AddIncomePage preselectedSourceId={incomeSourcePrefill} />;
      case 'expenses':
        return <ExpensesPage />;
      case 'transactions':
        return <TransactionsPage />;
      case 'analytics':
        return <AnalyticsPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage onNavigate={navigate} />;
    }
  };

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${mobileMenuOpen ? 'open' : ''}`}
        onClick={() => setMobileMenuOpen(false)}
      />

      <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-logo">
            <Wallet size={20} />
          </div>
          <div>
            <div className="brand-title">LedgerFlow</div>
            <div className="brand-sub">Personal Money Tracker</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${activePage === item.id ? 'active' : ''}`}
                onClick={() => navigate(item.id)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%' }}
            onClick={() => {
              setMobileMenuOpen(false);
              openQuickExpense('');
            }}
          >
            <Plus size={16} />
            Quick Expense
          </button>
          <div className="row-between" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            <span>Google Sheets</span>
            <span style={{ color: connected ? 'var(--income)' : 'var(--expense)', fontWeight: 600 }}>
              {connected ? 'Connected' : 'Offline'}
            </span>
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-btn mobile-menu-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <h1 className="topbar-title">{currentNav.label}</h1>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={refreshData}
              title="Refresh from Google Sheets"
              disabled={loading}
            >
              <RefreshCw size={16} className={loading ? 'spin' : ''} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={toggleTheme}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </header>

        <main className="page-content">{renderPage()}</main>
      </div>

      <nav className="mobile-bottom-nav" aria-label="Mobile Navigation">
        {MOBILE_BOTTOM_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={`mobile-nav-btn ${activePage === item.id ? 'active' : ''}`}
              onClick={() => navigate(item.id)}
            >
              <Icon size={18} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <QuickExpenseModal />
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <FinanceProvider>
      <AppShell />
    </FinanceProvider>
  );
}
