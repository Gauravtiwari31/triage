import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ToastContext } from './toast-context';

const VISIBLE_MS = 5_000;

export function ToastProvider({ children }: { children: ReactNode }) {
  // An object, so showing the same message twice restarts its timer.
  const [toast, setToast] = useState<{ message: string } | null>(null);
  const showToast = useCallback((message: string) => setToast({ message }), []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext value={showToast}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 px-4">
        {toast && (
          <p className="mx-auto w-fit rounded-md bg-slate-900 px-4 py-2 text-sm text-white shadow-lg">
            {toast.message}
          </p>
        )}
      </div>
    </ToastContext>
  );
}
