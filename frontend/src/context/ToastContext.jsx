import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { CheckCircle2, CircleAlert, X } from 'lucide-react';

/** Short messages in the corner: `toast('Saved')` or `toast('Could not save', 'error')`. */
const ToastContext = createContext(() => {});

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);
  const toast = useCallback(
    (message, tone = 'success') => {
      const id = ++nextId.current;
      setToasts((list) => [...list.slice(-2), { id, message, tone }]);
      setTimeout(() => dismiss(id), tone === 'error' ? 7000 : 4000);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[70] flex flex-col items-center gap-2 md:inset-x-auto md:bottom-6 md:right-6 md:items-end"
      >
        {toasts.map(({ id, message, tone }) => (
          <div
            key={id}
            role={tone === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto flex w-full max-w-sm animate-fade-in items-start gap-3 rounded-xl border-2 border-cw-line bg-cw-surface p-3.5 text-sm font-medium shadow-lift"
          >
            {tone === 'error' ? (
              <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-cw-accent" />
            )}
            <p className="min-w-0 flex-1 break-words">{message}</p>
            <button type="button" aria-label="Dismiss" onClick={() => dismiss(id)} className="text-cw-text-3 hover:text-cw-text-1">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
