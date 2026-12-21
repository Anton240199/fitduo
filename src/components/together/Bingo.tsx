import { useCallback, useEffect, useMemo, useState } from 'react';
import Sheet from '../Sheet';
import { errorText, supabase } from '../../lib/supabase';
import { celebrate } from '../../lib/confetti';
import { berlinToday, formatDateB, isMissingTable } from '../../lib/habits';
import {
  BINGO_SOURCE_LABELS,
  bingoFull,
  bingoLines,
  bingoValue,
  defaultBingoCells,
  formatAmount,
  monthEnd,
  monthStart,
  validBingoCells,
  type BingoCell,
  type BingoSource,
  type SourceData,
} from '../../lib/together';
import { MISSING_009, firstTime, loadSourceData } from '../../lib/useTogether';
import type { Profile } from '../../lib/types';
import { Glyph } from '../Icon';

interface Card {
  id: string;
  user_id: string;
  month: string;
  mode: 'persoenlich' | 'gemeinsam';
  cells: BingoCell[];
}
interface Mark {
  card_id: string;
  cell: number;
  user_id: string;
}

/** Obergrenzen für eigene Aufgaben – moderat, keine Extremziele */
const MAX_TARGET: Record<BingoSource, number> = {
  workouts: 40,
  km: 300,
  schritte: 600000,
  gerichte: 60,
  spaziergaenge: 40,
  gewohnheiten: 200,
  schritt_tage: 31,
  wasser_tage: 31,
};

interface Props {
  userId: string;
  partner: Profile;
}

// Große Zahlen (Schritte) kompakt, damit sie ins kleine Feld passen: 19.000 → 19k
function short(n: number, source: string): string {
  return n >= 10000 ? `${Math.round(n / 1000)}k` : formatAmount(n, source);
}

