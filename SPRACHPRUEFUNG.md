# Sprachprüfung FitDuo (Abschluss-Durchgang, 11.12.2026)

Geprüft wurden alle sichtbaren Texte:

- Komponenten, Toasts, Fehlermeldungen, `aria-label`, Platzhalter, Insights, Wochen- und Monatsreport, Bingo;
- Mitteilungstexte (SQL-Trigger in Migration 011) und Edge-Function-Antworten;
- PWA-Manifest, `index.html`, README und die Rezeptdaten (`data/recipes.json`, 31 Rezepte);
- `raise exception`-Meldungen in den Migrationen.

**Vorgehen**

1. `scripts/text-rules.mjs` liest per TypeScript-Compiler 3033 Texte aus `src/` und `supabase/functions/` und prüft sie auf Regelverstöße. Der Bericht kommt über `node scripts/text-inventory.mjs`; mit `--all` gibt das Skript das komplette Inventar aus.
2. `e2e/texts.spec.ts` liest die tatsächlich gerenderten Texte (Text, Platzhalter, `aria-label`, `title`) für beide Testnutzer auf 25 Bildschirmen bei 320 px. Es prüft:
   - kaputte Platzhalter, englische Reste und gerade Anführungszeichen;
   - horizontales Scrollen.
3. Alle Texte mit mindestens drei Wörtern (1083) und alle kurzen Beschriftungen (1185) wurden manuell gelesen.
4. cspell, Hunspell und LanguageTool sind offline nicht verfügbar. Stattdessen gibt es eine eigene Regel- und Wortliste (siehe unten).

**Ergebnis:**

- Die Seed-Texte in der Datenbank (Rezepte, Mitteilungen, Fehlermeldungen) brauchen keine Korrektur, deshalb gibt es **keine neue Migration**.
- Alle Korrekturen liegen im Frontend-Code.

## Korrekturen

