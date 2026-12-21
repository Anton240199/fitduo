import { useEffect, useState } from 'react';
import { errorText, supabase } from '../../lib/supabase';
import { compressImage } from '../../lib/images';
import { MEAL_LABELS, TAG_LABELS } from '../../lib/recipes';
import { RECIPE_PHOTO_BUCKET } from '../../lib/useRecipes';
import { MEAL_SHORT, parseIngredientLine, type AnyRecipe } from '../../lib/nutrition';
import type { MealCategory, RecipeTag } from '../../lib/types';
import { Stepper } from './parts';
import { Glyph } from '../Icon';

const EMOJIS = ['🍽️', '🥗', '🍲', '🍝', '🍛', '🥘', '🌯', '🥪', '🍳', '🥣', '🥞', '🍗', '🐟', '🥦', '🍠', '🍰', '🥙', '🍜', '🥩', '🍤', '🥑', '🍕', '🫘', '🍓'];
const CATEGORIES = Object.keys(MEAL_LABELS) as MealCategory[];
const TAGS = Object.keys(TAG_LABELS) as RecipeTag[];

interface Props {
  userId: string;
  recipe: AnyRecipe | null;
  photos: Record<string, string>;
  /** savedRef = Referenz des gespeicherten Rezepts, null = abgebrochen */
  onClose: (savedRef: string | null) => void;
}

function optInt(s: string, min: number, max: number): number | null | 'bad' {
  if (!s.trim()) return null;
  const n = Number(s.trim());
  return Number.isInteger(n) && n >= min && n <= max ? n : 'bad';
}

