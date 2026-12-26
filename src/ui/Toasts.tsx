import { CircleAlert, CircleCheck, TriangleAlert, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { dismissToast, useToasts } from '../data/toasts';

const ICONS = { ok: CircleCheck, warn: TriangleAlert, error: CircleAlert };

export function Toasts() {
  const toasts = useToasts();
  const ref = useRef<HTMLDivElement>(null);
  const newest = toasts.at(-1)?.id;

  // A popover sits above open dialogs, but only if it was shown after them.
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const isOpen = box.matches(':popover-open');
    if (isOpen && (newest === undefined || document.querySelector('dialog[open]'))) box.hidePopover();
    if (newest !== undefined && !box.matches(':popover-open')) box.showPopover();
  }, [newest]);

  return (
    <div ref={ref} popover="manual" className="toasts" role="status" aria-live="polite">
      {toasts.map(({ id, text, tone, action }) => {
        const Icon = ICONS[tone];
        return (
          <div key={id} className={`toast toast-${tone}`}>
            <Icon size={20} aria-hidden="true" />
            <p>{text}</p>
            {action && (
              <button
                type="button"
                onClick={() => {
                  dismissToast(id);
                  action.run();
                }}
              >
                {action.label}
              </button>
            )}
            <button type="button" onClick={() => dismissToast(id)} aria-label="Close message">
              <X size={18} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
