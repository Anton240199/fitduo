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

/** Ab hier schließt ein Wisch nach unten (px oder schneller Schwung in px/ms) */
export const SWIPE_CLOSE_PX = 110;
export const SWIPE_CLOSE_SPEED = 0.6;
const NO_SWIPE = 'input, textarea, select, [contenteditable], .drag-handle, [data-no-swipe]';

/** Entscheidet am Ende eines Wischs, ob das Fenster zugeht */
export function shouldClose(dy: number, ms: number) {
  if (dy <= 0) return false;
  return dy >= SWIPE_CLOSE_PX || (dy > 40 && dy / Math.max(ms, 1) >= SWIPE_CLOSE_SPEED);
}

/**
 * Fenster mit dem Finger nach unten wegziehen. Startet nur, wenn das Fenster
 * ganz oben steht und die Bewegung klar nach unten geht; Eingabefelder,
 * Schieberegler und Sortier-Griffe bleiben unberührt.
 */
function swipeToClose(el: HTMLElement, allowed: () => boolean, onClose: () => void) {
  let y0 = 0;
  let x0 = 0;
  let t0 = 0;
  let dy = 0;
  let state: 'idle' | 'maybe' | 'drag' = 'idle';
  const reduce = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const backdrop = el.parentElement;

  const set = (y: number, animate: boolean) => {
    el.style.transition = animate && !reduce() ? 'transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1)' : 'none';
    el.style.transform = y ? `translateY(${y}px)` : '';
    if (backdrop) {
      backdrop.style.transition = el.style.transition.replace('transform', 'opacity');
      backdrop.style.opacity = y ? String(Math.max(0.35, 1 - y / (el.offsetHeight || 600))) : '';
    }
  };
  const start = (e: TouchEvent) => {
    state = 'idle';
    if (e.touches.length !== 1 || !allowed() || el.scrollTop > 0) return;
    if ((e.target as Element | null)?.closest?.(NO_SWIPE)) return;
    y0 = e.touches[0].clientY;
    x0 = e.touches[0].clientX;
    t0 = performance.now();
    dy = 0;
    state = 'maybe';
  };
  const move = (e: TouchEvent) => {
    if (state === 'idle') return;
    const ddy = e.touches[0].clientY - y0;
    const ddx = e.touches[0].clientX - x0;
    if (state === 'maybe') {
      if (Math.abs(ddy) < 8 && Math.abs(ddx) < 8) return;
      if (ddy <= 0 || Math.abs(ddx) > ddy || el.scrollTop > 0) {
        state = 'idle';
        return;
      }
      state = 'drag';
      y0 += ddy; // ohne Sprung beginnen
      t0 = performance.now();
    }
    dy = Math.max(0, e.touches[0].clientY - y0);
    e.preventDefault();
    set(dy, false);
  };
  const end = () => {
    if (state !== 'drag') {
      state = 'idle';
      return;
    }
    state = 'idle';
    if (shouldClose(dy, performance.now() - t0) && allowed()) {
      if (reduce()) return onClose();
      set(el.offsetHeight, true);
      window.setTimeout(onClose, 200);
    } else set(0, true);
  };
  el.addEventListener('touchstart', start, { passive: true });
  el.addEventListener('touchmove', move, { passive: false });
  el.addEventListener('touchend', end);
  el.addEventListener('touchcancel', end);
  return () => {
    el.removeEventListener('touchstart', start);
    el.removeEventListener('touchmove', move);
    el.removeEventListener('touchend', end);
    el.removeEventListener('touchcancel', end);
  };
}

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
    const stopSwipe = el ? swipeToClose(el, () => stack[stack.length - 1] === id && !isBusy.current, () => close.current()) : () => {};
    return () => {
      stopSwipe();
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
