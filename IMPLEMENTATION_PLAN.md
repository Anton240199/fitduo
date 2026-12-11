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

### Phase 2 – Krafttraining ✅ (2026-12-10)

Migration `006_krafttraining.sql` (in Supabase ausgeführt; nur additive Spalten mit Standardwerten + neue Tabelle).

| Schritt | Status | Notizen |
| --- | --- | --- |
| Datenmodell + Migration 006 | ✅ | `exercises` + primary/secondary_muscles, equipment, pattern, location; `plan_exercises` + rest_seconds, rep_min, rep_max; `sets` + is_warmup, rpe (RIR bewusst weggelassen: aus RPE ableitbar); `calendar_events` (beide lesen) |
| Übungskatalog | ✅ | `src/lib/exerciseCatalog.ts`: 56 Übungen im Code (kostenlos, offline), Namenserkennung inkl. Aliase, Alternativen, Gewichtssprünge |
| Logik + Tests | ✅ | `src/lib/strength.ts`; 27 Tests in `src/lib/phase2.test.ts` (gesamt 57) |
| Satzpausentimer | ✅ | Zeitstempel in localStorage pro Workout, übersteht Neuladen; ±15 s, überspringen, Vibration |
| Progressive Overload | ✅ | Doppelte Progression mit Begründung, „Übernehmen“ |
| Aufwärmsätze, RPE | ✅ | Zählen nicht für Rekorde/Volumen/Progression |
| PRs | ✅ | Gewicht, e1RM, Wdh. bei Gewicht, Satzvolumen; nach Neuladen neu berechnet; Zusammenfassung am Ende |
| Übungsalternativen | ✅ | Tauschen im laufenden Workout (bleibt nach Neuladen über plan_exercise_id erhalten) |
| Plan-Generator | ✅ | 2–5 Tage, Studio/Zuhause, Level, Ziel; optional 4 Wochen Kalendertermine |
| Trainingskalender | ✅ | Monatsansicht, erledigt aus `workouts` (kein Doppel-Log), geplant/Ruhetag/Termin, „Starten“ am Tag |
| Analyse + Muskel-Heatmap | ✅ | 8 Wochen Sätze/Tonnage/Workouts, eigene SVG-Figur vorne/hinten, Verlauf und Bestwerte pro Übung |
| Eigene Übungen | ✅ | Muskeln (Haupt/Neben), Equipment, Bewegung, Ort; Übungsliste mit Muskelfilter |
| Getestet im Browser | ✅ | 320/375/430 px, Testkonto (gelöscht). **Nicht** auf einem echten iPhone getestet. |

Bewusst offen: Kalender zeigt nur eigene Einträge (Partner-Ansicht folgt in Phase 5); Kalenderzellen sind bei 320 px ca. 36 px breit (Höhe 44 px); keine Übungsvideos/-bilder.

### Phase 3 – Laufen und Schritte ✅ (2026-12-10)

Migration `007_laufen_schritte.sql` (in Supabase ausgeführt; rein additiv).

| Schritt | Status | Notizen |
| --- | --- | --- |
| Migration 007 | ✅ | `activities` + duration_sec, run_type, elevation_m, avg_hr; `steps` + source; `import_tokens` (nur Hash, nur Besitzer liest); Funktionen create/revoke_import_token, import_steps |
| Lauflogik + Tests | ✅ | `src/lib/running.ts`: Zeit-Eingabe, Pace, Rekorde nur aus echten Distanzen (D bis D + 3 %), längster Lauf, schnellste Pace ab 3 km, Wochenkilometer |
| Schritte-Logik + Tests | ✅ | `src/lib/steps.ts`: Reihe mit Lücken (null ≠ 0), Durchschnitt, Zieltage, Serie, Bestwert; 19 Tests in `src/lib/phase3.test.ts` (gesamt 76) |
| Lauf-UI | ✅ | Training → Laufen: Statistik, Wochenbalken, Rekorde, Liste, Bearbeiten, Löschen mit Rückgängig; Schnelleintrag „Joggen“ nutzt dasselbe Formular (keine zweite Datenquelle) |
| Schritte-Vollausbau | ✅ | Widget mit Serie und Herkunft, Verlauf 7/30 Tage mit Ziellinie |
| Kurzbefehl-Import | ✅ | Ohne Edge Function: `security definer`-Funktion `import_steps` per REST mit anon-Key + persönlichem Schlüssel; getestet: gültig 200, falsch/widerrufen 403, Datum/Grenzen 400, Tabelle ohne Login nicht lesbar |
| Getestet im Browser | ✅ | 320/375/390/430 px, Testkonto (gelöscht). **Nicht** auf einem echten iPhone getestet, Kurzbefehl nicht real durchgespielt. |

