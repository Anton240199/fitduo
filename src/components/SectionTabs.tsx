import { useState } from 'react';
import type { Tab } from '../lib/types';
import { readSection, readView, writeSection, writeView } from '../lib/deeplink';

export interface SectionItem<T extends string> {
  id: T;
  label: string;
  /** Zähler für Offenes (z. B. Einladungen) */
  badge?: number;
}

/**
 * Einheitliche Bereichsauswahl oben in jedem Tab (höchstens vier Bereiche)
 * bzw. als kleinere Ansichtsauswahl innerhalb eines Bereichs (variant="sub").
 */
export default function SectionTabs<T extends string>({
  items,
  active,
  onChange,
  label,
  variant = 'main',
}: {
  items: SectionItem<T>[];
  active: T;
  onChange: (id: T) => void;
  label: string;
  variant?: 'main' | 'sub';
}) {
  return (
    <div className={variant === 'sub' ? 'segmented sub-tabs' : 'segmented section-tabs'} role="tablist" aria-label={label}>
      {items.map((s) => (
        <button
          key={s.id}
          type="button"
          role="tab"
          aria-selected={active === s.id}
          className={active === s.id ? 'active' : ''}
          onClick={() => onChange(s.id)}
        >
          {s.label}
          {s.badge ? (
            <span className="dot-badge" aria-label={`${s.badge} offen`}>
              {s.badge}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

/** Bereich eines Tabs, gemerkt in localStorage (übersteht Tab-Wechsel und Neustart) */
export function useSection<T extends string>(tab: Tab, fallback: T): [T, (s: T) => void] {
  const [section, set] = useState<T>(() => readSection(tab, fallback));
  return [
    section,
    (s: T) => {
      set(s);
      writeSection(tab, s);
    },
  ];
}

/** Ansicht innerhalb eines Bereichs, ebenfalls gemerkt */
export function useView<T extends string>(key: string, allowed: readonly T[], fallback: T): [T, (v: T) => void] {
  const [view, set] = useState<T>(() => readView(key, allowed, fallback));
  return [
    view,
    (v: T) => {
      set(v);
      writeView(key, v);
    },
  ];
}
