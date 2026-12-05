import React from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useFinance();

  if (!toasts.length) return null;

  return (
    <div className="toast-container" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast-${toast.type}`}>
          <div className="row-gap">
            {toast.type === 'success' ? (
              <CheckCircle2 size={18} color="var(--income)" />
            ) : (
              <AlertCircle size={18} color="var(--expense)" />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            type="button"
            className="btn-ghost"
            style={{ border: 'none', padding: 4, cursor: 'pointer', borderRadius: 6 }}
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
