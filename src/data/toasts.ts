import { useSyncExternalStore } from 'react';

export type Tone = 'ok' | 'warn' | 'error';

export interface Toast {
  id: number;
  text: string;
  tone: Tone;
  action?: { label: string; run: () => void };
}

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function set(next: Toast[]) {
  toasts = next;
  for (const listener of listeners) listener();
}

export const dismissToast = (id: number) => set(toasts.filter((toast) => toast.id !== id));

/** `sticky` messages stay until they are closed. */
export function showToast(text: string, options: { tone?: Tone; action?: Toast['action']; sticky?: boolean } = {}) {
  const id = nextId++;
  // Three at a time is enough to read; older ones give way.
  set([...toasts.slice(-2), { id, text, tone: options.tone ?? 'ok', action: options.action }]);
  if (!options.sticky) setTimeout(() => dismissToast(id), options.action || options.tone === 'error' ? 8000 : 4000);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useToasts = () => useSyncExternalStore(subscribe, () => toasts);
