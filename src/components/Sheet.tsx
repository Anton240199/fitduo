import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  title: string;
  onClose: () => void;
  busy?: boolean;
  children: ReactNode;
  /** Zusätzlicher Knopf rechts neben "Schließen" (z. B. "Bearbeiten") */
  action?: ReactNode;
}

// Offene Sheets von unten nach oben – Escape schließt nur das oberste
const stack: object[] = [];
const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Verhalten aller Bottom Sheets: Hintergrund scrollt nicht mit, Escape schließt
 * (nicht während gespeichert wird), Fokus wandert ins Sheet, bleibt beim Tabben
 * darin und kehrt beim Schließen zum auslösenden Knopf zurück.
 */
export function useSheet(onClose: () => void, busy?: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  const isBusy = useRef(busy);
  close.current = onClose;
  isBusy.current = busy;

  useEffect(() => {
    const id = {};
    stack.push(id);
    const prevOverflow = document.body.style.overflow;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = 'hidden';
    const el = ref.current;
    if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== id || !el) return;
      if (e.key === 'Escape' && !isBusy.current) {
        e.preventDefault();
        close.current();
      } else if (e.key === 'Tab') {
        const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null);
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      stack.splice(stack.indexOf(id), 1);
      window.removeEventListener('keydown', onKey);
      if (!stack.length) document.body.style.overflow = prevOverflow;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return ref;
}

/** Bottom Sheet mit gesperrtem Hintergrund-Scrollen und Schließen per Escape. */
export default function Sheet({ title, onClose, busy, children, action }: Props) {
  const ref = useSheet(onClose, busy);
  return (
    <div className="sheet-backdrop" onClick={() => !busy && onClose()}>
      <div ref={ref} tabIndex={-1} className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
        <div className="card-head">
          <div className="card-title">{title}</div>
          <div className="sheet-actions">
            {action}
            <button className="btn-link" onClick={onClose} disabled={busy}>Schließen</button>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
