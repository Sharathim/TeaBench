import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { dayKey } from '../lib/dates';

/** Today's date, which moves on by itself when a tablet is left open past midnight. */
export function useToday(): string {
  const [today, setToday] = useState(() => dayKey(new Date()));
  useEffect(() => {
    const check = () => setToday(dayKey(new Date()));
    const timer = setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return today;
}

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (listener) => {
      const media = matchMedia(query);
      media.addEventListener('change', listener);
      return () => media.removeEventListener('change', listener);
    },
    () => matchMedia(query).matches,
  );
}

/** Wide enough to show the items and the bill side by side. */
export const useIsWide = () => useMediaQuery('(min-width: 900px)');

const FIRST = 60;

/**
 * Long lists start short and grow before their end comes into view, so a shop
 * with 600 items opens as fast as one with 30. Put the returned ref on an empty
 * element after the list. A new `filter` starts short again.
 */
export function useGrowing<T>(list: T[], filter: string) {
  const [state, setState] = useState({ filter, limit: FIRST });
  if (state.filter !== filter) setState({ filter, limit: FIRST });
  const { limit } = state;
  const end = useCallback(
    (element: Element | null) => {
      if (!element) return;
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry?.isIntersecting) setState({ filter, limit: limit + FIRST });
        },
        { rootMargin: '1000px' },
      );
      observer.observe(element);
      return () => observer.disconnect();
    },
    [filter, limit],
  );
  return { shown: list.slice(0, limit), end: limit < list.length ? end : undefined };
}

export type Theme = 'light' | 'dark';

const themeListeners = new Set<() => void>();
const readTheme = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

/** public/theme.js applies the saved theme before the first paint; this keeps it in step afterwards. */
export function useTheme(): [Theme, (theme: Theme) => void] {
  const theme = useSyncExternalStore((listener) => {
    themeListeners.add(listener);
    return () => themeListeners.delete(listener);
  }, readTheme);

  const setTheme = (next: Theme) => {
    document.documentElement.dataset.theme = next;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'dark' ? '#0b1618' : '#f3f7f6');
    try {
      localStorage.setItem('tb.theme', next);
    } catch {
      // Private browsing can block storage. The theme still changes for this visit.
    }
    for (const listener of themeListeners) listener();
  };
  return [theme, setTheme];
}
