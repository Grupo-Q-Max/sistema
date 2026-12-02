import { useEffect, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { subscribeToasts, type ToastMessage } from '../utils/toast';
import './ToastContainer.css';

export function ToastContainer() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    return subscribeToasts((toast) => {
      setToasts((prev) => [...prev.slice(-4), toast]);
      const delay = toast.durationMs ?? 4000;
      if (delay > 0) {
        window.setTimeout(() => {
          setToasts((prev) => prev.filter((item) => item.id !== toast.id));
        }, delay);
      }
    });
  }, []);

  if (toasts.length === 0) return null;

  const renderIcon = (type: ToastMessage['type']) => {
    if (type === 'success') return <CheckCircle2 size={16} color="#10b981" style={{ flexShrink: 0, marginTop: 1 }} />;
    if (type === 'error') return <AlertCircle size={16} color="#ef4444" style={{ flexShrink: 0, marginTop: 1 }} />;
    if (type === 'warning') return <AlertTriangle size={16} color="#f59e0b" style={{ flexShrink: 0, marginTop: 1 }} />;
    return <Info size={16} color="#38bdf8" style={{ flexShrink: 0, marginTop: 1 }} />;
  };

  return (
    <div className="app-toast-stack" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`app-toast app-toast--${t.type}`}>
          {renderIcon(t.type)}
          <span style={{ flex: 1 }}>{t.message}</span>
          <button
            type="button"
            className="app-toast-close"
            aria-label="Fechar notificação"
            onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