| Fundstelle | Vorher | Nachher | Kategorie |
|---|---|---|---|
| 45 Dateien in `src/` (160 Stellen) | `80 g`, `62 %`, `5 km`, `18:30 Uhr` mit normalem Leerzeichen | geschütztes Leerzeichen (NBSP), damit Zahl und Einheit nicht getrennt umbrechen | Typografie |
| `lib/insights.ts` `formatMinutes` | `45 Min`, `2 Std 15 Min` | `45 min`, `2 h 15 min` | Einheiten |
| `nutrition/parts.tsx` Rezept-Info | `25 Min` | `25 min` | Einheiten |
| `together/SharedCalendar.tsx` | `· 45 min`, Feld „Dauer (Min)“ | `· 45 min` (NBSP), „Dauer (min)“ | Einheiten |
| `nutrition/RecipeEditor.tsx` | „Zeit (Min)“ | „Zeit (min)“ | Einheiten |
| `lib/glowup.ts` (6 Vorlagen) | „10 Min Mobility“, „30 Min vor dem Schlafen kein Handy“ … | „10 Minuten Mobility“, „30 Minuten vor dem Schlafen kein Handy“ … | Einheiten |
| `lib/together.ts` | „10 Min dehnen“, „30 Min vorher“, „1 Std vorher“ | „10 Minuten dehnen“, „30 Minuten vorher“, „1 Stunde vorher“ | Einheiten |
| `health/Supplements.tsx` | „(30 T.)“ | „(30 Tage)“ | Einheiten |
| `lib/rings.ts` Screenreader-Text | „1,5 l“ | „1,5 Liter“ | Barrierefreiheit |
| `glowup/parts.tsx` | „3 Pausentag(e)“ | „1 Pausentag“ / „3 Pausentage“ | Plural |
| `health/Routines.tsx` | „N Schritt(e) übersprungen“ | „Einen Schritt hast du übersprungen. Du kannst ihn später noch abhaken.“ / „N Schritte …“ | Plural |
| `nutrition/MealPlanWeek.tsx` | „N Zutaten“ (auch bei 1) | „1 Zutat“ / „N Zutaten“ | Plural |
| `rings/TodayParts.tsx` | „1 Ringen“ | „1 Ring“ / „N Ringen“ | Plural |
| `lib/insights.ts` (Routinen) | „an 1 Tagen“ | „an 1 Tag“ / „an N Tagen“ | Plural |
| `lib/rings.ts` | „Noch 1 Schritte“ | „Noch 1 Schritt“ / „Noch N Schritte“ | Plural |
| `lib/story.ts` | „1 Trainings geplant“ | „1 Training geplant“ / „N Trainings geplant“ | Plural |
| `lib/strength.ts` | „alle 1 Sätze“ | „den Satz“ / „alle N Sätze“ | Plural |
| `lib/setup.ts` | „1 Wochen“ | „1 Woche“ / „N Wochen“ | Plural |
| `nutrition/parts.tsx` | „1 Portionen“ | „1 Portion“ / „N Portionen“ | Plural |
| `health/Supplements.tsx` | „Einnahmezeit(en) – mehrere = mehrmals täglich“ | „Einnahmezeiten – mehrere bedeuten mehrmals täglich“ | Grammatik |
| `HabitEditor.tsx` | „Schnell anlegen – ein Tap genügt“ | „… ein Fingertipp genügt“ | Wortwahl |
| `HabitsToday.tsx` | „… – mit einem Tap.“ | „… – mit einem Fingertipp.“ | Wortwahl |
| `health/Supplements.tsx` | „… mit einem Tap ab.“ | „… mit einem Fingertipp ab.“ | Wortwahl |
| `health/Checkin.tsx` | „Fünf Taps, fertig.“ | „Fünfmal tippen, fertig.“ | Wortwahl |
| `insights/AuswertungSection.tsx`, `lib/dashboard.ts` | „💡 Smart Insights“, „Insights erscheinen …“ | „💡 Für dich entdeckt“, „Hinweise erscheinen …“ | Wortwahl |
| `HabitEditor.tsx`, `setup/StepsDaily.tsx` | „X pro Woche“, „X × / Woche“ | „X-mal pro Woche“ | Konsistenz |
| `setup/StepsFinish.tsx` | „3 pro Woche“ | „3× pro Woche“ | Konsistenz |
| `training/PlanGenerator.tsx` | „Einsteiger“ | „Anfänger“ (wie im Profil) | Konsistenz |
| `pages/PartnerPage.tsx` | „Streak Tage“, „Streak Wochen“ | „Streak (Tage)“, „Streak (Wochen)“ | Konsistenz |
| `NotificationSettings.tsx`, `NotificationBell.tsx` | „Benachrichtigungen“ | „Mitteilungen“ (wie überall sonst) | Konsistenz |
| `HabitsToday.tsx`, `lib/useHealth.ts`, `lib/useGlowup.ts` | „Konnte nicht speichern: …“ | „Speichern hat nicht geklappt: …“ | Stil |
| `together/Challenges.tsx` | „Weiter machen“ | „Weitermachen“ | Rechtschreibung |
| `health/Supplements.tsx` | „Archivieren (Historie bleibt)“ | „Archivieren (Verlauf bleibt erhalten)“ | Stil |
| `HabitsToday.tsx` | „Noch keine Gewohnheiten, leg die erste an.“ | „Noch keine Gewohnheiten – leg die erste an.“ | Zeichensetzung |
| `health/Routines.tsx` | „„…“: Wassermenge 10–3000 ml.“ | „„…“: Bitte eine Wassermenge zwischen 10 und 3000 ml eingeben.“ | Fehlertext |
| `BodySection.tsx` | Werte wie 999 kg wurden ohne Meldung abgelehnt | „Gewicht: Bitte einen Wert zwischen 20 und 400 kg eingeben.“ | Fehlertext |
| `lib/supabase.ts` `errorText` | englische Technikmeldungen (JWT expired, duplicate key, Load failed …) | 9 neue deutsche Meldungen und ein freundlicher Rückfalltext | Fehlertext |
| `rings/TodayParts.tsx`, `setup/SetupWizard.tsx` | „geht's“, „Los geht's“ | „geht’s“, „Los geht’s“ | Typografie |
| `together/Challenges.tsx` (4×) | „Dein Partner sieht sie …“, „Dein Partner muss annehmen.“ | „… ihr seht sie aber beide …“, „Es startet, sobald die Einladung angenommen ist.“ | Neutrale Sprache |
| `together/TogetherStreak.tsx` | „Dein Partner sieht nur …“ | „Die andere Person sieht nur …“ | Neutrale Sprache |
| `lib/notify.ts` | „Wenn dein Partner dich anstupst / auf einen Eintrag reagiert“ | „Wenn du angestupst wirst“, „Wenn jemand auf deinen Eintrag reagiert“ | Neutrale Sprache |
| `HabitDetail.tsx`, `RecipeEditor.tsx`, `glowup/parts.tsx` | „… sieht dein Partner nichts …“, „Dein Partner kann es sehen.“ … | „… sieht niemand außer dir …“, „Ihr könnt es beide sehen.“ … | Neutrale Sprache |
| `together/SharedCalendar.tsx` | „Push-Benachrichtigungen folgen in einer späteren Phase.“ (veraltet) | „Erinnerungen erscheinen in der App unter der Glocke und – wenn du sie aktiviert hast – als Push-Mitteilung.“ | Inhalt |
| `index.css` | lange Wörter brachen ohne Trennstrich mitten im Wort um | `hyphens: auto` für Fließtext (mit `lang="de"`) | Umbruch |

