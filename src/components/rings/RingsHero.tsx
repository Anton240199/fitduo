import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import RingGraphic, { type Tone } from './RingGraphic';
import { closedCount, isClosed, plannedCount, type Ring } from '../../lib/rings';
import { burst, celebrate } from '../../lib/confetti';
import { prefersReducedMotion } from '../../lib/habits';

// Hero oben auf "Heute": drei Ringe neben der Begrüßung, die Tagesziele als
// Legende mit "+", häufige Aktionen und darunter die kleinen Ringe als Chips.
// Belohnung: Glanz am Ringende, Häkchen-Pop und Funken beim Schließen; sind
// alle Ringe zu, einmal pro Tag ein Abschluss-Moment mit Streak-Flamme.

interface Props {
  userId: string;
  today: string;
  dateText: string;
  greeting: string;
  status: 'loading' | 'ready' | 'error';
  error?: string | null;
  onRetry: () => void;
  big: Ring[];
  chips: Ring[];
  streak: number;
  /** Häufige Aktionen direkt unter den Tageszielen */
  actions?: ReactNode;
  onOpen: (r: Ring) => void;
  onQuick: (r: Ring) => void;
}

interface Memory {
  date: string;
  progress: Record<string, number>;
  closed: string[];
  allShown: boolean;
}

const memKey = (userId: string) => `fitduo-ringe-${userId}`;
function readMemory(userId: string, today: string): Memory {
  try {
    const m = JSON.parse(localStorage.getItem(memKey(userId)) ?? 'null') as Memory | null;
    if (m && m.date === today && m.progress && Array.isArray(m.closed)) return m;
  } catch {
    /* kaputter Eintrag → neu anfangen */
  }
  return { date: today, progress: {}, closed: [], allShown: false };
}
function writeMemory(userId: string, m: Memory) {
  try {
    localStorage.setItem(memKey(userId), JSON.stringify(m));
  } catch {
    /* privater Modus: dann eben ohne Gedächtnis */
  }
}

const TONES: Tone[] = [1, 2, 3];

