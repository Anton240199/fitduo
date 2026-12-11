import { useEffect, useState } from 'react';
import Sheet from './Sheet';

// Einheitliche Rückfrage im App-Design statt des grauen Browser-confirm().
// Aufruf: if (!(await confirmDialog('Foto löschen?', { confirmLabel: 'Löschen' }))) return;

interface Options {
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Rot hervorheben (Löschen, Verwerfen) – Standard: ja */
  danger?: boolean;
}
interface Request extends Options {
  message: string;
  resolve: (ok: boolean) => void;
}

let show: ((r: Request) => void) | null = null;

export function confirmDialog(message: string, opts: Options = {}): Promise<boolean> {
  // Ohne eingebundenen Host (z. B. in Tests) auf das Browser-Fenster zurückfallen
  if (!show) return Promise.resolve(window.confirm(message));
  return new Promise((resolve) => show!({ message, ...opts, resolve }));
}

/** Einmal in der App einbinden */
export function ConfirmHost() {
  const [req, setReq] = useState<Request | null>(null);
  useEffect(() => {
    show = (r) =>
      setReq((prev) => {
        prev?.resolve(false);
        return r;
      });
    return () => {
      show = null;
    };
  }, []);
  if (!req) return null;
  const done = (ok: boolean) => {
    req.resolve(ok);
    setReq(null);
  };
  return (
    <Sheet title={req.title ?? 'Bist du sicher?'} onClose={() => done(false)}>
      <p>{req.message}</p>
      <div className="confirm-actions">
        <button className="btn secondary" onClick={() => done(false)}>{req.cancelLabel ?? 'Abbrechen'}</button>
        <button className={req.danger === false ? 'btn' : 'btn danger'} onClick={() => done(true)}>{req.confirmLabel ?? 'Löschen'}</button>
      </div>
    </Sheet>
  );
}