### Anzahl nach Kategorie

| Kategorie | Korrekturen |
|---|---|
| Typografie (geschütztes Leerzeichen, Apostroph) | 163 |
| Einheiten | 17 |
| Plural (mit Helfern `plural`/`count`) | 11 |
| Wortwahl, Stil, Rechtschreibung | 13 |
| Konsistenz (Glossar) | 8 |
| Neutrale Sprache | 10 |
| Fehlertexte | 12 |
| Grammatik, Zeichensetzung, Inhalt, Barrierefreiheit, Umbruch | 5 |
| **Summe** | **239** |

### Bewusst nicht geändert

- **Rückfalltexte** wie „Rezept von deinem Partner“: Sie erscheinen nur, wenn der Partnerkonto-Name leer ist. Bei der Registrierung ist der Name Pflicht.
- **Englische Übungsnamen** in `lib/exerciseCatalog.ts` (z. B. „Dumbbell Bench Press“): Das sind Suchbegriffe (Aliasse), keine angezeigten Titel.
- **„Mobility“, „Meal-Prep“, „High-Protein“, „Low-Carb“, „Streak“, „Challenge“, „Match“**: im deutschen Fitness-Alltag üblich (siehe Glossar).
- **`raise exception 'Schritte müssen zwischen 0 und 200000 liegen'`** (Migration 007): Dafür müsste eine Migration die Funktion neu anlegen. Die Meldung sieht nur, wer die Kurzbefehl-Schnittstelle falsch aufruft.
- **Mitteilung „Gleich: Termin – Um 18:30“** (Migration 011) zeigt die Uhrzeit ohne „Uhr“. Auch hier müsste eine Migration die große Versandfunktion neu anlegen, das lohnt sich nicht.
- **Bereits gespeicherte Daten:** Angelegte Glow-up-Aufgaben und Bingo-Felder behalten ihren alten Titel. Nur neue Vorlagen nutzen die neue Schreibweise. Echte Daten werden nicht verändert.

## Glossar

| Begriff | So schreiben | Nicht |
|---|---|---|
| Check-in | Check-in, Check-ins | Checkin, Check-In |
| Glow-up | Glow-up, Glow-up-Programm | Glowup, Glow-Up |
| Streak | der Streak, gemeinsamer Streak | Strähne, Serie (nur „längste Serie“ im Gewohnheitsverlauf) |
| Challenge | die Challenge, Challenges | Herausforderung (nur im Fließtext) |
| Duell | das Duell (Challenge mit Wertung zwischen euch beiden) | Wettkampf |
| Trainingsplan | Trainingsplan, Plan | Workout-Plan |
| Workout | eine laufende oder abgeschlossene Krafttrainingseinheit | Session |
| Aktivität | jede eingetragene Bewegung (Laufen, Pilates, Workout …) | Activity |
| Mitteilung | Mitteilung, Push-Mitteilung (wie iOS) | Benachrichtigung, Notification |
| Anstupsen | „stupst dich an“, „Angestupst!“ | Nudge |
| Fingertipp / tippen | „mit einem Fingertipp“, „tippe auf …“ | Tap, klicken |
| Ringe | Tagesringe, „Ring geschlossen“/„zu“ | Kreise |
| Pausentag | Pausentag(e) im Streak und im Glow-up | Ruhetag (das ist ein Trainingsbegriff im Kalender) |
| Ruhetag | Tag ohne Training im Trainingskalender | Pausentag |
| Fitnesslevel | Anfänger, Fortgeschritten, Profi | Einsteiger |
| Partner | in festen Texten neutral: „die andere Person“, „ihr beide“; sonst der Name | „dein Partner“ in festen Texten |