Abweichung vom Plan: statt Edge Function eine Postgres-Funktion (weniger bewegliche Teile, kein Deploy, gleiche Sicherheit: Hash, Widerruf, nur Schritte). Bewusst offen: Läufe erscheinen noch nicht im Trainingskalender (kommt mit dem gemeinsamen Kalender in Phase 5); keine GPS-Aufzeichnung (bewusst, nur Eintragen); keine Rate-Begrenzung für import_steps über die Supabase-Grenzen hinaus.

### Phase 4 – Ernährung ✅ (2026-12-10)

Migration `008_ernaehrung.sql` (in Supabase ausgeführt; rein additiv).

| Schritt | Status | Notizen |
| --- | --- | --- |
| Migration 008 | ✅ | `user_recipes` (beide lesen, Besitzer schreibt), `meal_plan` (genau eins von Rezept/eigenem Rezept/Freitext), `shopping_items` (gemeinsam bearbeitbar, Besitzer bleibt per Trigger), `recipe_swipes` (privat), `recipe_matches()` (nur beidseitige Herzen), privater Bucket `recipe-photos` (1 MB, JPEG, Schreiben nur im eigenen Ordner) |
| Logik + Tests | ✅ | `src/lib/nutrition.ts`: Mengen parsen (g/kg, ml/l, EL, TL, Stück, Brüche), Einkaufsliste zusammenfassen und auf Portionen umrechnen, Tagesnährwerte, Swipe-Reihenfolge; 14 Tests in `src/lib/phase4.test.ts` (gesamt 90) |
| Datenschicht | ✅ | `src/lib/useRecipes.ts`: eingebaute + eigene Rezepte als eine Liste (`AnyRecipe`), Favoriten, signierte Foto-URLs |
| Rezepte-UI | ✅ | Bestehende Liste/Filter/Favoriten/Zielbezug unverändert, plus eigene Rezepte, Foto, „In den Wochenplan“, Bearbeiten/Löschen nur für Besitzer |
| Wochenplan | ✅ | Wochennavigation, Tageskarten, Eintragen per Sheet (Rezeptsuche oder Freitext, Portionen), Entfernen mit Rückgängig, Plan des Partners einblendbar |
| Einkaufsliste | ✅ | Aus dem Plan erzeugen (ersetzt nur eigene offene Plan-Einträge der Woche), manuell ergänzen, abhaken (wer hat abgehakt), „Vorrat prüfen“, Erledigte entfernen mit Rückgängig, neu laden beim Zurückkehren in die App |
| Matching | ✅ | Kartenstapel (Partner-Rezepte zuerst), Wischen per Zeiger oder Knöpfe, Konfetti + Hinweis bei Match, Rückgängig, Match-Liste, „Nein“-Rezepte erneut zeigen |
| Getestet im Browser | ✅ | Zwei Testkonten (gelöscht inkl. Foto): Rezept mit Foto (560 → 107 KB), Plan, Einkaufsliste (3 statt 2 Portionen korrekt umgerechnet), Match nur bei beidseitigem Herz, fremde Swipes nicht lesbar; 320/375/390/430 px ohne Überlauf. **Nicht** auf einem echten iPhone getestet. |

Bewusst offen / Grenzen: keine Live-Synchronisation (Einkaufsliste lädt beim Öffnen, Zurückkehren und per „Aktualisieren“); Mengen ohne erkennbare Einheit („1 Dose (400 g)“, „je 1 TL“) werden nicht verrechnet, sondern als Text übernommen; Rückgängig beim Entfernen erledigter Einträge legt sie als eigene Einträge wieder an; Wochentag-Auswahl im Sheet ist bei 320 px pro Tag nur 38 px breit (52 px hoch).

### Phase 5 – Gemeinsam ✅ (2026-12-11)

Migration `009_gemeinsam.sql` (in Supabase ausgeführt; additiv, bestehende Termine unverändert).

