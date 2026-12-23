import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import RingGraphic, { type Tone } from './RingGraphic';
import { closedCount, isClosed, plannedCount, type Ring } from '../../lib/rings';
import { burst, celebrate } from '../../lib/confetti';
import { prefersReducedMotion } from '../../lib/habits';
import { Glyph } from '../Icon';

// Hero oben auf "Heute": Begrüßung, darunter ein Board mit den vier großen
// Ringen (Bewegung, Training, Ernährung, Trinken), dem Tagesstand und je einer
// Kachel pro Ziel mit "+". Danach häufige Aktionen und die kleinen Ringe.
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

const TONES: Tone[] = [1, 2, 3, 4];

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
      <div className="hero-head">
        <span className="skeleton-line short" />
        <span className="skeleton-line" />
      </div>
      <div className="card ring-board">
        <div className="rings-stage">
          <div className="board-rings">
            <RingGraphic rings={TONES.map((t) => ({ progress: 0, tone: t, muted: true }))} size={144} stroke={11} gap={2.5} className="skeleton-rings" />
          </div>
          <div className="board-side">
            <span className="skeleton-line" />
            <span className="skeleton-line short" />
          </div>
        </div>
        <div className="goal-tiles">
          {TONES.map((t) => <span key={t} className="skel-block tile-skel" />)}
        </div>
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
        <span className="chip-label"><span aria-hidden="true"><Glyph e={ring.emoji} /> </span>{ring.label}</span>
        {setup ? <span className="chip-value">{ring.text}</span> : <span className="chip-value tnum" aria-hidden="true">{ring.text}{ring.goalSource === 'vorschlag' ? ' · Startwert' : ''}</span>}
        {!setup && <span className="sr-only">, {ring.say}</span>}
      </span>
    </button>
  );
}

/** Ein Tagesziel als Kachel: Name, Stand, Fortschrittsbalken und „+“ */
function GoalTile({ ring, tone, onOpen, onQuick, pop }: { ring: Ring; tone: Tone; onOpen: () => void; onQuick: () => void; pop: boolean }) {
  const press = useLongPress(onOpen, onQuick);
  const off = ring.status === 'nicht_geplant' || ring.status === 'einrichten';
  const closed = isClosed(ring.status);
  return (
    <li className={`goal-tile tone-${tone}${closed ? ' closed' : ''}${off ? ' off' : ''}`}>
      <button className="tile-main" {...press}>
        <span className="tile-head">
          <span className="legend-dot" aria-hidden="true" />
          <span className="tile-label">{ring.label}</span>
        </span>
        <span className="tile-value tnum" aria-hidden="true">
          {ring.text}
          {closed && <span className={`legend-check${pop ? ' pop' : ''}`}> ✓</span>}
        </span>
        <span className="tile-bar" aria-hidden="true">
          <span style={{ width: `${off ? 0 : Math.min(100, Math.round(ring.progress * 100))}%` }} />
        </span>
        {ring.goalSource === 'vorschlag' && !off && <span className="legend-hint" aria-hidden="true">Startwert</span>}
        <span className="sr-only">, {ring.say}</span>
      </button>
      <button className="tile-plus" onClick={onQuick} aria-label={`${ring.label}: Schnelleingabe`}>+</button>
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

  // Eingerichtete kleine Ringe als Kacheln, der Rest als eine ruhige Zeile
  const activeChips = chips.filter((r) => r.status !== 'einrichten');
  const setupChips = chips.filter((r) => r.status === 'einrichten');
  const summary = planned === 0 ? 'Heute ist nichts geplant' : `${closed} von ${planned} ${planned === 1 ? 'Ring' : 'Ringen'} geschlossen`;
  const streakText = p.streak > 0 ? `${p.streak} ${p.streak === 1 ? 'Tag' : 'Tage'} in Folge` : 'Schließe alle Ringe, dann startet dein Streak.';
  return (
    <section ref={heroRef} className={`rings-hero${allClosed ? ' all-closed' : ''}`} aria-label="Dein Tag in Ringen">
      <div className="hero-head">
        <span className="rings-date">{p.dateText}</span>
        <h1 className="rings-greeting" data-compact="Heute">{p.greeting}</h1>
      </div>

      <div className="card ring-board">
        <div className="rings-stage">
          <div className="board-rings">
            <RingGraphic
              rings={big.map((r, i) => ({ progress: r.progress, tone: TONES[i], glint: glints.has(r.id), muted: r.status === 'nicht_geplant' || r.status === 'einrichten' }))}
              size={144}
              stroke={11}
              gap={2.5}
              from={big.map((r) => mem.progress[r.id] ?? 0)}
            />
            {planned > 0 && (
              <span className="board-count tnum" aria-hidden="true">
                {closed}<small>/{planned}</small>
              </span>
            )}
          </div>
          <div className="board-side">
            <span className="rings-summary tnum" role="status">{summary}</span>
            <span className={`board-streak tnum${p.streak > 0 ? ' on' : ''}`}>
              {p.streak > 0 && <span aria-hidden="true"><Glyph e="🔥" /> </span>}
              {streakText}
            </span>
          </div>
        </div>

        <ul className="goal-tiles plain">
          {big.map((r, i) => (
            <GoalTile key={r.id} ring={r} tone={TONES[i]} pop={pops.has(r.id)} onOpen={() => p.onOpen(r)} onQuick={() => p.onQuick(r)} />
          ))}
        </ul>
      </div>

      {finale && (
        <div className="rings-finale" role="status">
          <span className="finale-flame" aria-hidden="true"><Glyph e="🔥" /></span>
          <div>
            <div className="finale-title">Alle Ringe geschlossen!</div>
            <div className="muted small tnum">{shownStreak === 1 ? '1 Tag in Folge' : `${shownStreak} Tage in Folge`}</div>
          </div>
          <button className="btn-link" onClick={() => setFinale(false)}>Weiter</button>
        </div>
      )}

      {p.actions}

      {activeChips.length > 0 && (
        <div className="ring-chips">
          {activeChips.map((r) => (
            <ChipButton key={r.id} ring={r} pop={pops.has(r.id)} onOpen={() => p.onOpen(r)} onQuick={() => p.onQuick(r)} />
          ))}
        </div>
      )}
      {setupChips.length > 0 && (
        <div className="ring-setup" role="group" aria-label="Noch nicht eingerichtet">
          <span className="ring-setup-label">Noch einrichten:</span>
          {setupChips.map((r) => (
            <button key={r.id} className="ring-setup-btn" onClick={() => p.onOpen(r)} aria-label={`${r.label} einrichten`}>
              <Glyph e={r.emoji} /> {r.label}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
