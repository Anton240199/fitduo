import { useEffect, useRef, useState } from 'react';

// Einheitliche kurze Rückmeldung nach einer Aktion, optional mit „Rückgängig“.
// Aufruf: showToast('Gewicht gespeichert.', { undo: () => … })
// Erscheint unten über der Tab-Leiste und verschwindet nach ein paar Sekunden.

interface ToastReq {
  id: number;
  text: string;
  undo?: () => void | Promise<unknown>;
}

let push: ((t: ToastReq) => void) | null = null;
let seq = 0;

export function showToast(text: string, opts: { undo?: () => void | Promise<unknown> } = {}) {
  push?.({ id: ++seq, text, undo: opts.undo });
}

/** Einmal in der App einbinden */
export function ToastHost() {
  const [t, setT] = useState<ToastReq | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    push = (next) => {
      window.clearTimeout(timer.current);
      setT(next);
      timer.current = window.setTimeout(() => setT((cur) => (cur?.id === next.id ? null : cur)), next.undo ? 6000 : 3000);
    };
    return () => {
      push = null;
      window.clearTimeout(timer.current);
    };
  }, []);
  if (!t) return null;
  return (
    <div className="undo-toast app-toast" role="status" aria-live="polite">
      <span>{t.text}</span>
      {t.undo ? (
        <button
          className="btn-link"
          onClick={() => {
            const u = t.undo!;
            setT(null);
            void u();
          }}
        >
          Rückgängig
        </button>
      ) : (
        <button className="btn-link" aria-label="OK, Hinweis schließen" onClick={() => setT(null)}>
          OK
        </button>
      )}
    </div>
  );
}
