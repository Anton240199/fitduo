// Bausteine des Einrichtungsassistenten: Vorschlagskarte, Stepper, Auswahlkarten.
import { useEffect, useId, useRef, type ReactNode } from 'react';
import type { Profile } from '../../lib/types';
import type { SetupState, SetupStepId } from '../../lib/setup';
import { Glyph } from '../Icon';

/** Ergebnis eines Schritts beim Speichern */
export type StepResult = 'erledigt' | 'unvollstaendig' | 'uebersprungen';

export interface StepProps {
  profile: Profile;
  partner: Profile | null;
  userId: string;
  state: SetupState;
  /** Profilfelder speichern; wirft bei Fehler */
  updateProfile: (patch: Partial<Profile>) => Promise<Profile>;
  /** Speichern-Funktion des Schritts anmelden (wird bei Weiter/Zurück/Später aufgerufen) */
  register: (save: () => Promise<StepResult>) => void;
  goTo: (id: SetupStepId) => void;
  /** Letztes Gewicht aus dem Verlauf (kg) */
  weight: number | null;
  onWeight: (kg: number) => void;
}

/** Meldet die aktuelle Speichern-Funktion nach jedem Rendern an */
export function useRegister(register: StepProps['register'], save: () => Promise<StepResult>) {
  const ref = useRef(save);
  useEffect(() => {
    ref.current = save;
  });
  useEffect(() => {
    register(() => ref.current());
  }, [register]);
}

/** Vorschlag mit Begründung – ein Tipp übernimmt ihn */
export function SuggestCard({
  label,
  value,
  why,
  applied,
  onApply,
  children,
}: {
  label: string;
  value: string;
  why: string;
  applied: boolean;
  onApply: () => void;
  children?: ReactNode;
}) {
  return (
    <div className={applied ? 'suggest applied' : 'suggest'}>
      <div className="suggest-head">
        <div>
          <div className="suggest-label">{label}</div>
          <div className="suggest-value">{value}</div>
        </div>
        <button type="button" className={applied ? 'btn small secondary' : 'btn small'} onClick={onApply} aria-pressed={applied}>
          {applied ? '✓ Übernommen' : 'Übernehmen'}
          <span className="sr-only">: {label} {value}</span>
        </button>
      </div>
      <p className="suggest-why">{why}</p>
      {children}
      <p className="suggest-note">Richtwert zur Orientierung, keine medizinische Empfehlung.</p>
    </div>
  );
}

/** Zahlenfeld mit großen −/+ Knöpfen */
export function Stepper({
  label,
  unit,
  value,
  onChange,
  step,
  min,
  max,
  placeholder,
  decimal,
}: {
  label: string;
  unit: string;
  value: string;
  onChange: (v: string) => void;
  step: number;
  min: number;
  max: number;
  placeholder?: string;
  decimal?: boolean;
}) {
  const id = useId();
  const n = Number(value.replace(',', '.'));
  const bump = (dir: 1 | -1) => {
    const base = Number.isFinite(n) && value.trim() !== '' ? n : dir > 0 ? min - step : max + step;
    const next = Math.min(max, Math.max(min, Math.round((base + dir * step) / step) * step));
    onChange(decimal ? String(next).replace('.', ',') : String(Math.round(next)));
  };
  return (
    <div className="setup-field">
      <label htmlFor={id}>{label}</label>
      <div className="setup-stepper">
        <button type="button" className="icon-btn" onClick={() => bump(-1)} aria-label={`${label}: weniger`}>−</button>
        <div className="setup-stepper-input">
          <input id={id} inputMode={decimal ? 'decimal' : 'numeric'} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
          <span aria-hidden="true">{unit}</span>
        </div>
        <button type="button" className="icon-btn" onClick={() => bump(1)} aria-label={`${label}: mehr`}>+</button>
      </div>
    </div>
  );
}

/** Große Auswahlkarten (eine Auswahl) */
export function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
  columns = 2,
}: {
  label: string;
  options: { value: T; label: string; emoji?: string; hint?: string }[];
  value: T | '' | null | undefined;
  onChange: (v: T) => void;
  columns?: 1 | 2;
}) {
  return (
    <div className="setup-field" role="group" aria-label={label}>
      <div className="label">{label}</div>
      <div className={columns === 1 ? 'choice-grid one' : 'choice-grid'}>
        {options.map((o) => (
          <button type="button" key={o.value} className={value === o.value ? 'choice active' : 'choice'} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
            {o.emoji && <span className="choice-emoji" aria-hidden="true"><Glyph e={o.emoji} /></span>}
            <span className="choice-label">{o.label}</span>
            {o.hint && <span className="choice-hint">{o.hint}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Chips (Mehrfach- oder Einfachauswahl) */
export function ChipPick<T extends string | number>({
  label,
  options,
  selected,
  onToggle,
  sr,
}: {
  label: string;
  options: { value: T; label: string }[];
  selected: T[];
  onToggle: (v: T) => void;
  /** Ausführlicher Name für Screenreader */
  sr?: (v: T) => string;
}) {
  return (
    <div className="setup-field" role="group" aria-label={label}>
      <div className="label">{label}</div>
      <div className="chips">
        {options.map((o) => (
          <button
            type="button"
            key={String(o.value)}
            className={selected.includes(o.value) ? 'chip active' : 'chip'}
            aria-pressed={selected.includes(o.value)}
            aria-label={sr?.(o.value)}
            onClick={() => onToggle(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function StepSkeleton() {
  return (
    <div className="card stack" role="status" aria-busy="true" aria-label="Lädt">
      <span className="skeleton-line" />
      <span className="skeleton-line short" />
      <span className="skeleton-line" />
    </div>
  );
}

export function StepError({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div className="card stack" role="alert">
      <p className="error">{text}</p>
      <button type="button" className="btn secondary" onClick={onRetry}>Erneut versuchen</button>
    </div>
  );
}

/** Ganze Zahl aus Eingabe (leer/ungültig → null) */
export function intOf(s: string): number | null {
  const n = Number(s.trim().replace(/\./g, '').replace(',', '.'));
  return s.trim() && Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}
export function decOf(s: string): number | null {
  const n = Number(s.trim().replace(',', '.'));
  return s.trim() && Number.isFinite(n) && n > 0 ? n : null;
}
export const toInput = (v: number | string | null | undefined) => (v === null || v === undefined || v === '' ? '' : String(v).replace('.', ','));