| Schritt | Status | Notizen |
| --- | --- | --- |
| Migration 009 | ✅ | `calendar_events` um gemeinsame Termine erweitert (Art, Uhrzeit, Dauer, Ort, Einladung, Serie, Erinnerung; Guard-Trigger), `activities.shared_event_id`, `shared_goals`, `challenges` (Statuswechsel per Trigger geprüft, kein Löschen), `streak_requirements` (max. 3), `streak_pauses` (max. 4/Monat), `feed_reactions` (eine pro Eintrag), `bingo_cards`/`bingo_marks`; Funktionen `respond_calendar_invite`, `complete_shared_event`, `reopen_shared_event`, `together_status`, `daily_metrics` |
| Logik + Tests | ✅ | `src/lib/together.ts`: Quellen-Summen (gemeinsame Termine einmal), Zielstatus, gemeinsamer Streak mit Pausen, Duell-Wertung (normalisiert, max. 100 %), Bingo-Linien, Reaktions-Aktion, Terminserien, Erinnerungen; 19 Tests in `src/lib/phase5.test.ts` (gesamt 109) |
| Wochen-Challenge | ✅ | Bestehende Logik unverändert, zusätzlich Kilometer |
| Übersicht / Feed | ✅ | „Für dich“, Streak-Karte, Feed beider Personen mit Reaktionen (optimistisch, bei Fehler zurückgesetzt), 👫 für gemeinsame Aktivitäten |
| Ziele, Challenges, Duelle | ✅ | Anlegen per Sheet, Einladung annehmen/ablehnen/zurückziehen, Live-Stand, automatisches Ende mit Ergebnis, Feier einmalig, Abbrechen (Ziele mit Rückgängig), Verlauf |
| Kalender | ✅ | Einladen, Zusagen/Absagen, Verschieben (setzt Einladung zurück), Löschen mit Rückgängig, Serien, Nachtragen/„Fiel aus“, Abschließen erzeugt Aktivitäten für alle Zusagen, Zurücknehmen bis 7 Tage; Termine auch im Trainingskalender |
| Bingo | ✅ | Gemeinsame und persönliche Karte, Standardaufgaben, Felder anpassen, Linien/volle Karte mit Animation, Verlauf |
| Getestet im Browser | ✅ | Zwei Testkonten (danach gelöscht): Streak-Anforderungen + Pausentag, Duell-Einladung → Annahme → Live-Stand, Einladung zum Spaziergang → Zusage → Abschluss (2 Aktivitäten) → Zurücknehmen (0), km-Ziel zählt den gemeinsamen Spaziergang einmal (5 + 3,5 = 8,5 km), Bingo-Spalte mit Animation, Partner hakt auf der gemeinsamen Karte mit ab, Reaktion setzen/wechseln/entfernen und beim Partner sichtbar, Negativtests (eigene Einladung annehmen → abgelehnt); 320/375/390/430 px ohne Überlauf oder zu kleine Ziele. **Nicht** auf einem echten iPhone getestet. |

Bewusst offen / Grenzen: Erinnerungen nur in der App („Für dich“), Push folgt in Phase 8; keine Live-Synchronisation (Laden beim Öffnen/Zurückkehren); Streak-Anforderungen werden rückwirkend mit dem aktuellen Satz ausgewertet, der Streak beginnt erst, wenn beide Anforderungen haben; archivierte Gewohnheiten zählen in Ziel- und Duellwerten nicht mehr; Duell „Wochenziele“ rechnet X-mal-pro-Woche-Gewohnheiten anteilig auf Tage um; Zielfortschritt wird beim Öffnen berechnet (ein Ziel wird als erreicht markiert, sobald jemand den Bereich öffnet).

### Phase 6 – Glow-up-Modus ✅ (2026-12-11)

Migration `010_glowup.sql` (in Supabase ausgeführt; additiv, Ergebnis `policies 19 · functions 6`).

