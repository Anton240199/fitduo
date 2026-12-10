# FitDuo – Umsetzungsplan

Diese Datei ist der rote Faden für alle weiteren Sessions. Nach jedem größeren Schritt wird sie aktualisiert.
Status: ✅ fertig und getestet · 🟡 in Arbeit / teilweise · ⬜ offen

**Nächster Schritt:** siehe Abschnitt „Nächster Schritt“ ganz unten.

## Bestand (vor diesem Plan, Runden 1–4)

| Bereich | Status | Daten |
| --- | --- | --- |
| Login, Profil, Onboarding | ✅ | `profiles` (001, 002) |
| Aktivitäten (Schnelleintrag, eigene Typen) | ✅ | `activities`, `activity_types` (002) |
| Training: Pläne, Workouts, Satz-Logging, Übungsbibliothek | ✅ | `plans`, `plan_exercises`, `workouts`, `sets` (001), `exercises` (002) |
| Körper, Fotos | ✅ | `body_measurements`, `progress_photos` + Bucket (002) |
| Wir: Vergleich, Wochen-Challenge (nur berechnet), Feed, Anstupsen | ✅ | `nudges` (002) |
| Rezepte (31, nur lesbar), Favoriten | ✅ | `recipes`, `recipe_favorites` (003) |
| Gewohnheiten mit Streaks, Meilensteinen, Heatmap | ✅ | `habits`, `habit_logs`, `berlin_today()` (004) |
| Schritte | ⬜ nur Tabelle | `steps` (002) |

Gemeinsame Bausteine, die neue Features wiederverwenden:

- Datum/Berlin: `berlinToday`, `addDaysB`, `isoWeekday`, `mondayOf`, `daysBetween`, `formatDateB` in `src/lib/habits.ts`
- Streaks über geplante Tage: `src/lib/streaks.ts` (ab Phase 1, auch für Routinen und Supplements)
- Belohnung: `src/lib/confetti.ts` (`burst`, `celebrate`), CSS-Keyframes in `src/index.css`
- Bottom Sheet: Klassen `.sheet-backdrop` / `.sheet`, Schalter `.switch-row`, Segmented `.segmented`
- RLS-Helfer: `apply_standard_rls` (beide lesen), `apply_private_rls` (nur Besitzer)

## Phasen

### Phase 1 – Gesundheit und Dashboard ✅ (2026-12-10)

Migration `005_gesundheit_dashboard.sql` (in Supabase ausgeführt).

| Schritt | Status | Notizen |
| --- | --- | --- |
| Datenmodell + Migration 005 | ✅ | `checkins` (privat), `water_logs` (beide lesen), `supplements` + `supplement_logs` (privat), `routines` + `routine_steps` + `routine_step_logs` (privat, kein UPDATE auf step_logs → App nutzt Insert), Profilspalten `water_goal_ml`, `steps_goal`, `dashboard_layout` |
| Logik + Unit-Tests (Vitest) | ✅ | `streaks.ts`, `checkins.ts`, `water.ts`, `supplements.ts`, `routines.ts`, `dashboard.ts`; 30 Tests in `src/lib/phase1.test.ts` |
| Datenschicht | ✅ | `src/lib/useHealth.ts` (ein paralleler Ladevorgang, optimistisch mit Rollback, Event `fitduo:habit-logs` hält Gewohnheiten und Routinen synchron) |
| Daily Check-in | ✅ | `components/health/Checkin.tsx` |
| Trinktracker | ✅ | `components/health/Water.tsx` |
| Supplements | ✅ | `components/health/Supplements.tsx`; Gewohnheitslogik als generisches `dayStreak` wiederverwendet |
| Routinen | ✅ | `components/health/Routines.tsx` (Editor, geführter Modus mit Timestamp-Timer, Streak, Verknüpfungen) |
| Dashboard auf „Heute“ | ✅ | `components/DashboardEditor.tsx`, Registry `lib/dashboard.ts`. Widgets späterer Phasen (gemeinsame Ziele, Insights, Mahlzeiten, Glow-up) werden erst registriert, wenn das Feature fertig ist. |
| Schritte-Widget | ✅ | `components/health/Steps.tsx` (manuell; Vollausbau in Phase 3) |
| Lazy Loading | ✅ | Training, Rezepte, Fortschritt, Wir, Profil als eigene Chunks |
| Getestet im Browser | ✅ | 320/375/390/430 px, Testkonto (gelöscht). **Nicht** auf einem echten iPhone getestet. |

Offen/bewusst verschoben: Check-in-/Wasser-Auswertung als eigener Bereich in „Fortschritt“ (aktuell als Sheets an den Widgets); Drag-and-drop (Hoch/Runter-Buttons umgesetzt).

### Phase 2 – Krafttraining ⬜

