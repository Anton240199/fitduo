import { useEffect, useMemo, useRef, useState } from 'react';
import Sheet from '../Sheet';
import { formatDateB, prefersReducedMotion } from '../../lib/habits';
import {
  DRINKS,
  QUICK_AMOUNTS,
  dayTotals,
  drinkOf,
  formatMl,
  lastDays,
  lastEntry,
  monthStats,
  weekStats,
  type Drink,
  type WaterLog,
} from '../../lib/water';
import { formatTime } from '../../lib/format';
import { burst } from '../../lib/confetti';
import type { Health } from '../../lib/useHealth';
import { goalRangeText, parseGoal } from '../../lib/goals';
import { Glyph } from '../Icon';

interface Props {
  health: Health;
  goal: number;
  onGoal: (ml: number) => Promise<string | null>;
  /** Eigene Schnellmengen (Einrichtung) */
  quick?: number[];
  /** false = noch kein eigenes Trinkziel, gerechnet wird mit dem Startwert */
  ownGoal?: boolean;
}

/** Animiertes Glas: Füllhöhe folgt dem Anteil am Tagesziel */
function Glass({ pct, full }: { pct: number; full: boolean }) {
  const h = Math.round(Math.min(1, pct) * 100);
  return (
    <svg className={`glass${full ? ' full' : ''}`} viewBox="0 0 60 80" aria-hidden="true">
      <defs>
        <clipPath id="glass-clip">
          <path d="M8 6 L52 6 L46 74 Q45 77 42 77 L18 77 Q15 77 14 74 Z" />
        </clipPath>
      </defs>
      <g clipPath="url(#glass-clip)">
        <g className="glass-level" style={{ transform: `translateY(${77 - (71 * h) / 100}px)` }}>
          <rect className="glass-water" x="0" y="0" width="60" height="80" />
          <path className="glass-wave" d="M0 0 Q7.5 -3 15 0 T30 0 T45 0 T60 0 T75 0 T90 0 V6 H0 Z" />
        </g>
      </g>
      <path className="glass-outline" d="M8 6 L52 6 L46 74 Q45 77 42 77 L18 77 Q15 77 14 74 Z" />
    </svg>
  );
}

