import type { ReactNode } from 'react';

/**
 * Leerer Bereich: was hier erscheint, sobald es Daten gibt, und genau ein
 * klarer nächster Schritt (optional ein zweiter, zurückhaltender Weg).
 */
export default function EmptyState({
  emoji,
  title,
  children,
  action,
  second,
}: {
  emoji: string;
  title: string;
  children: ReactNode;
  action?: { label: string; onClick: () => void };
  second?: { label: string; onClick: () => void };
}) {
  return (
    <div className="card stack empty-state">
      <div className="empty-emoji" aria-hidden="true">{emoji}</div>
      <div className="card-title">{title}</div>
      <p className="muted">{children}</p>
      {action && <button type="button" className="btn" onClick={action.onClick}>{action.label}</button>}
      {second && <button type="button" className="btn-link" onClick={second.onClick}>{second.label}</button>}
    </div>
  );
}
