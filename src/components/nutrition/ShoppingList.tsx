import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { errorText, supabase } from '../../lib/supabase';
import { isPantry, parseIngredientLine } from '../../lib/nutrition';
import type { Profile } from '../../lib/types';
import { Glyph } from '../Icon';

interface Item {
  id: string;
  user_id: string;
  name: string;
  amount: string;
  source: 'manuell' | 'plan';
  week_start: string | null;
  checked: boolean;
  checked_by: string | null;
  created_at: string;
}

/** Gemeinsame Einkaufsliste: beide ergänzen und haken ab. */
export default function ShoppingList({ userId, partner }: { userId: string; partner: Profile | null }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [undo, setUndo] = useState<Item[] | null>(null);
  const undoTimer = useRef<number | undefined>(undefined);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('shopping_items').select('*').order('created_at');
    if (error) return setError(errorText(error));
    setItems(data as Item[]);
  }, []);

  useEffect(() => {
    load();
    // Änderungen des Partners beim Zurückkehren in die App holen
    const onVis = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.clearTimeout(undoTimer.current);
    };
  }, [load]);

  async function add() {
    const parsed = parseIngredientLine(text);
    if (!parsed) return;
    setError(null);
    const row = { user_id: userId, name: parsed.name.slice(0, 80), amount: parsed.amount.slice(0, 80), source: 'manuell' as const };
    const { data, error } = await supabase.from('shopping_items').insert(row).select().single();
    if (error) return setError(errorText(error));
    setItems((xs) => [...(xs ?? []), data as Item]);
    setText('');
  }

  async function toggle(item: Item) {
    const checked = !item.checked;
    const patch = { checked, checked_by: checked ? userId : null };
    setItems((xs) => (xs ?? []).map((x) => (x.id === item.id ? { ...x, ...patch } : x)));
    const { error } = await supabase.from('shopping_items').update(patch).eq('id', item.id);
    if (error) {
      setError(errorText(error));
      load();
    }
  }

  async function clearDone() {
    const done = (items ?? []).filter((x) => x.checked);
    if (!done.length) return;
    setItems((xs) => (xs ?? []).filter((x) => !x.checked));
    const { error } = await supabase.from('shopping_items').delete().in('id', done.map((x) => x.id));
    if (error) {
      setError(errorText(error));
      return load();
    }
    setUndo(done);
    window.clearTimeout(undoTimer.current);
    undoTimer.current = window.setTimeout(() => setUndo(null), 8000);
  }

  async function restore() {
    if (!undo) return;
    const rows = undo;
    setUndo(null);
    // Wiederherstellen als eigene Einträge (die Datenbank erlaubt Einfügen nur im eigenen Namen)
    const { error } = await supabase.from('shopping_items').insert(
      rows.map((r) => ({ user_id: userId, name: r.name, amount: r.amount, source: r.source, week_start: r.week_start, checked: true, checked_by: r.checked_by })),
    );
    if (error) setError(errorText(error));
    load();
  }

  const open = useMemo(() => (items ?? []).filter((x) => !x.checked), [items]);
  const done = useMemo(() => (items ?? []).filter((x) => x.checked), [items]);
  const toBuy = open.filter((x) => !isPantry(x.name));
  const pantry = open.filter((x) => isPantry(x.name));
  const partnerName = partner?.name || 'Partner';
  const who = (id: string | null) => (id === userId ? 'dir' : partnerName);

  const row = (x: Item) => (
    <li key={x.id}>
      <button className={`shop-row${x.checked ? ' done' : ''}`} onClick={() => toggle(x)} aria-pressed={x.checked}>
        <span className="shop-check" aria-hidden="true">{x.checked ? '✓' : ''}</span>
        <span className="shop-text">
          <span className="shop-name">{x.name}</span>
          <span className="muted small">
            {x.amount}
            {x.amount && (x.source === 'plan' || x.user_id !== userId) ? ' · ' : ''}
            {x.source === 'plan' ? 'aus dem Wochenplan' : x.user_id !== userId ? `von ${partnerName}` : ''}
            {x.checked && x.checked_by ? ` · abgehakt von ${who(x.checked_by)}` : ''}
          </span>
        </span>
      </button>
    </li>
  );

  return (
    <>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input value={text} maxLength={160} onChange={(e) => setText(e.target.value)} placeholder={'z. B. 500\u00a0g Magerquark'} aria-label="Neuer Eintrag" />
        <button className="btn small" type="submit" disabled={!text.trim()}>Hinzufügen</button>
      </form>
      <div className="row between">
        <span className="muted small">{partner ? `Gemeinsame Liste mit ${partnerName}.` : 'Gemeinsame Liste.'}</span>
        <button className="btn-link" onClick={load}>Aktualisieren</button>
      </div>

      {error && <p className="error">{error}</p>}
      {!items && !error && <div className="skel-block" />}

      {items && open.length === 0 && (
        <div className="card stack empty-state">
          <div className="empty-emoji"><Glyph e="🛒" /></div>
          <div className="card-title">{done.length ? 'Alles erledigt' : 'Die Liste ist leer'}</div>
          <p className="muted">Trag oben etwas ein oder erstelle die Liste aus dem Wochenplan.</p>
        </div>
      )}

      {toBuy.length > 0 && (
        <div className="card stack">
          <div className="card-title">Einkaufen ({toBuy.length})</div>
          <ul className="plain shop-list">{toBuy.map(row)}</ul>
        </div>
      )}
      {pantry.length > 0 && (
        <div className="card stack">
          <div className="card-title">Vorrat prüfen ({pantry.length})</div>
          <p className="muted small">Hast du meistens zu Hause – kurz nachsehen.</p>
          <ul className="plain shop-list">{pantry.map(row)}</ul>
        </div>
      )}

      {done.length > 0 && (
        <div className="card stack">
          <div className="card-head">
            <button className="btn-link" onClick={() => setShowDone(!showDone)} aria-expanded={showDone}>
              {showDone ? '▾' : '▸'} Erledigt ({done.length})
            </button>
            <button className="btn-link danger-text" onClick={clearDone}>Entfernen</button>
          </div>
          {showDone && <ul className="plain shop-list">{done.map(row)}</ul>}
        </div>
      )}

      {undo && (
        <div className="undo-toast" role="status">
          <span>{undo.length} {undo.length === 1 ? 'Eintrag' : 'Einträge'} entfernt</span>
          <button className="btn-link" onClick={restore}>Rückgängig</button>
        </div>
      )}
    </>
  );
}