export default function RecipeEditor({ userId, recipe, photos, onClose }: Props) {
  // Eigenes Rezept bearbeiten oder ein fremdes (eingebaut / vom Partner) als neues eigenes übernehmen
  const editingOwn = !!recipe?.own && recipe.owner === userId;
  const copying = !!recipe && !editingOwn;
  const [title, setTitle] = useState(recipe?.title ?? '');
  const [category, setCategory] = useState<MealCategory>(recipe?.category ?? 'abend');
  const [emoji, setEmoji] = useState(recipe?.emoji ?? '🍽️');
  const emojiChoices = recipe && !EMOJIS.includes(recipe.emoji) ? [recipe.emoji, ...EMOJIS] : EMOJIS;
  const [description, setDescription] = useState(recipe?.description ?? '');
  const [ingredients, setIngredients] = useState(recipe ? recipe.ingredients.map((i) => `${i.amount} ${i.name}`.trim()).join('\n') : '');
  const [steps, setSteps] = useState(recipe ? recipe.steps.join('\n') : '');
  const [servings, setServings] = useState(recipe?.servings ?? 2);
  const [time, setTime] = useState(recipe?.time_min ? String(recipe.time_min) : '');
  const [kcal, setKcal] = useState(recipe?.kcal != null ? String(recipe.kcal) : '');
  const [protein, setProtein] = useState(recipe?.protein_g != null ? String(recipe.protein_g) : '');
  const [tags, setTags] = useState<Set<RecipeTag>>(new Set(recipe?.tags ?? []));
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(editingOwn && recipe?.photo_path ? photos[recipe.photo_path] ?? null : null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(
    () => () => {
      if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const blob = await compressImage(file);
      setPhoto(blob);
      setRemovePhoto(false);
      setPreview(URL.createObjectURL(blob));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Das Foto konnte nicht verarbeitet werden.');
    }
  }

  function toggleTag(t: RecipeTag) {
    const next = new Set(tags);
    if (next.has(t)) next.delete(t);
    else next.add(t);
    setTags(next);
  }

  async function save() {
    setError(null);
    if (!title.trim()) return setError('Bitte gib dem Rezept einen Namen.');
    const t = optInt(time, 1, 1440);
    const k = optInt(kcal, 1, 5000);
    const p = optInt(protein, 0, 500);
    if (t === 'bad') return setError('Zeit bitte als ganze Minuten (1–1440).');
    if (k === 'bad') return setError('Kalorien bitte als ganze Zahl (1–5000) pro Portion.');
    if (p === 'bad') return setError('Eiweiß bitte als ganze Zahl (0–500\u00a0g) pro Portion.');
    const ing = ingredients.split('\n').map(parseIngredientLine).filter((x) => x !== null);
    const st = steps.split('\n').map((s) => s.trim()).filter(Boolean);
    if (ing.length > 40) return setError('Höchstens 40 Zutaten.');
    if (st.length > 30) return setError('Höchstens 30 Schritte.');

    const row = {
      user_id: userId,
      title: title.trim().slice(0, 80),
      category,
      emoji,
      description: description.trim().slice(0, 300),
      ingredients: ing,
      steps: st.map((s) => s.slice(0, 500)),
      servings,
      time_min: t,
      kcal: k,
      protein_g: p,
      tags: [...tags],
    };

    setBusy(true);
    const res = editingOwn && recipe
      ? await supabase.from('user_recipes').update(row).eq('id', recipe.ref.slice(2)).select('id, photo_path').single()
      : await supabase.from('user_recipes').insert(row).select('id, photo_path').single();
    if (res.error) {
      setBusy(false);
      return setError(errorText(res.error));
    }
    const id = (res.data as { id: string }).id;
    const oldPath = editingOwn ? recipe?.photo_path ?? null : null;

    if (photo) {
      const path = `${userId}/${id}-${Date.now()}.jpg`;
      const up = await supabase.storage.from(RECIPE_PHOTO_BUCKET).upload(path, photo, { contentType: 'image/jpeg' });
      if (up.error) {
        setBusy(false);
        return setError(`Rezept gespeichert, aber das Foto nicht: ${errorText(up.error)}`);
      }
      await supabase.from('user_recipes').update({ photo_path: path }).eq('id', id);
      if (oldPath) await supabase.storage.from(RECIPE_PHOTO_BUCKET).remove([oldPath]);
    } else if (removePhoto && oldPath) {
      await supabase.from('user_recipes').update({ photo_path: null }).eq('id', id);
      await supabase.storage.from(RECIPE_PHOTO_BUCKET).remove([oldPath]);
    }
    setBusy(false);
    onClose(`u:${id}`);
  }

  return (
    <>
      <div className="topbar row between">
        <button className="btn-link" disabled={busy} onClick={() => onClose(null)}>‹ Abbrechen</button>
      </div>
      <h1>{editingOwn ? 'Rezept bearbeiten' : copying ? 'Als eigenes Rezept anpassen' : 'Eigenes Rezept'}</h1>
      {copying && <p className="muted small">Wird als dein eigenes Rezept gespeichert. Das Original bleibt unverändert.</p>}

      <div className="card stack">
        <label>
          Name
          <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="z. B. Omas Linsensuppe" />
        </label>

        <div>
          <div className="label">Mahlzeit</div>
          <div className="segmented">
            {CATEGORIES.map((c) => (
              <button type="button" key={c} aria-pressed={category === c} className={category === c ? 'active' : ''} onClick={() => setCategory(c)}>
                {MEAL_SHORT[c]}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="label">Foto (optional)</div>
          {preview && !removePhoto ? (
            <div className="photo-preview">
              <img src={preview} alt="Vorschau des Rezeptfotos" />
              <div className="row">
                <label className="btn secondary small file-btn">
                  Anderes Foto
                  <input type="file" accept="image/*" onChange={(e) => pickPhoto(e.target.files?.[0])} />
                </label>
                <button
                  type="button"
                  className="btn-link danger-text"
                  onClick={() => {
                    setPhoto(null);
                    setRemovePhoto(true);
                  }}
                >
                  Foto entfernen
                </button>
              </div>
            </div>
          ) : (
            <>
              <label className="btn secondary file-btn">
                <Glyph e="📷" /> Foto wählen
                <input type="file" accept="image/*" onChange={(e) => pickPhoto(e.target.files?.[0])} />
              </label>
              <p className="muted small">Wird vor dem Hochladen verkleinert (max. 1200 px, ca. 300 KB). Ihr könnt es beide sehen.</p>
            </>
          )}
        </div>

        <div>
          <div className="label">Symbol (ohne Foto)</div>
          <div className="chips emoji-chips" role="group" aria-label="Symbol">
            {emojiChoices.map((e) => (
              <button type="button" key={e} className={emoji === e ? 'chip active' : 'chip'} aria-pressed={emoji === e} onClick={() => setEmoji(e)}>{e}</button>
            ))}
          </div>
        </div>

        <label>
          Kurzbeschreibung
          <input value={description} maxLength={300} onChange={(e) => setDescription(e.target.value)} placeholder="optional" />
        </label>
      </div>

      <div className="card stack">
        <div className="row between">
          <span>Portionen</span>
          <Stepper value={servings} onChange={setServings} label="Portionen" />
        </div>
        <label>
          Zutaten – eine pro Zeile
          <textarea rows={6} value={ingredients} onChange={(e) => setIngredients(e.target.value)} placeholder={'200\u00a0g Linsen\n1 Zwiebel\n2 EL Olivenöl\nSalz, Pfeffer'} />
        </label>
        <p className="muted small">Mengen wie „200&nbsp;g“, „1,5&nbsp;kg“, „2 EL“ oder „3“ werden auf der Einkaufsliste zusammengerechnet.</p>
        <label>
          Zubereitung – ein Schritt pro Zeile
          <textarea rows={5} value={steps} onChange={(e) => setSteps(e.target.value)} placeholder="optional" />
        </label>
      </div>

      <div className="card stack">
        <div className="row">
          <label>
            Zeit (min)
            <input inputMode="numeric" value={time} onChange={(e) => setTime(e.target.value)} placeholder="optional" />
          </label>
          <label>
            kcal / Portion
            <input inputMode="numeric" value={kcal} onChange={(e) => setKcal(e.target.value)} placeholder="ca." />
          </label>
          <label>
            Eiweiß g
            <input inputMode="numeric" value={protein} onChange={(e) => setProtein(e.target.value)} placeholder="ca." />
          </label>
        </div>
        <div className="chips" role="group" aria-label="Eigenschaften">
          {TAGS.map((t) => (
            <button type="button" key={t} className={tags.has(t) ? 'chip active' : 'chip'} aria-pressed={tags.has(t)} onClick={() => toggleTag(t)}>{TAG_LABELS[t]}</button>
          ))}
        </div>
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn" disabled={busy} onClick={save}>{busy ? 'Speichert …' : 'Rezept speichern'}</button>
    </>
  );
}