| Schritt | Status | Notizen |
| --- | --- | --- |
| Migration 010 | ✅ | `glowup_programs` (ein aktives Programm pro Person, Start heute−30 bis heute+60, Länge/Start nach Beginn fest, Beenden setzt `ended_on`, Rückgängig nur am selben Tag), `glowup_pauses` (eine offene Pause, Beginn heute, Ende gestern), `glowup_tasks` (max. 12, Art eigen/gewohnheit/routine/aktivitaet/schritte/wasser/checkin, Verknüpfung nur mit eigenen Gewohnheiten/Routinen), `glowup_task_logs` (nur eigene Aufgaben, nur heute/gestern), `glowup_reflections` (eine pro Woche); alle privat mit Guard-Triggern. Funktionen `routine_complete`, `glowup_status` (wertet verknüpfte Aufgaben live aus, nichts doppelt gespeichert); `together_status` korrigiert |
| Logik + Tests | ✅ | `src/lib/glowup.ts`: Zeitleiste mit Pausen, Aufgaben pro Tag, 80-%-Regel, Programm-Serie, Kalender, fällige Reflexionen, Abschlussübersicht, Vorschläge, Startoptionen, Texte; 17 Tests in `src/lib/phase6.test.ts` (gesamt 126) |
| Programm anlegen | ✅ | Vier Schritte im Sheet: Dauer + Start + Name/Symbol, Bereiche, Aufgaben (Vorschläge, Verknüpfen, eigene), Ziele |
| Ansicht | ✅ | Fortschritt → „✨ Glow-up“: Kopf mit Ring, Tag X von N, Serie, Pausentage; Aufgaben heute/gestern; Kalender mit Legende; Ziele; Vorher/Nachher; Reflexionen; Aufgaben anpassen; Pausieren/Fortsetzen; Beenden mit Bestätigung und Rückgängig; automatischer Abschluss mit Feier; Abschlussübersicht und frühere Programme |
| Dashboard | ✅ | Widget „Glow-up-Fortschritt“ (lazy geladen, Start-Bundle unverändert), Abhaken direkt, „Mehr“ öffnet den Bereich |
| Getestet im Browser | ✅ | Testkonto (danach gelöscht): Programm mit Vorschlägen, verknüpfter Gewohnheit, Routine und eigener Aufgabe; Schrittziel/Gewohnheit/Routine zählen automatisch (Routine erst, wenn auch der verknüpfte Check-in-Schritt erledigt ist); Abhaken mit 80-%-Feier; Pausieren/Fortsetzen; Reflexion bearbeiten; Widget abhaken und „Mehr“; Beenden → Übersicht → Rückgängig; Negativtests (Abhaken verknüpfter Aufgabe, altes Datum, zweites aktives Programm → abgelehnt); 320/375/390/430 px ohne Überlauf. **Nicht** auf einem echten iPhone getestet. |

Bewusst offen / Grenzen: Ein Tag gilt ab 80 % der geplanten Aufgaben als geschafft; verknüpfte Aufgaben werden live aus den Quelldaten ausgewertet (eine später archivierte Gewohnheit/Routine zählt anhand ihrer vorhandenen Einträge weiter); Abhaken eigener Aufgaben nur heute/gestern; Reflexions-Hinweis erscheint nach jeder vollen Programmwoche (Woche kann auch später nachgeholt werden), nur in der App, kein Push; Glow-up ist rein privat (keine Partneransicht); Vorher-/Nachher-Fotos werden nur aus vorhandenen Fortschrittsfotos gewählt; Wochentags-Chips im Aufgaben-Sheet bei 320 px 36 px breit (46 px hoch).

### Phase 7 – Auswertungen ✅ (2026-12-11)

Keine Migration nötig: alles wird beim Öffnen aus vorhandenen Tabellen und `daily_metrics` berechnet, nichts gespeichert (nächste Migration bleibt `011_…sql`).

| Schritt | Status | Notizen |
| --- | --- | --- |
| Logik + Tests | ✅ | `src/lib/insights.ts`: Datensatz-Typen, Schritte/Wasser/Gewohnheitsquote/Routinen, Rekorde im Zeitraum, stärkste Übung, ISO-Kalenderwoche, 13 typisierte Insight-Regeln (je mit Mindestdatenmenge, Schlüssel pro Zeitraum gegen Wiederholungen, Relevanz), Wochenreport mit Positives, Potenzial, Vorwochenvergleich und Highlight; `src/lib/story.ts`: Monatsrückblick persönlich/gemeinsam, nur Seiten mit Daten; 20 Tests in `src/lib/phase7.test.ts` (gesamt 146) |
| Datenschicht | ✅ | `src/lib/useInsights.ts`: alle Abfragen parallel, fehlende Tabellen zählen als leer, 2-Minuten-Cache (Widget und Bereich laden nicht doppelt), neu laden beim Zurückkehren in die App, kein Polling; ausgeblendete Insights in localStorage |
| Oberfläche | ✅ | Fortschritt → „📊 Auswertung“: Insights (ausblenden mit Rückgängig, wieder zeigen), Wochenreport mit Wochenwechsel und Verlauf, Monatsrückblick; Widget „Für dich entdeckt“ (anfangs „Smart Insights“) auf Heute (max. 3, lazy geladen, ohne Treffer unsichtbar) |
| Story + Bild | ✅ | Vollbild, Fortschrittsbalken, Wischen/Buttons/Pfeiltasten, Animationen < 1,5 s (bei „Bewegung reduzieren“ aus), Export als 1080×1350-PNG per Canvas (Teilen, sonst Download), keine zusätzliche Bibliothek |
| Getestet im Browser | ✅ | Zwei Testkonten mit 6 Wochen Daten (danach gelöscht): Widget zeigt die 3 relevantesten Insights (Rekorde, Schritte-Trend, Trainingskonstanz), Ausblenden + Rückgängig, Bereich mit 6 Insights inkl. vorsichtig formulierter Schlaf-Energie-Beobachtung, laufende und abgeschlossene Woche mit Vorwochenvergleich, Verlauf, Story November persönlich (9 Seiten) und gemeinsam (7 Seiten, ohne private Werte), Wischen, Bild gerendert und geprüft (ohne Download); 320/375/390/430 px ohne Überlauf oder zu kleine Ziele. **Nicht** auf einem echten iPhone getestet; Teilen-Dialog nicht ausgelöst. |

