import { useCallback, useEffect, useMemo, useState } from 'react';
import { errorText, supabase } from './supabase';
import type { Recipe } from './types';
import { fromUser, type AnyRecipe, type UserRecipe } from './nutrition';
import { withHouseRecipes } from './recipeCatalog';

export const RECIPE_PHOTO_BUCKET = 'recipe-photos';

export type RecipesStatus = 'loading' | 'ready' | 'missing' | 'error';

const missing = (code?: string) => code === '42P01' || code === 'PGRST205';

/** Signierte URLs (1 Std.) für Rezeptfotos */
export async function recipePhotoUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data, error } = await supabase.storage.from(RECIPE_PHOTO_BUCKET).createSignedUrls(paths, 3600);
  if (error || !data) return {};
  const out: Record<string, string> = {};
  for (const d of data) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  return out;
}

/**
 * Eingebaute und eigene Rezepte (beider Partner) in einer Liste, dazu
 * Favoriten und Foto-URLs. Ohne Migration 008 gibt es nur die eingebauten.
 */
export function useRecipes(userId: string) {
  const [status, setStatus] = useState<RecipesStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [builtin, setBuiltin] = useState<Recipe[]>([]);
  const [own, setOwn] = useState<UserRecipe[]>([]);
  const [ownReady, setOwnReady] = useState(true);
  const [favs, setFavs] = useState<Set<string>>(new Set());
  const [photos, setPhotos] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const [r, f, u] = await Promise.all([
      supabase.from('recipes').select('*').order('sort'),
      supabase.from('recipe_favorites').select('recipe_id').eq('user_id', userId),
      supabase.from('user_recipes').select('*').order('created_at', { ascending: false }),
    ]);
    if (r.error) {
      if (missing(r.error.code)) return setStatus('missing');
      setError(errorText(r.error));
      return setStatus('error');
    }
    setBuiltin((r.data ?? []) as Recipe[]);
    setFavs(new Set((f.data ?? []).map((x: { recipe_id: string }) => x.recipe_id)));
    if (u.error) {
      setOwnReady(!missing(u.error.code));
      setOwn([]);
    } else {
      setOwnReady(true);
      const list = (u.data ?? []) as UserRecipe[];
      setOwn(list);
      const paths = list.map((x) => x.photo_path).filter((p): p is string => !!p);
      setPhotos(await recipePhotoUrls(paths));
    }
    setStatus('ready');
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  const all = useMemo<AnyRecipe[]>(() => [...own.map(fromUser), ...withHouseRecipes(builtin)], [own, builtin]);
  const byRef = useMemo(() => new Map(all.map((r) => [r.ref, r])), [all]);
  /** Rezepte, die Wochenplan, Favoriten und Matching speichern können */
  const linkable = useMemo(() => all.filter((r) => !r.pending), [all]);

  async function toggleFav(id: string) {
    const isFav = favs.has(id);
    const next = new Set(favs);
    if (isFav) next.delete(id);
    else next.add(id);
    setFavs(next);
    const res = isFav
      ? await supabase.from('recipe_favorites').delete().eq('user_id', userId).eq('recipe_id', id)
      : await supabase.from('recipe_favorites').insert({ user_id: userId, recipe_id: id });
    if (res.error) {
      setFavs(favs);
      setError(errorText(res.error));
    }
  }

  return { status, error, setError, all, byRef, linkable, builtin, own, ownReady, favs, toggleFav, photos, reload: load };
}

export type RecipesData = ReturnType<typeof useRecipes>;
