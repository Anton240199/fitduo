// Erzeugt supabase/migrations/003_recipes.sql aus data/recipes.json und
// 014_mehr_rezepte.sql aus data/recipes-more.json (FitDuo-Küche, ohne Quelle).
// Aufruf: npm run recipes:sql
import { readFileSync, writeFileSync } from 'node:fs';

const recipes = JSON.parse(readFileSync(new URL('../data/recipes.json', import.meta.url), 'utf8'));
const more = JSON.parse(readFileSync(new URL('../data/recipes-more.json', import.meta.url), 'utf8'));

const CATEGORIES = ['fruehstueck', 'mittag', 'abend', 'snack'];
const TAGS = ['high-protein', 'low-carb', 'vegetarisch', 'vegan', 'meal-prep', 'schnell'];
const HOUSE_SOURCE = 'FitDuo-Küche';

// Plausibilitätsprüfung, damit keine kaputten Daten in die Migration gelangen
const ids = new Set();
for (const r of [...recipes, ...more.map((m) => ({ ...m, source_name: HOUSE_SOURCE, source_url: 'https://house' }))]) {
  const fail = (msg) => { throw new Error(`${r.id ?? '?'}: ${msg}`); };
  if (!/^[a-z0-9-]+$/.test(r.id ?? '')) fail('ungültige id');
  if (ids.has(r.id)) fail('doppelte id');
  ids.add(r.id);
  if (!CATEGORIES.includes(r.category)) fail('unbekannte Kategorie');
  for (const t of r.tags) if (!TAGS.includes(t)) fail(`unbekannter Tag ${t}`);
  if (!r.title || !r.description || !r.emoji || !/^#[0-9A-Fa-f]{6}$/.test(r.color)) fail('Pflichtfeld fehlt');
  if (r.steps.length < 3 || r.steps.length > 6) fail('3 bis 6 Schritte erwartet');
  if (!r.ingredients.length) fail('keine Zutaten');
  if (!(r.time_min > 0 && r.kcal > 0 && r.protein_g >= 0)) fail('Zeit/Nährwerte fehlen');
  if (!/^https:\/\//.test(r.source_url) || !r.source_name) fail('Quelle fehlt');
}

const str = (v) => `'${String(v).replace(/'/g, "''")}'`;
const arr = (list) => `array[${list.map(str).join(', ')}]::text[]`;
const json = (v) => `${str(JSON.stringify(v))}::jsonb`;

const row = (r, sort) =>
  `  (${[
    str(r.id), str(r.title), str(r.category), arr(r.tags), str(r.emoji), str(r.color), str(r.description),
    json(r.ingredients), arr(r.steps), r.time_min, r.kcal, r.protein_g, str(r.source_name), str(r.source_url), sort,
  ].join(', ')})`;
const rows = recipes.map((r, i) => row(r, i + 1));

const sql = `-- FitDuo – Migration 003: Rezept-Empfehlungen
-- Automatisch erzeugt aus data/recipes.json mit "npm run recipes:sql" – nicht von Hand bearbeiten.
-- Voraussetzung: schema.sql (001) und 002 sind ausgeführt.
-- Kann gefahrlos mehrfach ausgeführt werden (Rezepte werden aktualisiert, Favoriten bleiben erhalten).

-- ---------------------------------------------------------------------------
-- Rezepte: für alle eingeloggten Nutzer lesbar, über die App nicht schreibbar
-- ---------------------------------------------------------------------------
create table if not exists public.recipes (
  id           text primary key,
  title        text not null,
  category     text not null check (category in ('fruehstueck', 'mittag', 'abend', 'snack')),
  tags         text[] not null default '{}',
  emoji        text not null,
  color        text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  description  text not null,
  ingredients  jsonb not null,           -- [{ "amount": "80 g", "name": "Haferflocken" }, …] für 2 Portionen
  steps        text[] not null,
  time_min     integer not null check (time_min > 0),
  kcal         integer not null check (kcal > 0),         -- ca. pro Portion
  protein_g    integer not null check (protein_g >= 0),   -- ca. pro Portion
  source_name  text not null,
  source_url   text not null,
  sort         integer not null default 0,
  updated_at   timestamptz not null default now()
);

revoke all on public.recipes from anon, authenticated;
grant select on public.recipes to authenticated;
alter table public.recipes enable row level security;
drop policy if exists "read_all_authenticated" on public.recipes;
create policy "read_all_authenticated" on public.recipes
  for select to authenticated
  using (true);

-- ---------------------------------------------------------------------------
-- Favoriten: jeder sieht und verwaltet nur seine eigenen
-- ---------------------------------------------------------------------------
create table if not exists public.recipe_favorites (
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  recipe_id   text not null references public.recipes (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, recipe_id)
);
select public.apply_private_rls('public.recipe_favorites');

-- ---------------------------------------------------------------------------
-- Daten (${recipes.length} Rezepte)
-- ---------------------------------------------------------------------------
insert into public.recipes
  (id, title, category, tags, emoji, color, description, ingredients, steps, time_min, kcal, protein_g, source_name, source_url, sort)
values
${rows.join(',\n')}
on conflict (id) do update set
  title = excluded.title,
  category = excluded.category,
  tags = excluded.tags,
  emoji = excluded.emoji,
  color = excluded.color,
  description = excluded.description,
  ingredients = excluded.ingredients,
  steps = excluded.steps,
  time_min = excluded.time_min,
  kcal = excluded.kcal,
  protein_g = excluded.protein_g,
  source_name = excluded.source_name,
  source_url = excluded.source_url,
  sort = excluded.sort,
  updated_at = now();
`;

writeFileSync(new URL('../supabase/migrations/003_recipes.sql', import.meta.url), sql, 'utf8');
console.log(`003_recipes.sql geschrieben (${recipes.length} Rezepte)`);

// Die Rezepte der FitDuo-Küche zeigt die App auch ohne diese Migration an.
// Erst mit ihr lassen sie sich als Favorit merken, einplanen und matchen.
const moreRows = more.map((r, i) => row({ ...r, source_name: HOUSE_SOURCE, source_url: '' }, recipes.length + i + 1));
const moreSql = `-- FitDuo – Migration 014: weitere Rezepte (FitDuo-Küche)
-- Automatisch erzeugt aus data/recipes-more.json mit "npm run recipes:sql" – nicht von Hand bearbeiten.
-- Voraussetzung: 003_recipes.sql ist ausgeführt.
-- Optional: Die App zeigt diese Rezepte schon vorher an. Mit der Migration
-- können sie zusätzlich als Favorit gemerkt, eingeplant und gematcht werden.
-- Rein additiv und gefahrlos mehrfach ausführbar.

insert into public.recipes
  (id, title, category, tags, emoji, color, description, ingredients, steps, time_min, kcal, protein_g, source_name, source_url, sort)
values
${moreRows.join(',\n')}
on conflict (id) do update set
  title = excluded.title,
  category = excluded.category,
  tags = excluded.tags,
  emoji = excluded.emoji,
  color = excluded.color,
  description = excluded.description,
  ingredients = excluded.ingredients,
  steps = excluded.steps,
  time_min = excluded.time_min,
  kcal = excluded.kcal,
  protein_g = excluded.protein_g,
  source_name = excluded.source_name,
  source_url = excluded.source_url,
  sort = excluded.sort,
  updated_at = now();
`;
writeFileSync(new URL('../supabase/migrations/014_mehr_rezepte.sql', import.meta.url), moreSql, 'utf8');
console.log(`014_mehr_rezepte.sql geschrieben (${more.length} Rezepte)`);