Bewusst offen / Grenzen: Gewohnheiten zählen über `daily_metrics` nur nicht archivierte; Läufe zählen nur Typ „Joggen“/„Laufen“; Insights ausgeblendet pro Gerät (nicht synchronisiert); Wochenreport-Verlauf 8 Wochen, Rückblick bis 12 Monate zurück; gemeinsame Ziele mit Quelle „Gerichte“ fehlen in Insights und Wochenreport (Speiseplan wird dafür nicht geladen); Rekorde berücksichtigen Workouts bis ein Jahr vor dem Zeitraum; Bild-Export nutzt die Systemschrift.

### Phase 8 – Benachrichtigungen ✅ (2026-12-11)

Migration `011_benachrichtigungen.sql` und Edge Function `push-dispatch` – beide im Projekt ausgeführt bzw. bereitgestellt.

| Schritt | Status | Notizen |
| --- | --- | --- |
| Machbarkeit (Free-Tier) | ✅ | pg_cron + pg_net rufen die Function jede Minute auf (~43 000 Aufrufe/Monat, Limit 500 000); Web Push ohne Bibliothek mit WebCrypto; VAPID-Schlüssel erzeugt die Function selbst (Tabelle `push_keys`, für App-Nutzer gesperrt) – kein Secret nötig, kein service_role-Key in Dateien |
| Migration 011 | ✅ | `notification_settings`, `push_subscriptions` (Anlegen nur per RPC, max. 10 Geräte), `notifications` (Nutzer dürfen nur `read_at` ändern, Dedupe-Schlüssel), Ereignis-Trigger auf nudges, feed_reactions, recipe_swipes, challenges, calendar_events, shared_goals, glowup_programs; `queue_due_notifications` (Berliner Zeit, Wochentage, 2-h-Fenster, nur wenn etwas offen ist), `claim_notifications` (skip locked), `request_test_notification`, `ensure_push_cron`; Aufräumen nach 90 Tagen; nachträglich Grants für service_role ergänzt (fehlten im Projekt) |
| Versand + Tests | ✅ | `supabase/functions/push-dispatch/webpush.ts`: aes128gcm (RFC 8291) mit Gegenprobe entschlüsselt, ES256-JWT per Signaturprüfung getestet, Ruhezeit über Mitternacht, Tageslimit, 3-h-Grenze, Berliner Zeit inkl. Sommerzeit; `src/lib/notify.ts`: Kategorien, Einstellungen, Deep Links, iPhone-Erkennung (14 neue Tests, gesamt 160) |
| App | ✅ | 🔔 mit Zähler und Liste (lazy), Deep Links `?tab=…&bereich=…` auch innerhalb desselben Tabs, Service-Worker-Erweiterung `public/push-sw.js` (Anzeige, Klick öffnet/fokussiert die App), Profil → Benachrichtigungen mit ehrlichen Hinweisen (iPhone im Browser, blockiert, nicht unterstützt) |
| Getestet im Browser | ✅ | Zwei Testkonten (danach gelöscht): Anstupser, Challenge- und Termin-Einladung erzeugen Mitteilungen; Glocke zeigt 3, Antippen springt zu Wir → Kalender bzw. Challenges; Zusage erzeugt Mitteilung beim Einladenden; Einstellungen speichern (Kategorie aus, Uhrzeit); Testmitteilung; Entfernen mit Rückgängig und endgültig; Trainings-Erinnerung zur eingestellten Uhrzeit vom Cron/Function angelegt; Function antwortet 200, VAPID-Schlüssel angelegt, Mitteilungen ohne Gerät als „Kein Gerät für Push eingerichtet“ markiert; 320/375/390/430 px ohne Überlauf. |

