import { useState } from 'react';
import { errorText, supabase } from '../../lib/supabase';
import { MEAL_LABELS, TAG_LABELS, type GoalFit } from '../../lib/recipes';
import { RECIPE_PHOTO_BUCKET } from '../../lib/useRecipes';
import type { AnyRecipe } from '../../lib/nutrition';
import type { Profile } from '../../lib/types';
import { AddToPlanSheet, FitBadges, HeartButton, RecipeThumb } from './parts';
import { Glyph } from '../Icon';

interface Props {
  recipe: AnyRecipe;
  userId: string;
  partner: Profile | null;
  fit?: GoalFit;
  isFav: boolean;
  photos: Record<string, string>;
  onFav?: () => void;
  onEdit?: () => void;
  /** Eingebautes oder Partner-Rezept als eigenes Rezept übernehmen und anpassen */
  onCopy?: () => void;
  onDeleted: () => void;
  onBack: () => void;
}

export default function RecipeDetail({ recipe: r, userId, partner, fit, isFav, photos, onFav, onEdit, onCopy, onDeleted, onBack }: Props) {
  const [planning, setPlanning] = useState(false);
  const [planned, setPlanned] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    if (!r.own) return;
    setBusy(true);
    const { error } = await supabase.from('user_recipes').delete().eq('id', r.ref.slice(2));
    if (error) {
      setBusy(false);
      return setError(errorText(error));
    }
    if (r.photo_path) await supabase.storage.from(RECIPE_PHOTO_BUCKET).remove([r.photo_path]);
    onDeleted();
  }

  const ownerLabel = r.own ? (r.owner === userId ? 'Dein Rezept' : `Rezept von ${partner?.name || 'deinem Partner'}`) : null;

  return (
    <>
      <div className="topbar">
        <button className="btn-link" onClick={onBack}>‹ Zurück</button>
      </div>

      <div className="recipe-hero-wrap">
        <RecipeThumb recipe={r} photos={photos} large />
        {onFav && <HeartButton active={isFav} onClick={onFav} title={r.title} />}
      </div>

      <div>
        <div className="recipe-cat">{MEAL_LABELS[r.category]}{ownerLabel ? ` · ${ownerLabel}` : ''}</div>
        <h1 className="recipe-h1">{r.title}</h1>
        {r.description && <p className="muted">{r.description}</p>}
      </div>

      {r.tags.length > 0 && (
        <div className="tag-row">
          {r.tags.map((t) => (
            <span key={t} className="tag">{TAG_LABELS[t]}</span>
          ))}
        </div>
      )}

      <div className="stats three">
        <div className="stat">
          <div className="stat-value">{r.time_min ?? '–'}</div>
          <div className="stat-label">Minuten</div>
        </div>
        <div className="stat">
          <div className="stat-value">{r.kcal !== null ? `ca. ${r.kcal}` : '–'}</div>
          <div className="stat-label">kcal pro Portion</div>
        </div>
        <div className="stat">
          <div className="stat-value">{r.protein_g !== null ? `ca. ${r.protein_g}\u00a0g` : '–'}</div>
          <div className="stat-label">Eiweiß pro Portion</div>
        </div>
      </div>
      <FitBadges fit={fit} />

      {r.pending ? (
        <p className="muted small">Neues Rezept der FitDuo-Küche. Einplanen und als Favorit merken geht, sobald Migration 014 in Supabase ausgeführt ist – oder du übernimmst es unten als eigenes Rezept.</p>
      ) : (
        <button className="btn" onClick={() => setPlanning(true)}><Glyph e="📅" /> In den Wochenplan</button>
      )}
      {planned && <p className="success small" role="status">Eingeplant: {planned}</p>}

      {r.ingredients.length > 0 && (
        <div className="card">
          <div className="card-head">
            <div className="card-title">Zutaten</div>
            <span className="muted small">für {r.servings} {r.servings === 1 ? 'Portion' : 'Portionen'}</span>
          </div>
          <ul className="ingredients">
            {r.ingredients.map((i, idx) => (
              <li key={idx}>
                <span className="amount">{i.amount}</span>
                <span>{i.name}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {r.steps.length > 0 && (
        <div className="card">
          <div className="card-title">Zubereitung</div>
          <ol className="steps">
            {r.steps.map((s, idx) => (
              <li key={idx}>{s}</li>
            ))}
          </ol>
        </div>
      )}

      {r.source_url ? (
        <p className="muted small">
          Nährwerte sind ungefähre Angaben pro Portion. Rezept in eigenen Worten, Idee nach{' '}
          <a href={r.source_url} target="_blank" rel="noopener noreferrer">{r.source_name}</a>.
        </p>
      ) : r.own ? (
        <p className="muted small">Nährwerte sind eigene Angaben (ca. pro Portion).</p>
      ) : (
        <p className="muted small">Rezept der FitDuo-Küche. Nährwerte sind geschätzt (ca. pro Portion).</p>
      )}

      {onCopy && (
        <button className="btn secondary" onClick={onCopy}><Glyph e="📝" /> Als eigenes Rezept anpassen</button>
      )}

      {onEdit && (
        <div className="card stack">
          {!confirmDelete ? (
            <>
              <button className="btn secondary" onClick={onEdit}>✎ Rezept bearbeiten</button>
              <button className="btn danger" onClick={() => setConfirmDelete(true)}>Rezept löschen</button>
            </>
          ) : (
            <>
              <p>Rezept „{r.title}“ wirklich löschen? Es verschwindet auch aus Wochenplänen und Matches. Das lässt sich nicht rückgängig machen.</p>
              <div className="row">
                <button className="btn secondary" disabled={busy} onClick={() => setConfirmDelete(false)}>Abbrechen</button>
                <button className="btn danger" disabled={busy} onClick={remove}>{busy ? 'Löscht …' : 'Endgültig löschen'}</button>
              </div>
            </>
          )}
          {error && <p className="error">{error}</p>}
        </div>
      )}

      {planning && (
        <AddToPlanSheet
          userId={userId}
          recipe={r}
          onClose={(saved) => {
            setPlanning(false);
            if (saved) setPlanned(saved);
          }}
        />
      )}
    </>
  );
}
