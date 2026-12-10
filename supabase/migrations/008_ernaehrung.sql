-- =====================================================================
-- FitDuo – Migration 008: Ernährung
-- (eigene Rezepte mit Foto, Wochen-Speiseplan, gemeinsame Einkaufsliste,
--  Rezept-Matching per Swipe)
--
-- Im Supabase SQL Editor komplett ausführen. Kann gefahrlos erneut
-- ausgeführt werden. Ändert keine bestehenden Daten.
--
-- Sichtbarkeit:
--   * user_recipes, meal_plan: beide lesen, jeder schreibt nur eigene
--   * shopping_items: gemeinsame Liste – beide lesen, ergänzen, abhaken
--   * recipe_swipes: nur ich selbst. Der Partner erfährt nur gemeinsame
--     Herzen über recipe_matches(), nie ein „Nein“.
--   * Storage-Bucket recipe-photos: beide lesen, jeder schreibt in seinen
--     eigenen Ordner
-- =====================================================================

-- ---------------------------------------------------------------------
-- user_recipes: eigene Rezepte (gleiche Form wie recipes)
-- ---------------------------------------------------------------------
create table if not exists public.user_recipes (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title        text not null check (length(trim(title)) between 1 and 80),
  category     text not null check (category in ('fruehstueck', 'mittag', 'abend', 'snack')),
  tags         text[] not null default '{}'
               check (tags <@ array['high-protein', 'low-carb', 'vegetarisch', 'vegan', 'meal-prep', 'schnell']::text[]),
  emoji        text not null default '🍽️' check (length(emoji) <= 16),
  description  text not null default '' check (length(description) <= 300),
  ingredients  jsonb not null default '[]'::jsonb
               check (jsonb_typeof(ingredients) = 'array' and jsonb_array_length(ingredients) <= 40),
  steps        text[] not null default '{}' check (cardinality(steps) <= 30),
  servings     smallint not null default 2 check (servings between 1 and 12),
  time_min     integer check (time_min is null or time_min between 1 and 1440),
  kcal         integer check (kcal is null or kcal between 1 and 5000),        -- ca. pro Portion
  protein_g    integer check (protein_g is null or protein_g between 0 and 500), -- ca. pro Portion
  photo_path   text check (photo_path is null or length(photo_path) <= 200),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists user_recipes_user_idx on public.user_recipes (user_id);
drop trigger if exists user_recipes_updated_at on public.user_recipes;
create trigger user_recipes_updated_at
  before update on public.user_recipes
  for each row execute function public.set_updated_at();
select public.apply_standard_rls('public.user_recipes');

-- ---------------------------------------------------------------------
-- meal_plan: Wochen-Speiseplan (eingebautes Rezept, eigenes Rezept oder
-- freier Text wie „Essen gehen“)
-- ---------------------------------------------------------------------
create table if not exists public.meal_plan (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  plan_date       date not null check (plan_date between date '2020-01-01' and date '2100-12-31'),
  meal            text not null check (meal in ('fruehstueck', 'mittag', 'abend', 'snack')),
  recipe_id       text references public.recipes (id) on delete cascade,
  user_recipe_id  uuid references public.user_recipes (id) on delete cascade,
  title           text check (title is null or length(trim(title)) between 1 and 80),
  servings        smallint not null default 2 check (servings between 1 and 12),
  note            text check (note is null or length(note) <= 200),
  created_at      timestamptz not null default now(),
  constraint meal_plan_one_source check (num_nonnulls(recipe_id, user_recipe_id, title) = 1)
);
create index if not exists meal_plan_user_date_idx on public.meal_plan (user_id, plan_date);
select public.apply_standard_rls('public.meal_plan');

-- ---------------------------------------------------------------------
-- shopping_items: gemeinsame Einkaufsliste
-- ---------------------------------------------------------------------
create table if not exists public.shopping_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 80),
  amount      text not null default '' check (length(amount) <= 80),
  source      text not null default 'manuell' check (source in ('manuell', 'plan')),
  week_start  date,
  checked     boolean not null default false,
  checked_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists shopping_items_created_idx on public.shopping_items (created_at);

grant select, insert, update, delete on public.shopping_items to authenticated;
alter table public.shopping_items enable row level security;
drop policy if exists "read_all_authenticated" on public.shopping_items;
drop policy if exists "insert_own" on public.shopping_items;
drop policy if exists "update_shared" on public.shopping_items;
drop policy if exists "delete_shared" on public.shopping_items;
create policy "read_all_authenticated" on public.shopping_items
  for select to authenticated using (true);
create policy "insert_own" on public.shopping_items
  for insert to authenticated with check (user_id = (select auth.uid()));
-- Gemeinsame Liste: beide dürfen abhaken und entfernen (wie beim Lesen: alle angemeldeten Nutzer der App)
create policy "update_shared" on public.shopping_items
  for update to authenticated using (true) with check (true);
create policy "delete_shared" on public.shopping_items
  for delete to authenticated using (true);

-- Ersteller darf beim Abhaken nicht verändert werden
create or replace function public.shopping_items_keep_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.user_id := old.user_id;
  new.created_at := old.created_at;
  return new;
end;
$$;
drop trigger if exists shopping_items_keep_owner on public.shopping_items;
create trigger shopping_items_keep_owner
  before update on public.shopping_items
  for each row execute function public.shopping_items_keep_owner();

-- ---------------------------------------------------------------------
-- recipe_swipes: Herz oder Nein pro Rezept (privat)
-- ---------------------------------------------------------------------
create table if not exists public.recipe_swipes (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  recipe_id       text references public.recipes (id) on delete cascade,
  user_recipe_id  uuid references public.user_recipes (id) on delete cascade,
  ref             text generated always as (coalesce(recipe_id, 'u:' || user_recipe_id::text)) stored,
  liked           boolean not null,
  created_at      timestamptz not null default now(),
  constraint recipe_swipes_one_recipe check (num_nonnulls(recipe_id, user_recipe_id) = 1),
  constraint recipe_swipes_unique unique (user_id, ref)
);
select public.apply_private_rls('public.recipe_swipes');

-- Gemeinsame Herzen: Rezepte, die ich UND jemand anderes mit Herz markiert hat.
create or replace function public.recipe_matches()
returns table (ref text, matched_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select mine.ref, greatest(mine.created_at, max(other.created_at)) as matched_at
  from public.recipe_swipes mine
  join public.recipe_swipes other
    on other.ref = mine.ref and other.user_id <> mine.user_id and other.liked
  where mine.user_id = auth.uid() and mine.liked
  group by mine.ref, mine.created_at
  order by matched_at desc;
$$;
revoke execute on function public.recipe_matches() from public, anon;
grant execute on function public.recipe_matches() to authenticated;

-- ---------------------------------------------------------------------
-- Storage: Fotos eigener Rezepte (JPEG, max. 1 MB, Ordner = user_id)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-photos', 'recipe-photos', false, 1048576, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'];

drop policy if exists "recipe_photos_select" on storage.objects;
drop policy if exists "recipe_photos_insert" on storage.objects;
drop policy if exists "recipe_photos_update" on storage.objects;
drop policy if exists "recipe_photos_delete" on storage.objects;
create policy "recipe_photos_select" on storage.objects
  for select to authenticated using (bucket_id = 'recipe-photos');
create policy "recipe_photos_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'recipe-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "recipe_photos_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'recipe-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "recipe_photos_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'recipe-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Kontrolle
select
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'user_recipes') as user_recipes,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'meal_plan') as meal_plan,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'shopping_items') as shopping_items,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'recipe_swipes') as recipe_swipes,
  (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'recipe_photos_%') as photo_policies;