Bewusst offen / Grenzen: **Echte Push-Zustellung an ein Gerät ist nicht getestet** – das Browser-Panel blockiert Mitteilungen, und ich habe auf keinem echten iPhone oder Android-Gerät getestet; Verschlüsselung und Signatur sind per Unit-Test gegen das Standardverfahren geprüft. Erinnerungen kommen höchstens im 2-Stunden-Fenster nach der Uhrzeit und nicht über Mitternacht hinaus; in der Ruhezeit entstandene Mitteilungen werden nicht nachgeholt, sondern bleiben in der App; Termin-Erinnerungen nur für Termine mit Uhrzeit und eingestellter Vorlaufzeit; der Cron nutzt den öffentlichen anon-Key (jeder mit dem Key kann die Function anstoßen – sie verschickt dann nur, was ohnehin fällig ist).

### QA- und Design-Durchgang ✅ (2026-12-11)

Details, alle Befunde und Messwerte: [`QA_REPORT.md`](QA_REPORT.md). Migration `012_qa_indizes.sql` (nur Indizes) im Projekt ausgeführt.

| Schritt | Status | Notizen |
| --- | --- | --- |
| Testumgebung | ✅ | Zweites Free-Projekt `fitduo-test`; alle 12 SQL-Dateien laufen auf leerer DB fehlerfrei in Reihenfolge; RLS auf allen Tabellen, anon sieht nichts |
| Designsystem | ✅ | Tokens für Schrift, Abstände, Radien, Schatten, Fokus; keine festen Farben mehr außerhalb `:root`; einheitliches Tipp-Feedback, Fokusring, Bewegung reduzieren global |
| Barrierefreiheit | ✅ | axe WCAG 2.1 AA ohne Verstöße auf allen Bildschirmen; 67 Umschalter mit `aria-pressed`; Sheets mit Escape, Fokusfalle und Fokus-Rückgabe; Tippziele ≥ 44 px |
| Robustheit | ✅ | Schreibzugriffe mit keepalive (Abhaken übersteht sofortiges Schließen), Offline-Start mit gemerkten Profilen und Hinweisband, gleichzeitige gleiche Abfragen gebündelt, Tab übersteht Neuladen |
| Tests | ✅ | ESLint neu; Vitest 163; Playwright 13 E2E-Tests + Screenshots inkl. Netzwerk (keine Doppelabrufe, kein Polling), PWA/offline, Schritte-Import, RLS |

### Ringe-Dashboard auf „Heute“ ✅ (2026-12-11)

Keine Migration. Details zur Rechnung: README „Ringe auf Heute“.

| Schritt | Status | Notizen |
| --- | --- | --- |
| Ring-Logik | ✅ | `src/lib/rings.ts`: eine Funktion pro Ring (Wert, Ziel, Fortschritt, Status), Ruhetag-Regeln, Streak, Woche, „Als Nächstes“, Auswahl der großen Ringe; 23 Tests (Ziel erreicht/übererfüllt, Ruhetag, fehlendes Ziel, Mitternacht und Sommerzeit Berlin, Rückgängig) |
| Daten | ✅ | Gesundheitsdaten aus `useHealth` (optimistisch), Zusatzdaten in `useRingData` (Aktivitäten, Workouts, Kalender, Wochenplan mit Eiweiß, Partner) – kein Polling, keine doppelten Abfragen |
| Oberfläche | ✅ | Eigene SVG-Ringe mit zweiter Runde, Skeleton, Fehler mit „Erneut versuchen“, Schnelleingabe-Sheets, Tagesstreak + Woche, Als Nächstes, nächstes Workout, Partner-Ringe; Widgets darunter weiter sortierbar, ältere Layouts bekommen den neuen Block einmalig nach oben |
| Tests | ✅ | Vitest 187, Playwright 16 (neu: Ringe schließen/öffnen, Als Nächstes, Ringauswahl + Abschluss-Moment nur einmal), axe ohne Verstöße, 320–430 px ohne Überlauf |

