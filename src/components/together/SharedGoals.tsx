import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Sheet from '../Sheet';
import { errorText, supabase } from '../../lib/supabase';
import { celebrate } from '../../lib/confetti';
import { addDaysB, berlinToday, formatDateB, isMissingTable, mondayOf } from '../../lib/habits';
import { GOAL_SOURCES, formatAmount, goalStatus, monthEnd, sourceTotals, type GoalSource, type SourceData } from '../../lib/together';
import { MISSING_009, firstTime, loadSourceData } from '../../lib/useTogether';
import type { Profile } from '../../lib/types';
import { Glyph } from '../Icon';

interface Goal {
  id: string;
  user_id: string;
  title: string;
  source: GoalSource;
  target: number;
  start_date: string;
  end_date: string;
  reward: string | null;
  status: 'aktiv' | 'erreicht' | 'beendet' | 'abgebrochen';
  completed_at: string | null;
  created_at: string;
}

interface Props {
  userId: string;
  profile: Profile;
  partner: Profile;
}

const STATUS_LABEL: Record<Goal['status'], string> = { aktiv: 'läuft', erreicht: 'Erreicht 🎉', beendet: 'Zeit abgelaufen', abgebrochen: 'Abgebrochen' };

export default function SharedGoals({ userId, profile, partner }: Props) {
  const today = berlinToday();
  const [goals, setGoals] = useState<Goal[] | null>(null);
  const [data, setData] = useState<SourceData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [undo, setUndo] = useState<Goal | null>(null);
  const users = useMemo(() => [userId, partner.id], [userId, partner.id]);
  const tried = useRef(new Set<string>());
  const names: Record<string, string> = { [userId]: profile.name || 'Ich', [partner.id]: partner.name || 'Partner' };

  const load = useCallback(async () => {
    const g = await supabase.from('shared_goals').select('*').order('created_at', { ascending: false }).limit(100);
    if (g.error) {
      setMissing(isMissingTable(g.error.code));
      return setError(errorText(g.error));
    }
    const list = (g.data as Goal[]).map((x) => ({ ...x, target: Number(x.target) }));
    setGoals(list);
    const active = list.filter((x) => x.status === 'aktiv');
    const from = active.reduce((m, x) => (x.start_date < m ? x.start_date : m), today);
    const res = await loadSourceData(from, today);
    if (res.error) return setError(res.error);
    setData(res.data);
  }, [today]);

  useEffect(() => {
    load();
  }, [load]);

  const progress = useMemo(() => {
    const m = new Map<string, ReturnType<typeof sourceTotals> & { status: ReturnType<typeof goalStatus> }>();
    if (!goals || !data) return m;
    for (const g of goals) {
      if (g.status !== 'aktiv') continue;
      const t = sourceTotals(g.source, data, users, g.start_date, g.end_date);
      m.set(g.id, { ...t, status: goalStatus(t.total, g.target, g.start_date, g.end_date, today) });
    }
    return m;
  }, [goals, data, users, today]);

  // Erreichte bzw. abgelaufene Ziele abschließen (einmalig, für beide gleich)
  useEffect(() => {
    if (!goals) return;
    for (const g of goals) {
      const p = progress.get(g.id);
      if (!p || g.status !== 'aktiv' || tried.current.has(g.id)) continue;
      if (p.status.reached || p.status.ended) tried.current.add(g.id);
      if (p.status.reached) {
        supabase.from('shared_goals').update({ status: 'erreicht', completed_at: new Date().toISOString() }).eq('id', g.id).eq('status', 'aktiv').then(() => load());
      } else if (p.status.ended) {
        supabase.from('shared_goals').update({ status: 'beendet' }).eq('id', g.id).eq('status', 'aktiv').then(() => load());
      }
    }
    for (const g of goals) {
      if (g.status === 'erreicht' && firstTime(`ziel:${g.id}`)) {
        celebrate();
        setToast(`Ziel „${g.title}“ erreicht!${g.reward ? ` Belohnung: ${g.reward}` : ''}`);
      }
    }
  }, [goals, progress, load]);

  async function cancel(g: Goal) {
    const { error } = await supabase.from('shared_goals').update({ status: 'abgebrochen' }).eq('id', g.id);
    if (error) return setError(errorText(error));
    setUndo(g);
    window.setTimeout(() => setUndo((u) => (u?.id === g.id ? null : u)), 8000);
    load();
  }

  async function restore() {
    if (!undo) return;
    const g = undo;
    setUndo(null);
    const { error } = await supabase.from('shared_goals').update({ status: 'aktiv' }).eq('id', g.id);
    if (error) setError(errorText(error));
    load();
  }

  if (missing) return <div className="card muted">{MISSING_009}</div>;

  const active = (goals ?? []).filter((g) => g.status === 'aktiv');
  const history = (goals ?? []).filter((g) => g.status !== 'aktiv');

  return (
    <>
      <button className="btn" onClick={() => setCreating(true)}>+ Gemeinsames Ziel</button>
      {error && <p className="error">{error}</p>}
      {!goals && !error && <div className="skel-block" />}

      {goals && active.length === 0 && (
        <div className="card stack empty-state">
          <div className="empty-emoji"><Glyph e="🎯" /></div>
          <div className="card-title">Noch kein gemeinsames Ziel</div>
          <p className="muted">Zum Beispiel „100&nbsp;km im Januar“ oder „20 Spaziergänge bis Ostern“. Der Fortschritt kommt automatisch aus euren Einträgen.</p>
        </div>
      )}

      {active.map((g) => {
        const p = progress.get(g.id);
        const src = GOAL_SOURCES[g.source];
        return (
          <div key={g.id} className="card stack goal-card">
            <div className="card-head">
              <div>
                <div className="card-title"><Glyph e={src.emoji} /> {g.title}</div>
                <div className="muted small">
                  {formatDateB(g.start_date)} – {formatDateB(g.end_date)}
                  {p ? ` · ${p.status.daysLeft === 1 ? 'letzter Tag' : `noch ${p.status.daysLeft} Tage`}` : ''}
                </div>
              </div>
              <strong className="goal-pct">{p ? `${Math.floor(p.status.pct)}\u00a0%` : '…'}</strong>
            </div>
            <div className="goal-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p ? Math.floor(p.status.pct) : 0} aria-label={`Fortschritt ${g.title}`}>
              <span className="goal-fill" style={{ width: `${p?.status.pct ?? 0}%` }} />
              {p && p.status.timePct < 100 && <span className="goal-time" style={{ left: `${p.status.timePct}%` }} title="Heute" />}
              {[25, 50, 75].map((m) => (
                <span key={m} className={`goal-ms${p && p.status.pct >= m ? ' hit' : ''}`} style={{ left: `${m}%` }} aria-hidden="true" />
              ))}
            </div>
            <div className="muted small">
              {p ? `${formatAmount(p.total, g.source)} von ${formatAmount(g.target, g.source)} ${src.unit}` : 'Lädt …'}
              {p && (p.status.pct >= p.status.timePct ? ' · gut im Plan' : ' · etwas hinter dem Zeitplan')}
            </div>
            {p && (
              <div className="contrib">
                {users.map((u) => (
                  <span key={u} className="contrib-item">
                    <span className="muted small">{names[u]}</span>
                    <strong>{formatAmount(p.perUser[u] ?? 0, g.source)}</strong>
                  </span>
                ))}
              </div>
            )}
            {g.reward && <div className="small"><Glyph e="🎁" /> Belohnung: {g.reward}</div>}
            <div className="row between">
              <span className="muted small">{src.hint}</span>
              <button className="btn-link danger-text" onClick={() => cancel(g)}>Abbrechen</button>
            </div>
          </div>
        );
      })}

      {history.length > 0 && (
        <div className="card">
          <div className="card-title">Verlauf</div>
          <ul className="plain history-list">
            {history.slice(0, 20).map((g) => (
              <li key={g.id}>
                <span>
                  <Glyph e={GOAL_SOURCES[g.source].emoji} /> {g.title}
                  <span className="muted small"> · {formatAmount(g.target, g.source)} {GOAL_SOURCES[g.source].unit}</span>
                </span>
                <span className={g.status === 'erreicht' ? 'success small' : 'muted small'}>{STATUS_LABEL[g.status]}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {creating && (
        <GoalSheet
          userId={userId}
          onClose={(saved) => {
            setCreating(false);
            if (saved) load();
          }}
        />
      )}

      {toast && (
        <div className="pr-toast" role="status">
          <strong><Glyph e="🎉" /> Geschafft!</strong>
          <span className="small">{toast}</span>
          <button className="btn-link" onClick={() => setToast(null)}>Schließen</button>
        </div>
      )}
      {undo && (
        <div className="undo-toast" role="status">
          <span>Ziel abgebrochen</span>
          <button className="btn-link" onClick={restore}>Rückgängig</button>
        </div>
      )}
    </>
  );
}

function GoalSheet({ userId, onClose }: { userId: string; onClose: (saved: boolean) => void }) {
  const today = berlinToday();
  const [source, setSource] = useState<GoalSource>('km');
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('');
  const [period, setPeriod] = useState<'woche' | 'monat' | 'eigen'>('monat');
  const [end, setEnd] = useState(addDaysB(today, 29));
  const [reward, setReward] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const range =
    period === 'woche' ? { start: mondayOf(today), end: addDaysB(mondayOf(today), 6) } : period === 'monat' ? { start: `${today.slice(0, 7)}-01`, end: monthEnd(today) } : { start: today, end };

  async function save() {
    setError(null);
    const t = Number(target.replace(',', '.'));
    if (!(t > 0)) return setError('Bitte einen Zielwert größer als 0 eingeben.');
    if (range.end < range.start || range.end < today) return setError('Das Enddatum muss heute oder später sein.');
    setBusy(true);
    const { error } = await supabase.from('shared_goals').insert({
      user_id: userId,
      title: (title.trim() || `${target} ${GOAL_SOURCES[source].unit}`).slice(0, 80),
      source,
      target: t,
      start_date: range.start,
      end_date: range.end,
      reward: reward.trim() || null,
    });
    setBusy(false);
    if (error) return setError(errorText(error));
    onClose(true);
  }

  return (
    <Sheet title="Gemeinsames Ziel" onClose={() => onClose(false)} busy={busy}>
      <div className="chips" role="group" aria-label="Datenquelle">
        {(Object.keys(GOAL_SOURCES) as GoalSource[]).map((s) => (
          <button key={s} className={source === s ? 'chip active' : 'chip'} aria-pressed={source === s} onClick={() => setSource(s)}>
            <Glyph e={GOAL_SOURCES[s].emoji} /> {GOAL_SOURCES[s].label}
          </button>
        ))}
      </div>
      <p className="muted small">{GOAL_SOURCES[source].hint}. Gemeinsame Termine zählen nur einmal.</p>
      <label>
        Zielwert ({GOAL_SOURCES[source].unit})
        <input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder={source === 'km' ? 'z. B. 100' : source === 'schritte' ? 'z. B. 500000' : 'z. B. 20'} />
      </label>
      <label>
        Titel (optional)
        <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder={'z. B. Gemeinsam 100\u00a0km'} />
      </label>
      <div className="segmented">
        <button aria-pressed={period === 'woche'} className={period === 'woche' ? 'active' : ''} onClick={() => setPeriod('woche')}>Diese Woche</button>
        <button aria-pressed={period === 'monat'} className={period === 'monat' ? 'active' : ''} onClick={() => setPeriod('monat')}>Dieser Monat</button>
        <button aria-pressed={period === 'eigen'} className={period === 'eigen' ? 'active' : ''} onClick={() => setPeriod('eigen')}>Bis …</button>
      </div>
      {period === 'eigen' && (
        <label>
          Enddatum
          <input type="date" value={end} min={today} max={addDaysB(today, 366)} onChange={(e) => setEnd(e.target.value)} />
        </label>
      )}
      <p className="muted small">Zeitraum: {formatDateB(range.start)} – {formatDateB(range.end)}</p>
      <label>
        Belohnung (optional)
        <input value={reward} maxLength={120} onChange={(e) => setReward(e.target.value)} placeholder="z. B. Pizzaabend" />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={busy} onClick={save}>{busy ? 'Speichert …' : 'Ziel anlegen'}</button>
    </Sheet>
  );
}
