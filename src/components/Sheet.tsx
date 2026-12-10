import { useEffect, type ReactNode } from 'react';

interface Props {
  title: string;
  onClose: () => void;
  busy?: boolean;
  children: ReactNode;
  /** Zusätzlicher Knopf rechts neben "Schließen" (z. B. "Bearbeiten") */
  action?: ReactNode;
}

/** Bottom Sheet mit gesperrtem Hintergrund-Scrollen und Schließen per Escape. */
export default function Sheet({ title, onClose, busy, children, action }: Props) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [busy, onClose]);

  return (
    <div className="sheet-backdrop" onClick={() => !busy && onClose()}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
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