export default function Bingo({ userId, partner }: Props) {
  const today = berlinToday();
  const month = monthStart(today);
  const [mode, setMode] = useState<'persoenlich' | 'gemeinsam'>('gemeinsam');
  const [cards, setCards] = useState<Card[] | null>(null);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [data, setData] = useState<SourceData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [editCell, setEditCell] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [flash, setFlash] = useState<Set<number>>(new Set());

  const load = useCallback(async () => {
    const from = monthStart(addMonths(today, -5));
    // Haken nur für die geladenen Karten (innerer Join), nicht für alle Monate
    const [c, m] = await Promise.all([
      supabase.from('bingo_cards').select('*').gte('month', from).order('month', { ascending: false }),
      supabase.from('bingo_marks').select('card_id, cell, user_id, bingo_cards!inner(month)').gte('bingo_cards.month', from),
    ]);
    if (c.error) {
      setMissing(isMissingTable(c.error.code));
      return setError(errorText(c.error));
    }
    setCards((c.data as Card[]).filter((x) => validBingoCells(x.cells)));
    setMarks(m.error ? [] : (m.data as unknown as Mark[]));
    const res = await loadSourceData(from, today);
    if (res.error) return setError(res.error);
    setData(res.data);
  }, [today]);

  useEffect(() => {
    load();
  }, [load]);

  const visible = (c: Card) => c.mode === 'gemeinsam' || c.user_id === userId;
  const card = (cards ?? []).find((c) => c.month === month && c.mode === mode && visible(c));
  const people = (c: Card) => (c.mode === 'gemeinsam' ? [userId, partner.id] : [c.user_id]);

  const cellState = useCallback(
    (c: Card) => {
      const end = monthEnd(c.month);
      return c.cells.map((cell, i) => {
        if (cell.kind === 'manual') {
          const mk = marks.find((m) => m.card_id === c.id && m.cell === i);
          return { done: !!mk, value: null as number | null, by: mk?.user_id ?? null };
        }
        const v = data ? bingoValue(cell.source!, data, people(c), c.month, end) : 0;
        return { done: v >= (cell.target ?? 1), value: v, by: null };
      });
    },
    // people hängt nur von userId/partner ab
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [marks, data, userId, partner.id],
  );

  const state = useMemo(() => (card && data ? cellState(card) : null), [card, data, cellState]);
  const done = useMemo(() => state?.map((s) => s.done) ?? [], [state]);
  const lines = useMemo(() => bingoLines(done), [done]);

  // Neue Bingo-Linien bzw. volle Karte feiern (pro Gerät einmal)
  useEffect(() => {
    if (!card || !state) return;
    const fresh = lines.filter((l) => firstTime(`bingo:${card.id}:${l.join('-')}`));
    if (fresh.length) {
      setFlash(new Set(fresh.flat()));
      window.setTimeout(() => setFlash(new Set()), 1400);
      celebrate();
      setToast(bingoFull(done) ? 'Volle Karte! Alle 16 Felder geschafft. 🏆' : `Bingo! ${lines.length} ${lines.length === 1 ? 'Reihe' : 'Reihen'} komplett.`);
    }
    if (bingoFull(done) && firstTime(`bingo-voll:${card.id}`)) {
      celebrate();
      setToast('Volle Karte! Alle 16 Felder geschafft. 🏆');
    }
  }, [card, state, lines, done]);

  async function create() {
    setError(null);
    const { error } = await supabase.from('bingo_cards').insert({ user_id: userId, month, mode, cells: defaultBingoCells(mode) });
    if (error) return setError(error.code === '23505' ? 'Für diesen Monat gibt es schon eine Karte.' : errorText(error));
    load();
  }

  async function toggle(i: number) {
    if (!card) return;
    const cell = card.cells[i];
    if (cell.kind !== 'manual') return;
    const has = marks.some((m) => m.card_id === card.id && m.cell === i);
    // optimistisch
    setMarks((ms) => (has ? ms.filter((m) => !(m.card_id === card.id && m.cell === i)) : [...ms, { card_id: card.id, cell: i, user_id: userId }]));
    const { error } = has
      ? await supabase.from('bingo_marks').delete().eq('card_id', card.id).eq('cell', i)
      : await supabase.from('bingo_marks').insert({ card_id: card.id, cell: i, user_id: userId });
    if (error) {
      setError(errorText(error));
      load();
    }
  }

  async function saveCell(i: number, next: BingoCell) {
    if (!card) return;
    const cells = card.cells.map((c, j) => (j === i ? next : c));
    const { error } = await supabase.from('bingo_cards').update({ cells }).eq('id', card.id);
    if (error) return setError(errorText(error));
    // Bei Wechsel von „von Hand“ zu automatisch die alte Bestätigung entfernen
    if (next.kind === 'auto') await supabase.from('bingo_marks').delete().eq('card_id', card.id).eq('cell', i);
    setEditCell(null);
    load();
  }

  async function resetCard() {
    if (!card) return;
    const { error } = await supabase.from('bingo_cards').update({ cells: defaultBingoCells(card.mode) }).eq('id', card.id);
    if (error) return setError(errorText(error));
    await supabase.from('bingo_marks').delete().eq('card_id', card.id);
    setEditing(false);
    load();
  }

  if (missing) return <div className="card muted">{MISSING_009}</div>;

  const history = (cards ?? []).filter((c) => c.month < month && visible(c));
  const doneCount = done.filter(Boolean).length;

  return (
    <>
      <div className="segmented">
        <button aria-pressed={mode === 'gemeinsam'} className={mode === 'gemeinsam' ? 'active' : ''} onClick={() => setMode('gemeinsam')}>Gemeinsam</button>
        <button aria-pressed={mode === 'persoenlich'} className={mode === 'persoenlich' ? 'active' : ''} onClick={() => setMode('persoenlich')}>Persönlich</button>
      </div>
      {error && <p className="error">{error}</p>}
      {!cards && !error && <div className="skel-block tall" />}

      {cards && !card && (
        <div className="card stack empty-state">
          <div className="empty-emoji"><Glyph e="🎲" /></div>
          <div className="card-title">Bingo für {formatDateB(month, { month: 'long' })}</div>
          <p className="muted">
            16 moderate Aufgaben für diesen Monat – viele werden automatisch aus euren Einträgen abgehakt, der Rest per Tipp. {mode === 'gemeinsam' ? 'Die gemeinsame Karte füllt ihr zusammen.' : 'Die persönliche Karte gehört nur dir.'}
          </p>
          <button className="btn" onClick={create}>Karte erstellen</button>
        </div>
      )}

      {card && state && (
        <div className="card stack">
          <div className="card-head">
            <div>
              <div className="card-title">{mode === 'gemeinsam' ? 'Gemeinsames' : 'Mein'} Bingo · {formatDateB(month, { month: 'long' })}</div>
              <div className="muted small">{doneCount}/16 Felder · {lines.length} {lines.length === 1 ? 'Bingo' : 'Bingos'}</div>
            </div>
            <button className="btn-link" onClick={() => setEditing(!editing)} aria-pressed={editing}>{editing ? 'Fertig' : 'Anpassen'}</button>
          </div>
          {editing && <p className="muted small">Tippe auf ein Feld, um die Aufgabe zu ändern.</p>}
          <div className="bingo-grid" role="grid" aria-label="Bingo-Karte">
            {card.cells.map((cell, i) => {
              const s = state[i];
              const inLine = lines.some((l) => l.includes(i));
              return (
                <button
                  key={i}
                  role="gridcell"
                  className={`bingo-cell${s.done ? ' done' : ''}${inLine ? ' line' : ''}${flash.has(i) ? ' flash' : ''}${cell.kind === 'auto' ? ' auto' : ''}`}
                  onClick={() => (editing ? setEditCell(i) : toggle(i))}
                  aria-pressed={s.done}
                  aria-label={`${cell.label}${cell.kind === 'auto' ? `, ${formatAmount(s.value ?? 0, cell.source ?? '')} von ${cell.target}` : ''}${s.done ? ', erledigt' : ''}${editing ? ', bearbeiten' : cell.kind === 'manual' ? ', zum Abhaken tippen' : ', wird automatisch abgehakt'}`}
                >
                  <span className="bingo-label">{cell.label}</span>
                  {cell.kind === 'auto' ? (
                    <span className="bingo-sub">{s.done ? '✓' : `${short(s.value ?? 0, cell.source ?? '')}/${short(cell.target ?? 0, cell.source ?? '')}`}</span>
                  ) : (
                    <span className="bingo-sub">{s.done ? '✓' : 'tippen'}</span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="muted small">Felder mit Zahl füllen sich automatisch aus euren Einträgen{mode === 'gemeinsam' ? ' (beide zusammen, gemeinsame Termine einmal)' : ''}. Die anderen hakt ihr per Tipp ab.</p>
          {editing && <button className="btn-link danger-text" onClick={resetCard}>Auf Standardaufgaben zurücksetzen</button>}
        </div>
      )}

      {history.length > 0 && data && (
        <div className="card">
          <div className="card-title">Frühere Monate</div>
          <ul className="plain history-list">
            {history.map((c) => {
              const d = cellState(c).map((s) => s.done);
              return (
                <li key={c.id}>
                  <span>{c.mode === 'gemeinsam' ? '👫' : '🙋'} {formatDateB(c.month, { month: 'long', year: 'numeric' })}</span>
                  <span className="small">{d.filter(Boolean).length}/16 · {bingoLines(d).length} Bingo{bingoFull(d) && <> · voll <Glyph e="🏆" /></>}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {editCell !== null && card && (
        <CellSheet cell={card.cells[editCell]} onClose={() => setEditCell(null)} onSave={(c) => saveCell(editCell, c)} />
      )}

      {toast && (
        <div className="pr-toast" role="status">
          <strong><Glyph e="🎲" /> Bingo!</strong>
          <span className="small">{toast}</span>
          <button className="btn-link" onClick={() => setToast(null)}>Schließen</button>
        </div>
      )}
    </>
  );
}

function addMonths(d: string, n: number): string {
  const t = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1 + n, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-01`;
}

function CellSheet({ cell, onClose, onSave }: { cell: BingoCell; onClose: () => void; onSave: (c: BingoCell) => void }) {
  const [kind, setKind] = useState<'auto' | 'manual'>(cell.kind);
  const [label, setLabel] = useState(cell.label);
  const [source, setSource] = useState<BingoSource>(cell.source ?? 'workouts');
  const [target, setTarget] = useState(String(cell.target ?? 5));
  const [error, setError] = useState<string | null>(null);

  function save() {
    setError(null);
    if (!label.trim()) return setError('Bitte eine Bezeichnung eingeben.');
    if (kind === 'manual') return onSave({ label: label.trim().slice(0, 40), kind: 'manual' });
    const t = Number(target.replace(',', '.'));
    if (!(t > 0)) return setError('Bitte einen Zielwert größer als 0 eingeben.');
    if (t > MAX_TARGET[source]) return setError(`Bitte ein moderates Ziel wählen (höchstens ${MAX_TARGET[source].toLocaleString('de-DE')} im Monat).`);
    onSave({ label: label.trim().slice(0, 40), kind: 'auto', source, target: t });
  }

  return (
    <Sheet title="Feld anpassen" onClose={onClose}>
      <div className="segmented">
        <button aria-pressed={kind === 'auto'} className={kind === 'auto' ? 'active' : ''} onClick={() => setKind('auto')}>Automatisch</button>
        <button aria-pressed={kind === 'manual'} className={kind === 'manual' ? 'active' : ''} onClick={() => setKind('manual')}>Von Hand</button>
      </div>
      <label>
        Bezeichnung
        <input value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} />
      </label>
      {kind === 'auto' && (
        <>
          <div className="chips" role="group" aria-label="Datenquelle">
            {(Object.keys(BINGO_SOURCE_LABELS) as BingoSource[]).map((s) => (
              <button key={s} className={source === s ? 'chip active' : 'chip'} aria-pressed={source === s} onClick={() => setSource(s)}>{BINGO_SOURCE_LABELS[s]}</button>
            ))}
          </div>
          <label>
            Zielwert im Monat
            <input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
          </label>
        </>
      )}
      {error && <p className="error">{error}</p>}
      <button className="btn" onClick={save}>Speichern</button>
    </Sheet>
  );
}
