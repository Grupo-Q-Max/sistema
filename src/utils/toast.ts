export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: string;
  message: string;
  type: ToastType;
  durationMs?: number;
}

const TOAST_EVENT = 'app-show-toast';

export function showToast(message: string, type: ToastType = 'info', durationMs = 4000): void {
  if (typeof window === 'undefined') return;
  const detail: ToastMessage = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    message,
    type,
    durationMs,
  };
  window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail }));
}

export function subscribeToasts(listener: (toast: ToastMessage) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<ToastMessage>)?.detail;
    if (detail?.message) listener(detail);
  };
  window.addEventListener(TOAST_EVENT, handler);
  return () => window.removeEventListener(TOAST_EVENT, handler);
}