export function WaterWidget({ health, goal, onGoal, quick = QUICK_AMOUNTS, ownGoal = true }: Props) {
  const [custom, setCustom] = useState('');
  const [drink, setDrink] = useState<Drink>('wasser');
  const [showDrinks, setShowDrinks] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [justFull, setJustFull] = useState(false);
  const glassRef = useRef<HTMLDivElement>(null);
  const today = health.today;
  const totals = useMemo(() => dayTotals(health.data.water), [health.data.water]);
  const total = totals.get(today) ?? 0;
  const last = lastEntry(health.data.water, today);
  const prevTotal = useRef(total);

  // Ziel gerade erreicht → kurze Animation (einmal pro Tag)
  useEffect(() => {
    const before = prevTotal.current;
    prevTotal.current = total;
    if (before < goal && total >= goal) {
      const key = `fitduo-water-goal-${today}`;
      try {
        if (localStorage.getItem(key)) return;
        localStorage.setItem(key, '1');
      } catch {
        /* egal */
      }
      setJustFull(true);
      const r = glassRef.current?.getBoundingClientRect();
      if (r && !prefersReducedMotion()) burst(r.left + r.width / 2, r.top + r.height / 3, 30, 1.1);
      const t = window.setTimeout(() => setJustFull(false), 1400);
      return () => window.clearTimeout(t);
    }
  }, [total, goal, today]);

  async function addCustom() {
    const n = Math.round(Number(custom.replace(',', '.')));
    if (!Number.isFinite(n) || n < 10 || n > 3000) return health.setError('Bitte eine Menge zwischen 10 und 3000\u00a0ml eingeben.');
    setCustom('');
    await health.addWater(n, drink);
  }

  const pct = goal ? total / goal : 0;
  return (
    <section className={`card stack water${justFull ? ' celebrate' : ''}`} aria-label="Wasser">
      <div className="card-head">
        <div className="card-title"><Glyph e="💧" /> Wasser</div>
        <button className="btn-link" onClick={() => setSheet(true)}>Übersicht</button>
      </div>
      <div className="water-main">
        <div ref={glassRef} className="glass-wrap">
          <Glass pct={pct} full={total >= goal} />
        </div>
        <div className="water-text" aria-live="polite">
          <div className="water-total">{formatMl(total)}</div>
          <div className="muted small">von {formatMl(goal)} · {Math.min(100, Math.round(pct * 100))}&nbsp;%</div>
          {!ownGoal && <div className="start-hint">Startwert, noch kein eigenes Ziel</div>}
          {total >= goal && <div className="success small">{ownGoal ? <>Trinkziel erreicht <Glyph e="🎉" /></> : 'Startwert erreicht'}</div>}
        </div>
      </div>
      <div className="quick-row">
        {quick.map((ml) => (
          <button key={ml} className="chip" onClick={() => health.addWater(ml, drink)}>+{ml}&nbsp;ml</button>
        ))}
        <input
          className="chip-input"
          inputMode="numeric"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addCustom()}
          placeholder="ml"
          aria-label="Eigene Menge in ml"
        />
        <button className="chip add-chip" onClick={addCustom} disabled={!custom.trim()} aria-label="Eigene Menge hinzufügen">+</button>
      </div>
      <div className="row actions water-foot">
        <button className="btn-link" onClick={() => setShowDrinks((s) => !s)}>
          <Glyph e={drinkOf(drink).emoji} /> {drinkOf(drink).label} ▾
        </button>
        {last && (
          <button className="btn-link" onClick={() => health.removeWater(last.id)}>
            ↶ {formatMl(last.amount_ml)} rückgängig
          </button>
        )}
      </div>
      {showDrinks && (
        <div className="chips">
          {DRINKS.map((d) => (
            <button key={d.id} className={`chip${drink === d.id ? ' active' : ''}`} onClick={() => { setDrink(d.id); setShowDrinks(false); }}>
              <Glyph e={d.emoji} /> {d.label}
            </button>
          ))}
        </div>
      )}
      {sheet && <WaterSheet health={health} goal={goal} onGoal={onGoal} quick={quick} onClose={() => setSheet(false)} />}
    </section>
  );
}

