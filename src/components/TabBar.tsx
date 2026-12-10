import type { ReactNode } from 'react';
import type { Tab } from '../lib/types';

const icon = (path: ReactNode) => (
  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {path}
  </svg>
);

const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  {
    id: 'heute',
    label: 'Heute',
    icon: icon(<><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /></>),
  },
  {
    id: 'training',
    label: 'Training',
    icon: icon(<><path d="M6 7v10M18 7v10M3 9.5v5M21 9.5v5M6 12h12" /></>),
  },
  {
    id: 'fortschritt',
    label: 'Fortschritt',
    icon: icon(<><path d="M3 20h18" /><path d="M5 16l5-5 4 3 6-7" /></>),
  },
  {
    id: 'wir',
    label: 'Wir',
    icon: icon(<><circle cx="9" cy="8" r="3.5" /><circle cx="16.5" cy="9.5" r="2.8" /><path d="M2.5 20c1-3.6 3.6-5.5 6.5-5.5s5.5 1.9 6.5 5.5" /><path d="M15 14.6c3 .1 5.3 1.9 6.3 5.4" /></>),
  },
  {
    id: 'profil',
    label: 'Profil',
    icon: icon(<><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>),
  },
];

export default function TabBar({ active, onChange }: { active: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav className="tabbar">
      {TABS.map((t) => (
        <button
          key={t.id}
          className={t.id === active ? 'tab active' : 'tab'}
          onClick={() => {
            onChange(t.id);
            window.scrollTo(0, 0);
          }}
          aria-current={t.id === active ? 'page' : undefined}
        >
          {t.icon}
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}
