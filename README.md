# FitDuo

Private Fitness-PWA für zwei Personen. Vite + React + TypeScript, Supabase (Login + Postgres), Hosting auf GitHub Pages. Alles läuft im kostenlosen Tier.

**Funktionen:** Login/Registrierung per E-Mail, Profil mit Zielen, Trainingspläne, Workouts mit Satz-Logging (Werte vom letzten Mal als Vorgabe), Trainingsverlauf. Installierbar auf dem iPhone über „Zum Home-Bildschirm“.

---

## Was du manuell tun musst

### 1. Supabase-Projekt anlegen

1. Auf [supabase.com](https://supabase.com) kostenlos registrieren und ein **neues Projekt** anlegen (Free Plan, Region z. B. Frankfurt).
2. Links **SQL Editor** öffnen → **New query**.
3. Den kompletten Inhalt von [`supabase/schema.sql`](supabase/schema.sql) hineinkopieren und **Run** klicken. Es muss „Success“ erscheinen.

### 2. Keys in `.env` eintragen

1. In Supabase: **Project Settings → API** (bzw. **Data API / API Keys**).
2. **Project URL** und den **anon public** Key kopieren.
3. Im Projektordner die Datei `.env.example` kopieren und in `.env` umbenennen, dann eintragen:

   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```

4. Dev-Server (neu) starten:

   ```
   npm install
   npm run dev
   ```

   Die App läuft dann unter http://localhost:5173.

> Der anon-Key ist öffentlich gedacht. Die Daten schützt die Row Level Security aus `schema.sql`.

### 3. Auth in Supabase einstellen

Unter **Authentication → URL Configuration**:

- **Site URL:** deine spätere GitHub-Pages-Adresse, z. B. `https://DEIN-NAME.github.io/fitduo/`
- **Redirect URLs:** zusätzlich `http://localhost:5173/` eintragen

Damit funktioniert der Bestätigungslink aus der Registrierungs-Mail.

*(Optional, einfacher: Unter **Authentication → Sign In / Providers → Email** „Confirm email“ ausschalten. Dann ist man nach der Registrierung sofort eingeloggt.)*

### 4. Beide Konten anlegen und Registrierung schließen

1. Beide Personen registrieren sich in der App.
2. Danach in Supabase unter **Authentication → Sign In / Providers** die Option **„Allow new users to sign up“** ausschalten. So kann sich niemand Drittes mehr registrieren.

### 5. GitHub Pages aktivieren

1. Auf GitHub ein neues Repository anlegen (darf privat sein, sofern dein Account Pages für private Repos erlaubt; sonst öffentlich – die Keys stehen nicht im Code).
2. Code hochladen (Branch `main`).
3. Im Repository: **Settings → Secrets and variables → Actions → New repository secret**, zwei Secrets anlegen:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. **Settings → Pages → Build and deployment → Source: „GitHub Actions“** auswählen.
5. Unter **Actions** den Workflow „Deploy auf GitHub Pages“ abwarten (oder per „Run workflow“ starten). Danach läuft die App unter `https://DEIN-NAME.github.io/REPO-NAME/`.
6. Diese Adresse in Supabase als **Site URL** eintragen (siehe Schritt 3).

### 6. Auf dem iPhone installieren

Die GitHub-Pages-Adresse in **Safari** öffnen → Teilen-Symbol → **„Zum Home-Bildschirm“**.

---

## Befehle

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Dev-Server (auch im WLAN erreichbar) |
| `npm run build` | Produktions-Build nach `dist/` |
| `npm run preview` | Build lokal ansehen |

## Datenbank erweitern

Am Ende von `supabase/schema.sql` stehen auskommentierte Vorlagen für `weights`, `meals`, `steps` und `challenges`. Kommentar entfernen und im SQL Editor ausführen. Jede neue Tabelle mit einer Spalte `user_id` bekommt mit

```sql
select public.apply_standard_rls('public.meine_tabelle');
```

dieselben Regeln: beide dürfen alles lesen, jeder schreibt nur seine eigenen Daten.