function WaterSheet({ health, goal, onGoal, onClose, quick = QUICK_AMOUNTS }: Props & { onClose: () => void }) {
  const [date, setDate] = useState(health.today);
  const [goalInput, setGoalInput] = useState(String(goal));
  const [goalMsg, setGoalMsg] = useState<string | null>(null);
  const [editing, setEditing] = useState<WaterLog | null>(null);
  const totals = useMemo(() => dayTotals(health.data.water), [health.data.water]);
  const week = weekStats(totals, goal, health.today);
  const month = monthStats(totals, goal, health.today);
  const days = lastDays(totals, health.today, 7);
  const max = Math.max(goal, ...days.map((d) => d.ml));
  const entries = health.data.water.filter((w) => w.date === date).sort((a, b) => b.created_at.localeCompare(a.created_at));

  async function saveGoal() {
    const n = parseGoal('wasser', goalInput);
    if (n === null) return setGoalMsg(goalRangeText('wasser'));
    const err = await onGoal(n);
    setGoalMsg(err ?? 'Trinkziel gespeichert.');
  }

  return (
    <Sheet title="Wasser" onClose={onClose}>
      <div className="stats">
        <div className="stat">
          <div className="stat-value">{week.goalDays}<span className="stat-of"> / {week.days}</span></div>
          <div className="stat-label">Zieltage diese Woche</div>
        </div>
        <div className="stat">
          <div className="stat-value">{month.goalDays}<span className="stat-of"> / {month.days}</span></div>
          <div className="stat-label">Zieltage diesen Monat</div>
        </div>
        <div className="stat">
          <div className="stat-value small-value">{week.trackedDays ? formatMl(week.avg) : '–'}</div>
          <div className="stat-label">Ø pro Tag (Woche)</div>
        </div>
        <div className="stat">
          <div className="stat-value small-value">{month.trackedDays ? formatMl(month.avg) : '–'}</div>
          <div className="stat-label">Ø pro Tag (Monat)</div>
        </div>
      </div>
      <p className="muted small">Der Durchschnitt zählt nur Tage, an denen du etwas eingetragen hast.</p>

      <div className="bars" role="img" aria-label="Wasser der letzten 7 Tage">
        {days.map((d) => (
          <button key={d.date} className={`bar-col${d.date === date ? ' active' : ''}`} onClick={() => setDate(d.date)} aria-label={`${formatDateB(d.date)}: ${formatMl(d.ml)}`}>
            <span className="bar-track">
              <span className={`bar-fill${d.ml >= goal ? ' goal' : ''}`} style={{ height: `${max ? (d.ml / max) * 100 : 0}%` }} />
              <span className="bar-goal" style={{ bottom: `${(goal / max) * 100}%` }} />
            </span>
            <span className="bar-label">{formatDateB(d.date, { weekday: 'narrow' })}</span>
          </button>
        ))}
      </div>

      <div className="card-head">
        <div className="label">Einträge {date === health.today ? 'heute' : formatDateB(date, { weekday: 'short', day: 'numeric', month: 'short' })}</div>
        <input type="date" className="date-mini" value={date} max={health.today} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Tag wählen" />
      </div>
      {entries.length === 0 ? (
        <p className="muted small">Keine Einträge an diesem Tag.</p>
      ) : (
        <ul className="entry-list">
          {entries.map((w) => (
            <li key={w.id}>
              <button className="entry-btn row-between" onClick={() => setEditing(w)}>
                <span><Glyph e={drinkOf(w.drink).emoji} /> {formatMl(w.amount_ml)} {drinkOf(w.drink).label}</span>
                <span className="muted small">{formatTime(w.created_at)}{w.routine_step_id ? ' · Routine' : ''}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {date !== health.today && (
        <div className="quick-row">
          {quick.map((ml) => (
            <button key={ml} className="chip" onClick={() => health.addWater(ml, 'wasser', date)}>+{ml}&nbsp;ml nachtragen</button>
          ))}
        </div>
      )}

      <div className="row align-end">
        <label>
          Trinkziel pro Tag (ml)
          <input inputMode="numeric" value={goalInput} onChange={(e) => setGoalInput(e.target.value)} />
        </label>
        <button className="btn secondary small" onClick={saveGoal}>Ziel speichern</button>
      </div>
      {goalMsg && <p className="muted small" role="status">{goalMsg}</p>}
      {health.error && <p className="error small">{health.error}</p>}

      {editing && <WaterEdit health={health} log={editing} onClose={() => setEditing(null)} />}
    </Sheet>
  );
}

function WaterEdit({ health, log, onClose }: { health: Health; log: WaterLog; onClose: () => void }) {
  const [amount, setAmount] = useState(String(log.amount_ml));
  const [drink, setDrink] = useState<Drink>(log.drink);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const n = Math.round(Number(amount));
    if (!Number.isFinite(n) || n < 10 || n > 3000) return setError('Bitte 10 bis 3000\u00a0ml.');
    await health.updateWater(log.id, { amount_ml: n, drink });
    onClose();
  }

  return (
    <Sheet title="Eintrag bearbeiten" onClose={onClose}>
      <label>
        Menge (ml)
        <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </label>
      <div className="chips">
        {DRINKS.map((d) => (
          <button key={d.id} className={`chip${drink === d.id ? ' active' : ''}`} onClick={() => setDrink(d.id)}><Glyph e={d.emoji} /> {d.label}</button>
        ))}
      </div>
      {log.routine_step_id && <p className="muted small">Dieser Eintrag stammt aus einer Routine. Löschst du ihn, ist der Routinen-Schritt wieder offen.</p>}
      {error && <p className="error">{error}</p>}
      <button className="btn" onClick={save}>Speichern</button>
      <button className="btn danger" onClick={async () => { await health.removeWater(log.id); onClose(); }}>Eintrag löschen</button>
    </Sheet>
  );
}
