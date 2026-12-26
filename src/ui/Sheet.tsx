import { X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** A button beside the title. */
  action?: ReactNode;
  /** Makes the sheet a form, so Enter saves. */
  onSubmit?: () => void;
  /** Opens along the right edge on large screens. Suits longer forms. */
  side?: boolean;
  /** Ignore clicks outside, so a half-filled form is not lost by accident. */
  guarded?: boolean;
}

/** Built on the browser's own dialog, which handles focus, Escape and the phone's back button. */
export function Sheet({ title, onClose, children, footer, action, onSubmit, side = false, guarded = false }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    // On touch screens this would open the keyboard over the sheet, so it is only done with a mouse.
    if (matchMedia('(pointer: fine)').matches) dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }, []);

  useEffect(() => {
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = overflow;
    };
  }, []);

  const content = (
    <>
      <div className="sheet-body">{children}</div>
      {footer && <div className="sheet-foot">{footer}</div>}
    </>
  );

  return (
    <dialog
      ref={ref}
      className={side ? 'sheet sheet-side' : 'sheet'}
      aria-labelledby={titleId}
      onClose={onClose}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !guarded) onClose();
      }}
    >
      <div className="sheet-head">
        <h2 id={titleId} className="clip">
          {title}
        </h2>
        {action}
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
          <X size={22} />
        </button>
      </div>
      {onSubmit ? (
        <form
          className="sheet-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          {content}
        </form>
      ) : (
        content
      )}
    </dialog>
  );
}