## Schreibregeln

1. **Du-Form** durchgehend, freundlich und kurz. Keine „Sie“-Anrede.
2. **Anführungszeichen** „…“ und Apostroph ’ (nie `"` oder `'` in sichtbarem Text).
3. **Gedankenstrich** – mit Leerzeichen; Bis-Strich ohne Leerzeichen: „10–20“, „Mo–Fr“.
4. **Auslassung** als ein Zeichen: „…“, mit Leerzeichen davor („Lädt …“).
5. **Abkürzungen** mit geschütztem Leerzeichen: „z. B.“, „ca. 300“, „max. 100 %“.
6. **Zahl und Einheit** mit geschütztem Leerzeichen:
   - Im Code: ` ` in Strings, `&nbsp;` in JSX-Text oder die Helfer `count()` und `unitText()` aus `src/lib/text.ts`.
   - Beispiele: „62 %“, „18:30 Uhr“, „2,5 km“, „45 min“.
7. **Einheiten:** min, h, km, km/h, kg, g, ml, l, kcal, cm, Wdh.
   - In „vor 5 Min.“/„vor 2 Std.“ (relative Zeit) steht die Abkürzung mit Punkt.
   - Im Fließtext schreibst du Wörter aus: „10 Minuten dehnen“.
8. **Zahlen** im deutschen Format: „1.234“, „2,5“. Daten wie „Mo., 14. Dez.“, Uhrzeiten mit „Uhr“.
9. **Plural** nie mit Klammern („Tag(e)“), sondern mit `plural(n, 'Tag', 'Tage')` oder `count(…)`.
10. **Fehlertexte** sagen, was passiert ist und was man tun kann, ohne Technikbegriffe.
    - Beispiel: „Keine Verbindung. Bitte prüfe dein Internet.“
    - Technische Meldungen laufen immer durch `errorText()`.
11. **Neutrale Sprache:** In festen Texten nicht „dein Partner“, sondern „die andere Person“, „ihr beide“ oder der Name.
12. **Länge:** Jeder Text muss bei 320 px passen. Fließtext trennt automatisch (`hyphens: auto`, `lang="de"`).

## Automatische Prüfung

- **`src/lib/texte.test.ts`** (Teil von `npm test`) prüft alle Oberflächentexte gegen die Regeln in `scripts/text-rules.mjs`:
  - doppelte Leerzeichen und Leerzeichen vor Satzzeichen;
  - Zahl und Einheit ohne NBSP;
  - gerade Anführungszeichen und gerader Apostroph;
  - „...“ und „ - “;
  - „z.B.“ und „62%“;
  - „Min“/„Std“ ohne Punkt;
  - Klammer-Plural;
  - ae/oe/ue statt Umlaut;
  - englische Reste (auch „Tap“, „Insights“);
  - Glossar-Abweichungen;
  - „Sie“-Anrede;
  - „Konnte nicht …“;
  - `undefined`/`NaN`/`null`.
- Der Test enthält außerdem Positiv- und Negativbeispiele für jede Regel sowie Tests der Plural-Helfer und von `errorText`.
- **Gewollte Ausnahmen** stehen in `ALLOW` in `scripts/text-rules.mjs`, jeweils mit Begründung.
- **`e2e/texts.spec.ts`** prüft die gerenderten Texte beider Testnutzer bei 320 px.
