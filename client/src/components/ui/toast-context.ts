import { createContext, use } from 'react';

/** Shows a short confirmation at the bottom of the screen. Does nothing without <ToastProvider>. */
export const ToastContext = createContext<(message: string) => void>(() => {});

export function useToast(): (message: string) => void {
  return use(ToastContext);
}