Satzpausentimer (Timestamp-basiert), Progressive Overload (regelbasiert, mit Begründung), PRs (inkl. geschätztem 1RM), Muskelgruppen-Heatmap (eigene SVG), Trainingskalender (gemeinsame Kalender-Struktur, später auch für Phase 5), Trainingsanalyse, Übungsalternativen, Plan-Generator.
Abhängigkeiten: `exercises` braucht primäre/sekundäre Muskelgruppen, Equipment, Bewegungsmuster; `sets` braucht `is_warmup`, optional `rpe`/`rir`; Kalender-Tabelle `calendar_events`.

### Phase 3 – Laufen und Schritte ⬜

Lauftracker auf `activities` (Lauftyp, Höhenmeter, Puls als neue Spalten), Rekorde nur aus echten Distanzen. Schritte-Vollausbau, Apple-Health-Import per Kurzbefehl über eine Supabase Edge Function mit gehashtem, widerrufbarem Import-Token.

### Phase 4 – Ernährung ⬜

Wochen-Speiseplan, Einkaufsliste (Einheiten zusammenfassen), eigene Rezepte (Foto komprimiert), Rezept-Matching (Swipe, Match nur bei beidseitigem Herz).

### Phase 5 – Gemeinsam ⬜

Gemeinsame Ziele, individuelle Challenges (bestehende Wochen-Challenge erweitern), gemeinsamer Streak, Reaktionen im Feed, Fitness-Bingo, gemeinsamer Aktivitätskalender, Duell-Modus (normalisierte Zielerreichung).

### Phase 6 – Glow-up-Modus ⬜

Programme 14/30/90 Tage auf Basis von Gewohnheiten, Routinen, Fotos, Aktivitäten.

### Phase 7 – Auswertungen ⬜

Smart Insights (getestete Regeln), Wochenreport, Monatsrückblick als Story mit Bild-Export.

### Phase 8 – Benachrichtigungen ⬜

Web Push (VAPID, Edge Functions, pg_cron) mit ehrlichem Fallback auf In-App-Übersicht.

## Testen

- `npm run build` (TypeScript strict + Vite)
- `npm test` (Vitest, Unit-Tests in `src/lib/*.test.ts`)
- Kein ESLint im Projekt; TypeScript `strict` + `noUnusedLocals` übernehmen die statische Prüfung.
- Viewports 320/375/390/430 px im Browser-Panel. **Nicht** auf einem echten iPhone getestet.

## Nächster Schritt

**Phase 2 – Krafttraining**, beginnend mit:
1. Code von `TrainingPage.tsx`, `ActiveWorkout.tsx`, `PlanEditor.tsx`, `ExerciseLibrary.tsx` lesen
2. Migration `006_krafttraining.sql`: `exercises` um Muskelgruppen (primär/sekundär), Equipment, Bewegungsmuster, Ort, Level erweitern; `sets` um `is_warmup`, `rpe`, `rir`; `plan_exercises` um Pausenzeit, Zielbereich; `calendar_events` (gemeinsame Kalenderstruktur, später auch für Phase 5)
3. Satzpausentimer (Timestamp), dann Progressive Overload und PR-Erkennung mit Tests

### Archiv: Zwischenstand vor Abschluss von Phase 1

Stand 2026-12-10 (Session unterbrochen, nichts committet):

- ✅ Migration 005 geschrieben **und in Supabase ausgeführt** (Policies: checkins 4, water_logs 4, supplements 3, supplement_logs 4, routines 3, routine_steps 3, routine_step_logs 3)
- ✅ Logik: `src/lib/streaks.ts`, `checkins.ts`, `water.ts`, `supplements.ts`, `routines.ts`, `dashboard.ts`; Tests `src/lib/phase1.test.ts` (29 grün, `npm test`, Vitest installiert)
- ✅ Datenschicht `src/lib/useHealth.ts`; HabitsToday meldet/empfängt Änderungen über `notifyHabits`/`HABITS_CHANGED`
- 🟡 UI geschrieben, aber **noch nicht eingebunden und nicht gebaut**: `src/components/Sheet.tsx`, `health/Checkin.tsx`, `health/Water.tsx`, `health/Supplements.tsx`
- ⬜ Offen in Phase 1:
  1. `health/Routines.tsx` (Widget, Editor mit Hoch/Runter und Verknüpfungen, geführter Modus mit Timestamp-Timer, Abschlussanimation, Streak)
  2. `health/Steps.tsx` (Tageswert, Ring, manuelle Eingabe, `profiles.steps_goal`)
  3. Partner-Aktivität-Widget, Dashboard-Editor-Sheet (Switch + Hoch/Runter + Standard wiederherstellen, speichert `profiles.dashboard_layout`)
  4. TodayPage auf Widget-Registry umbauen (`resolveLayout`), `onProfile`-Callback aus App.tsx für Wasserziel/Layout
  5. CSS für neue Klassen (glass, scale, checkin-chips, intake, entry-list, bars, quick-row, sheet-actions, row-between, align-end, date-mini, wk-dot.part/.open, dots)
  6. Lazy Loading der großen Seiten in App.tsx
  7. `npm run build`, Viewports 320/375/390/430, README, Commit + Push