Bewusst offen / Grenzen: Eiweiß kommt aus dem Wochenplan (geplante Gerichte, nicht tatsächlich gegessen); Streak und Woche rechnen vergangene Tage mit den heutigen Zielen; der Abschluss-Moment wird pro Gerät gemerkt; Partner-Gewohnheiten zählen nur feste Wochentage (wie `daily_metrics`).

### Einrichtungsmodus ✅ (2026-12-11)

Migration `013_einrichtung.sql` (rein additiv): im Testprojekt ausgeführt, **im echten Projekt noch auszuführen** (README „Migration 013 ausführen“). Ohne sie läuft die App unverändert weiter.

| Schritt | Status | Notizen |
| --- | --- | --- |
| Logik | ✅ | `src/lib/setup.ts`: Richtwerte (Kalorien, Eiweiß, KH/Fett, Wasser, Schritte) mit Eingabeprüfung und Grenzen, Tempo-Hinweis zum Zieldatum, Fortschritt (erledigt/übersprungen/unvollständig, Fortsetzen), Vorbelegen ohne Überschreiben, Trainings-Standards; 24 Tests |
| Assistent | ✅ | 12 Schritte im Vollbild (`src/components/setup/`), Fortschritt, Zurück/Weiter, Überspringen, Später fortsetzen, Ändern aus der Zusammenfassung, Skeleton und Fehler mit „Erneut versuchen“, sanfte Übergänge (aus bei „Bewegung reduzieren“) |
| Einbindung | ✅ | Neue Nutzer starten automatisch; Profil → Einrichtung (auch einzelne Schritte); „Einrichten“-Chips springen in den Schritt; Karte „Einrichtung abschließen“ auf „Heute“; Trainingstage im Training-Ring und Plan-Generator; Trainings-Standards in Plan-Editor und freien Workouts; eigene Wassermengen und Standardglas |
| Tests | ✅ | Vitest 211, Playwright 16 (neu: kompletter Durchlauf mit Abbruch/Fortsetzen/Überspringen, Einrichten-Chip + Neustart aus dem Profil, axe in allen 12 Schritten), Screenshots 320–430 px |

Bewusst offen / Grenzen: Eiweiß-Richtwert bezieht sich auf das Körpergewicht, nicht auf Magermasse; die Wahl „Kurzbefehl/später/manuell“ wird nicht gespeichert (nur angeleitet); Routinen werden pro Art nur angelegt, wenn noch keine existiert (Routinen sind nicht löschbar); das Start-Bundle wuchs um 0,2 kB gzip für die Karte, der Assistent selbst lädt erst beim Öffnen (14 kB gzip).

### Abschluss-Durchgang ✅ (2026-12-11)