/** Antippen = onTap, lange drücken (oder Kontextmenü/Rechtsklick) = onLong */
export function useLongPress(onTap: () => void, onLong: () => void, ms = 480) {
  const timer = useRef<number | null>(null);
  const fired = useRef(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const clear = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
  };
  return {
    onPointerDown: (e: RPointerEvent) => {
      if (e.button !== 0) return;
      fired.current = false;
      start.current = { x: e.clientX, y: e.clientY };
      clear();
      timer.current = window.setTimeout(() => {
        fired.current = true;
        navigator.vibrate?.(12);
        onLong();
      }, ms);
    },
    onPointerMove: (e: RPointerEvent) => {
      if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    onClick: () => {
      if (fired.current) {
        fired.current = false;
        return;
      }
      onTap();
    },
    onContextMenu: (e: { preventDefault: () => void }) => {
      e.preventDefault();
      clear();
      if (!fired.current) onLong();
      fired.current = false;
    },
  };
}

export function RingsSkeleton() {
  return (
    <section className="rings-hero" aria-busy="true" aria-label="Ringe werden geladen">
      <div className="rings-stage">
        <RingGraphic rings={TONES.map((t) => ({ progress: 0, tone: t, muted: true }))} size={132} stroke={11} gap={3} className="skeleton-rings" />
        <div className="rings-center">
          <span className="skeleton-line short" />
          <span className="skeleton-line" />
        </div>
      </div>
      <div className="card rings-panel stack">
        <span className="skeleton-line" />
        <span className="skeleton-line short" />
        <span className="skeleton-line" />
      </div>
    </section>
  );
}

function ChipButton({ ring, onOpen, onQuick, pop }: { ring: Ring; onOpen: () => void; onQuick: () => void; pop: boolean }) {
  const press = useLongPress(onOpen, onQuick);
  const setup = ring.status === 'einrichten';
  return (
    <button
      className={`ring-chip${isClosed(ring.status) ? ' closed' : ''}${setup ? ' setup' : ''}`}
      {...press}
      title="Antippen: Details · Lange drücken: Schnelleingabe"
    >
      {setup ? (
        <span className="chip-plus" aria-hidden="true">+</span>
      ) : (
        <span className="chip-ring">
          <RingGraphic rings={[{ progress: ring.progress, tone: 'chip' }]} size={34} stroke={5} />
          {isClosed(ring.status) && <span className={`chip-check${pop ? ' pop' : ''}`} aria-hidden="true">✓</span>}
        </span>
      )}
      <span className="chip-text">
        <span className="chip-label"><span aria-hidden="true">{ring.emoji} </span>{ring.label}</span>
        {setup ? <span className="chip-value">{ring.text}</span> : <span className="chip-value tnum" aria-hidden="true">{ring.text}{ring.goalSource === 'vorschlag' ? ' · Startwert' : ''}</span>}
        {!setup && <span className="sr-only">, {ring.say}</span>}
      </span>
    </button>
  );
}

function LegendRow({ ring, tone, onOpen, onQuick, pop }: { ring: Ring; tone: Tone; onOpen: () => void; onQuick: () => void; pop: boolean }) {
  const press = useLongPress(onOpen, onQuick);
  const off = ring.status === 'nicht_geplant';
  return (
    <li className={`ring-legend tone-${tone}`}>
      <button className="legend-main" {...press}>
        <span className="legend-dot" aria-hidden="true" />
        <span className="legend-name">
          <span className="legend-label">{ring.label}</span>
          {ring.goalSource === 'vorschlag' && !off && <span className="legend-hint">Startwert, kein eigenes Ziel</span>}
        </span>
        <span className="legend-value tnum" aria-hidden="true">{ring.text}</span>
        <span className="sr-only">, {ring.say}</span>
        {isClosed(ring.status) && <span className={`legend-check${pop ? ' pop' : ''}`} aria-hidden="true">✓</span>}
      </button>
      <button className="legend-plus" onClick={onQuick} aria-label={`${ring.label}: Schnelleingabe`}>+</button>
    </li>
  );
}

export default function RingsHero(p: Props) {
  const { big, chips, userId, today } = p;
  const ready = p.status === 'ready';
  const mem = useMemo(() => readMemory(userId, today), [userId, today]);
  const [pops, setPops] = useState<Set<string>>(new Set());
  const [glints, setGlints] = useState<Set<string>>(new Set());
  const [finale, setFinale] = useState(false);
  const [shownStreak, setShownStreak] = useState(p.streak);
  const heroRef = useRef<HTMLElement | null>(null);

  const all = [...big, ...chips];
  const planned = plannedCount(big);
  const closed = closedCount(big);
  const allClosed = planned > 0 && closed === planned;
  const closedKey = all.filter((r) => isClosed(r.status)).map((r) => r.id).join(',');

  // Neu geschlossene Ringe feiern und den Stand merken (für die Animation beim nächsten Öffnen)
  useEffect(() => {
    if (!ready) return;
    const m = readMemory(userId, today);
    const fresh = all.filter((r) => isClosed(r.status) && !m.closed.includes(r.id)).map((r) => r.id);
    const next: Memory = {
      date: today,
      progress: Object.fromEntries(all.map((r) => [r.id, r.progress])),
      // Wieder geöffnete Ringe (Rückgängig) dürfen später erneut gefeiert werden
      closed: all.filter((r) => isClosed(r.status)).map((r) => r.id),
      allShown: m.allShown,
    };
    if (fresh.length) {
      setPops(new Set(fresh));
      setGlints(new Set(fresh));
      navigator.vibrate?.(20);
      if (!prefersReducedMotion()) {
        const el = heroRef.current?.querySelector('.rings-stage .ring-svg');
        const box = el?.getBoundingClientRect();
        if (box) burst(box.left + box.width / 2, box.top + box.height / 2, 16, 0.9);
      }
      window.setTimeout(() => setGlints(new Set()), 1200);
      window.setTimeout(() => setPops(new Set()), 900);
    }
    if (allClosed && !m.allShown) {
      next.allShown = true;
      setFinale(true);
      if (!prefersReducedMotion()) window.setTimeout(celebrate, 350);
    }
    writeMemory(userId, next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, closedKey, allClosed, userId, today, big.map((r) => r.progress.toFixed(3)).join()]);

  // Streak-Flamme zählt beim Abschluss-Moment hoch
  useEffect(() => {
    if (!finale) return setShownStreak(p.streak);
    if (prefersReducedMotion() || p.streak <= 1) return setShownStreak(p.streak);
    let n = Math.max(0, p.streak - 5);
    setShownStreak(n);
    const id = window.setInterval(() => {
      n++;
      setShownStreak(n);
      if (n >= p.streak) window.clearInterval(id);
    }, 110);
    return () => window.clearInterval(id);
  }, [finale, p.streak]);

  if (p.status === 'loading') return <RingsSkeleton />;
  if (p.status === 'error')
    return (
      <section className="card rings-hero stack" role="alert">
        <div className="card-title">Ringe konnten nicht geladen werden</div>
        <p className="muted small">{p.error ?? 'Bitte prüfe die Verbindung.'}</p>
        <button className="btn secondary" onClick={p.onRetry}>Erneut versuchen</button>
      </section>
    );

  const summary = planned === 0 ? 'Heute ist nichts geplant' : `${closed} von ${planned} ${planned === 1 ? 'Ring' : 'Ringen'} geschlossen`;
  return (
    <section ref={heroRef} className={`rings-hero${allClosed ? ' all-closed' : ''}`} aria-label="Dein Tag in Ringen">
      <div className="rings-stage">
        <RingGraphic
          rings={big.map((r, i) => ({ progress: r.progress, tone: TONES[i], glint: glints.has(r.id), muted: r.status === 'nicht_geplant' }))}
          size={132}
          stroke={11}
          gap={3}
          from={big.map((r) => mem.progress[r.id] ?? 0)}
        />
        <div className="rings-center">
          <span className="rings-date">{p.dateText}</span>
          <h1 className="rings-greeting">{p.greeting}</h1>
          <span className="rings-summary tnum" role="status">{summary}</span>
        </div>
      </div>

      {finale && (
        <div className="rings-finale" role="status">
          <span className="finale-flame" aria-hidden="true">🔥</span>
          <div>
            <div className="finale-title">Alle Ringe geschlossen!</div>
            <div className="muted small tnum">{shownStreak === 1 ? '1 Tag in Folge' : `${shownStreak} Tage in Folge`}</div>
          </div>
          <button className="btn-link" onClick={() => setFinale(false)}>Weiter</button>
        </div>
      )}

      <div className="card rings-panel">
      <ul className="rings-legend plain">
        {big.map((r, i) => (
          <LegendRow key={r.id} ring={r} tone={TONES[i]} pop={pops.has(r.id)} onOpen={() => p.onOpen(r)} onQuick={() => p.onQuick(r)} />
        ))}
      </ul>
      </div>

      {p.actions}

      {chips.length > 0 && (
        <div className="ring-chips">
          {chips.map((r) => (
            <ChipButton key={r.id} ring={r} pop={pops.has(r.id)} onOpen={() => p.onOpen(r)} onQuick={() => p.onQuick(r)} />
          ))}
        </div>
      )}
    </section>
  );
}
