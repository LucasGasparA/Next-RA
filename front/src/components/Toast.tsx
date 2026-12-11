import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type ToastKind = 'ok' | 'error';
interface ToastItem {
  id: number;
  message: string;
  kind?: ToastKind;
}
interface ToastApi {
  show: (message: string, kind?: ToastKind) => void;
  /** Guarda o toast para aparecer depois de uma navegação (sessionStorage nextRaToast). */
  queue: (message: string, kind?: ToastKind) => void;
}

const ToastContext = createContext<ToastApi | null>(null);
let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const show = useCallback((message: string, kind?: ToastKind) => {
    const id = nextId++;
    setItems((cur) => [...cur, { id, message, kind }]);
    setTimeout(() => setItems((cur) => cur.filter((t) => t.id !== id)), 4500);
  }, []);

  const queue = useCallback((message: string, kind?: ToastKind) => {
    try {
      sessionStorage.setItem('nextRaToast', JSON.stringify({ message, kind }));
    } catch {
      /* sem storage */
    }
  }, []);

  // Mostra (uma vez) o toast que ficou na fila antes da navegação.
  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem('nextRaToast');
      sessionStorage.removeItem('nextRaToast');
    } catch {
      /* sem storage */
    }
    if (!raw) return;
    try {
      const t = JSON.parse(raw) as { message?: unknown; kind?: ToastKind };
      if (typeof t.message === 'string') show(t.message, t.kind);
    } catch {
      /* ignora */
    }
  }, [show]);

  const value = useMemo(() => ({ show, queue }), [show, queue]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-wrap" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={'toast' + (t.kind ? ` toast--${t.kind}` : '')}>
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast fora do ToastProvider');
  return ctx;
}