Funktion und Sprache, ohne neue Migration. Details: [`QA_REPORT.md`](QA_REPORT.md#abschluss-durchgang-2026-12-11), [`SPRACHPRUEFUNG.md`](SPRACHPRUEFUNG.md).

| Schritt | Status | Notizen |
| --- | --- | --- |
| Funktionsfixes | ✅ | Datum/Woche überall in Berliner Zeit (`todayISO`, `weekKey`, Workout-Verlauf); 9 neue deutsche Fehlermeldungen + Rückfalltext in `errorText`; Bereichsprüfung für Gewicht und Maße; Service Worker sucht beim Zurückkehren in die App nach Updates (höchstens stündlich, kein Polling); ungenutzter Code entfernt |
| Tests | ✅ | Vitest 233 (neu: `abschluss.test.ts` mit Tageswechsel, Sommerzeit, KW 53/1, Monats-/Jahreswechsel; `texte.test.ts` mit Sprachregeln und Pluralhelfern); Playwright neu: `edge.spec.ts` (Zeitzone, ungültige Eingaben, Sonderzeichen, Doppeltipp, langsames Netz, offline), `texts.spec.ts` (Texte von 25 Bildschirmen, beide Nutzer, 320 px), `pwa.spec.ts` erweitert (Deep Links + Neuladen in allen Tabs unter `/fitduo/`); Lighthouse mobil 97/100/100/100 |
| Sprache | ✅ | 239 Korrekturen (Typografie, Einheiten, Plural mit `src/lib/text.ts`, neutrale Sprache, Glossar), `hyphens: auto` für Fließtext |

### UX-Aufräum-Durchgang ✅ (2026-12-11)

Ordnung und Bedienbarkeit, keine neuen Funktionen, keine Migration. Details, Tap-Messung und Abwägungen: [`UX_REPORT.md`](UX_REPORT.md).

| Schritt | Status | Notizen |
| --- | --- | --- |
| Navigation | ✅ | Fortschritt 6 → 4 Bereiche, Wir 5 → 4 (Unteransichten statt eigener Bereiche), Segment-Leisten (`SectionTabs`), Weiterleitungen alter Deep Links und gespeicherter Bereichsnamen (`src/lib/deeplink.ts`), Scroll-Position je Tab, Profil in 6 Gruppen |
| Heute + Schnelleingabe | ✅ | `arrangeToday` (max. 5 Karten, Offenes zuerst, Erledigtes kompakt, „Mehr anzeigen“), globales „+“ mit Nutzungsreihenfolge (`src/lib/quickadd.ts`), Toast mit Rückgängig (`Toast.tsx`), Woche/Zuletzt/Ziele nur für neue Layouts aus |
| Formulare und Hilfe | ✅ | Gewicht vorbelegt mit Stepper, „Weitere Angaben“ eingeklappt, Plan-Karte mit einem Hauptknopf, Rezeptfilter je Sitzung, „i“-Erklärungen (`src/lib/help.ts`), 5 einmalige Hinweise |
| Ruhe | ✅ | Karten ohne Schatten, Tabellenziffern, reduzierte Bewegung, Platz unter „+“ und Tab-Leiste |
| Tests | ✅ | Vitest 245 (neu `ux.test.ts`), Playwright neu `taps.spec.ts` (15 Aktionen + alternative Wege), `inventory.spec.ts`, Demo-Daten `seed.ts`; bestehende Specs an die neue Navigation angepasst; Vorher/Nachher-Screenshots in `docs/screenshots/` |

## Testen

- `npm run build` (TypeScript strict + Vite), `npm run lint`, `npm run typecheck`
- `npm test` (Vitest, Unit-Tests in `src/lib/*.test.ts`)
- `npm run e2e` (Playwright gegen das Testprojekt, siehe README „Testumgebung“), `npm run e2e:screens`
- Viewports 320/375/390/430 px per Playwright (Edge, mobile Emulation). **Nicht** auf einem echten iPhone getestet – dafür [`IPHONE_TESTLISTE.md`](IPHONE_TESTLISTE.md).

## Nächster Schritt

Alle 8 Phasen, der QA-, der Abschluss- und der UX-Aufräum-Durchgang sind umgesetzt. Sinnvoll als Nächstes:
1. [`IPHONE_TESTLISTE.md`](IPHONE_TESTLISTE.md) auf beiden iPhones durchgehen (ca. 15 Minuten), Abweichungen notieren
2. Rückmeldungen aus der Nutzung sammeln (Uhrzeiten, Texte, Tageslimit) und nachschärfen
3. Migration `013_einrichtung.sql` im echten Projekt ausführen, dann die Einrichtung einmal pro Person durchgehen
4. Nächste Migration wäre `014_…sql`

### Archiv: Phase 8 Start

Phase 8 begann mit der Machbarkeitsprüfung (pg_cron, pg_net, Edge Functions im Free-Tier), dann Migration 011, Versandlogik mit Tests, Bereitstellung der Function über das Dashboard und zuletzt die App-Seite.

### Archiv: Phase 7 Start

Phase 7 brauchte keine Migration: erst Datenquellen gesichtet, dann Logik + Tests, dann Datenschicht, UI und Browser-Test mit zwei Testkonten.

### Archiv: Phase 6 Start

Phase 6 begann mit Migration 010 (vor dem UI ausgeführt), dann Logik + Tests, dann UI und Browser-Test mit einem Testkonto.

### Archiv: Phase 5 Start

Phase 5 begann mit Migration 009 (vor dem UI ausgeführt), dann Logik + Tests, dann UI und Browser-Test mit zwei Testkonten.

### Archiv: Phase 4 Start

Phase 4 begann mit Migration 008 (rein additiv, vor dem UI ausgeführt), dann Logik + Tests, dann UI.

### Archiv: Phase 3 Start

Phase 3 begann mit Migration 007 (rein additiv, vor dem UI ausgeführt), dann Logik + Tests, dann UI.

### Archiv: Phase 2 Start

Phase 2 begann mit Migration 006 (zuerst ausgeführt, da rein additiv und mit der alten App kompatibel), dann Logik + Tests, dann UI.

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
