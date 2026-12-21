import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { errorText, supabase } from '../../lib/supabase';
import { celebrate } from '../../lib/confetti';
import { prefersReducedMotion } from '../../lib/habits';
import { MEAL_LABELS } from '../../lib/recipes';
import { refColumns, swipeDecision, swipeQueue, type AnyRecipe } from '../../lib/nutrition';
import type { Profile } from '../../lib/types';
import type { RecipesData } from '../../lib/useRecipes';
import { RecipeThumb, recipeMeta } from './parts';
import { Glyph } from '../Icon';

interface Props {
  userId: string;
  partner: Profile | null;
  data: RecipesData;
  onOpen: (ref: string) => void;
}

interface Swipe {
  ref: string;
  liked: boolean;
}

/**
 * Rezept-Matching: Karten nach rechts (Herz) oder links (Nein) wischen bzw.
 * die Knöpfe nutzen. Ein Match entsteht nur, wenn beide ein Herz gegeben
 * haben. Die eigenen Swipes sieht der Partner nicht.
 */
export default function RecipeMatch({ userId, partner, data, onOpen }: Props) {
  const [swipes, setSwipes] = useState<Map<string, boolean> | null>(null);
  const [matches, setMatches] = useState<{ ref: string; matched_at: string }[]>([]);
  const [view, setView] = useState<'swipen' | 'matches'>('swipen');
  const [dx, setDx] = useState(0);
  const [leaving, setLeaving] = useState<'like' | 'nope' | null>(null);
  const [last, setLast] = useState<Swipe | null>(null);
  const [newMatch, setNewMatch] = useState<AnyRecipe | null>(null);
  const [error, setError] = useState<string | null>(null);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const busy = useRef(false);

  const load = useCallback(async () => {
    const [s, m] = await Promise.all([
      supabase.from('recipe_swipes').select('ref, liked').eq('user_id', userId),
      supabase.rpc('recipe_matches'),
    ]);
    if (s.error) return setError(errorText(s.error));
    setSwipes(new Map((s.data as Swipe[]).map((x) => [x.ref, x.liked])));
    if (!m.error) setMatches((m.data ?? []) as { ref: string; matched_at: string }[]);
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  const queue = useMemo(() => (swipes ? swipeQueue(data.linkable, new Set(swipes.keys()), userId) : []), [swipes, data.linkable, userId]);
  const card = queue[0];
  const next = queue[1];
  const matchRecipes = useMemo(() => matches.map((m) => data.byRef.get(m.ref)).filter((r): r is AnyRecipe => !!r), [matches, data.byRef]);

  async function decide(liked: boolean) {
    if (!card || busy.current) return;
    busy.current = true;
    const r = card;
    const reduced = prefersReducedMotion();
    setLeaving(liked ? 'like' : 'nope');
    await new Promise((res) => setTimeout(res, reduced ? 0 : 220));
    setSwipes((s) => new Map(s ?? []).set(r.ref, liked));
    setLeaving(null);
    setDx(0);
    const { error } = await supabase.from('recipe_swipes').upsert({ user_id: userId, liked, ...refColumns(r.ref) }, { onConflict: 'user_id,ref' });
    busy.current = false;
    if (error) {
      setError(errorText(error));
      setSwipes((s) => {
        const n = new Map(s ?? []);
        n.delete(r.ref);
        return n;
      });
      return;
    }
    setLast({ ref: r.ref, liked });
    if (liked) {
      const m = await supabase.rpc('recipe_matches');
      if (!m.error) {
        const list = (m.data ?? []) as { ref: string; matched_at: string }[];
        setMatches(list);
        if (list.some((x) => x.ref === r.ref)) {
          setNewMatch(r);
          celebrate();
        }
      }
    }
  }

  async function undoLast() {
    if (!last) return;
    const l = last;
    setLast(null);
    const { error } = await supabase.from('recipe_swipes').delete().eq('user_id', userId).eq('ref', l.ref);
    if (error) return setError(errorText(error));
    setSwipes((s) => {
      const n = new Map(s ?? []);
      n.delete(l.ref);
      return n;
    });
    if (l.liked) setMatches((ms) => ms.filter((m) => m.ref !== l.ref));
  }

  async function restartNopes() {
    const { error } = await supabase.from('recipe_swipes').delete().eq('user_id', userId).eq('liked', false);
    if (error) return setError(errorText(error));
    load();
  }

  // Wischen per Finger/Maus
  function onDown(e: React.PointerEvent) {
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function onMove(e: React.PointerEvent) {
    if (!start.current || start.current.id !== e.pointerId) return;
    setDx(e.clientX - start.current.x);
  }
  function onUp(e: React.PointerEvent) {
    if (!start.current || start.current.id !== e.pointerId) return;
    const d = swipeDecision(e.clientX - start.current.x);
    start.current = null;
    if (d) decide(d === 'like');
    else setDx(0);
  }

  const likes = swipes ? [...swipes.values()].filter(Boolean).length : 0;
  const nopes = swipes ? [...swipes.values()].filter((v) => !v).length : 0;
  const offset = leaving === 'like' ? 480 : leaving === 'nope' ? -480 : dx;

  return (
    <>
      <div className="segmented">
        <button aria-pressed={view === 'swipen'} className={view === 'swipen' ? 'active' : ''} onClick={() => setView('swipen')}>Swipen</button>
        <button aria-pressed={view === 'matches'} className={view === 'matches' ? 'active' : ''} onClick={() => setView('matches')}>
          Matches{matches.length ? ` (${matches.length})` : ''}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {!swipes && !error && <div className="skel-block tall" />}

      {swipes && view === 'swipen' && (
        <>
          <p className="muted small">
            Wisch nach rechts (<Glyph e="♥" />), wenn du es kochen würdest, nach links, wenn nicht. Ein Match gibt es nur, wenn {partner?.name || 'dein Partner'} auch <Glyph e="♥" /> gibt. Deine „Nein“ sieht niemand.
          </p>
          {card ? (
            <div className="swipe-stage">
              {next && (
                <div className="swipe-card behind" aria-hidden="true">
                  <RecipeThumb recipe={next} photos={data.photos} large />
                </div>
              )}
              <div
                className={`swipe-card${leaving ? ' leaving' : ''}${dx === 0 && !leaving ? ' settle' : ''}`}
                style={{ transform: `translateX(${offset}px) rotate(${offset / 20}deg)` }}
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={() => {
                  start.current = null;
                  setDx(0);
                }}
                role="group"
                aria-label={`Rezept: ${card.title}`}
              >
                <RecipeThumb recipe={card} photos={data.photos} large />
                {offset > 30 && <span className="swipe-stamp like" style={{ opacity: Math.min(1, offset / 90) }}><Glyph e="♥" /> Lecker</span>}
                {offset < -30 && <span className="swipe-stamp nope" style={{ opacity: Math.min(1, -offset / 90) }}>Eher nicht</span>}
                <div className="swipe-info">
                  <span className="recipe-cat">{MEAL_LABELS[card.category]}{card.own ? (card.owner === userId ? ' · Eigenes' : ' · Vom Partner') : ''}</span>
                  <strong className="swipe-title">{card.title}</strong>
                  <span className="muted small">{recipeMeta(card)}</span>
                  {card.description && <span className="small swipe-desc">{card.description}</span>}
                </div>
              </div>
              <div className="swipe-actions">
                <button className="swipe-btn nope" onClick={() => decide(false)} aria-label={`${card.title}: eher nicht`}>✕</button>
                <button className="btn-link" onClick={() => onOpen(card.ref)}>Details</button>
                <button className="swipe-btn like" onClick={() => decide(true)} aria-label={`${card.title}: lecker`}><Glyph e="♥" /></button>
              </div>
              <div className="row between">
                <span className="muted small">Noch {queue.length} · {likes} <Glyph e="♥" /> · {nopes} ✕</span>
                {last && <button className="btn-link" onClick={undoLast}>↶ Rückgängig</button>}
              </div>
            </div>
          ) : (
            <div className="card stack empty-state">
              <div className="empty-emoji"><Glyph e="🎉" /></div>
              <div className="card-title">Alle Rezepte bewertet</div>
              <p className="muted">
                {likes} mit Herz, {matches.length} {matches.length === 1 ? 'Match' : 'Matches'}. Neue Rezepte (auch eigene) tauchen hier automatisch auf.
              </p>
              {matches.length > 0 && <button className="btn" onClick={() => setView('matches')}>Matches ansehen</button>}
              {nopes > 0 && <button className="btn secondary" onClick={restartNopes}>Die „Nein“-Rezepte noch einmal zeigen</button>}
              {last && <button className="btn-link" onClick={undoLast}>↶ Rückgängig</button>}
            </div>
          )}
        </>
      )}

      {swipes && view === 'matches' && (
        <>
          {matchRecipes.length === 0 ? (
            <div className="card stack empty-state">
              <div className="empty-emoji"><Glyph e="💞" /></div>
              <div className="card-title">Noch keine Matches</div>
              <p className="muted">Sobald ihr beide bei einem Rezept <Glyph e="♥" /> gegeben habt, steht es hier – perfekt für den Wochenplan.</p>
            </div>
          ) : (
            <ul className="recipe-list">
              {matchRecipes.map((r) => (
                <li key={r.ref} className="card recipe-card">
                  <button className="recipe-open" onClick={() => onOpen(r.ref)}>
                    <RecipeThumb recipe={r} photos={data.photos} />
                    <span className="recipe-main">
                      <span className="recipe-cat"><Glyph e="💞" /> Match · {MEAL_LABELS[r.category]}</span>
                      <span className="recipe-title">{r.title}</span>
                      <span className="recipe-meta">{recipeMeta(r)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {newMatch && (
        <div className="pr-toast match-toast" role="status">
          <strong><Glyph e="💞" /> Ihr habt ein Match!</strong>
          <span className="small">Ihr beide mögt „{newMatch.title}“.</span>
          <div className="row">
            <button className="btn small" onClick={() => onOpen(newMatch.ref)}>Ansehen</button>
            <button className="btn-link" onClick={() => setNewMatch(null)}>Weiter swipen</button>
          </div>
        </div>
      )}
    </>
  );
}
