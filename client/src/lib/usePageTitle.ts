import { useEffect } from 'react';

/** Sets the browser tab's title while a page is open. */
export function usePageTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} · Triage`;
  }, [title]);
}
