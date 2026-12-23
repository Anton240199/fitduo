# FitDuo

Private Fitness-PWA für zwei Personen. Vite + React + TypeScript, Supabase (Login + Postgres), Hosting auf GitHub Pages. Alles läuft im kostenlosen Tier.

**Funktionen:**

- Login/Registrierung per E-Mail, Profil mit Zielen
- Einrichtung nach dem ersten Login (überspringbar): Startgewicht, Größe, Körpermaße, Fitnesslevel, Trainingstage, Ziel mit Zielgewicht und Zieldatum
- **Heute:** großer Button „Aktivität hinzufügen“ (Typ antippen → Speichern), eigene Aktivitätstypen, Nachrichten vom Partner. Darunter ein **anpassbares Dashboard**: Widgets ein-/ausblenden und mit ↑/↓ sortieren („Dashboard anpassen“ ganz unten, „Standard wiederherstellen“), gespeichert im Profil
- **Check-in:** Schlaf, Energie, Stimmung, Stress, Muskelkater (je 1–5, alles optional), Schlafdauer, Notiz. Ein Eintrag pro Tag, nachträglich änderbar, Verlauf mit Wochen- und Monatsdurchschnitt. Keine medizinischen Bewertungen.
- **Wasser:** Tagesziel, Schnellbuttons 250/500/750 ml, eigene Mengen, Getränkeart, letzten Eintrag rückgängig, Einträge bearbeiten/löschen und nachtragen, animiertes Glas, Wochen-/Monatsübersicht mit Zieltagen
- **Supplements:** Name, Marke, Dosierung als Freitext, eine oder mehrere Einnahmezeiten, Wochentage, Start, Notiz, Vorlagen (ohne Dosierungsempfehlung), Abhaken per Tap, Quote der letzten 30 Tage, Archiv
- **Routinen:** Morgen-, Abend- oder eigene Routine mit Schritten (Reihenfolge per ↑/↓), optional verknüpft mit Gewohnheit, Supplement, Wasser oder Check-in. Ein verknüpfter Schritt trägt direkt dort ein – kein doppelter Eintrag. Geführter Modus mit Timer, Abschlussanimation, Routinen-Streak.
- **Schritte:** Tageswert von Hand oder automatisch per iPhone-Kurzbefehl (ersetzt, addiert nicht), Schrittziel, Ring, Serie „Ziel erreicht“, Verlauf über 7/30 Tage mit Durchschnitt und Bestwert. Einrichtung siehe [Schritte](#schritte).
- **Laufen** (Training → Laufen): Lauf mit Distanz und Zeit eintragen, Pace live, Art des Laufs, optional Höhenmeter und Puls. Kilometer pro Woche, Rekorde für 1 km, 5 km, 10 km, Halbmarathon und Marathon – nur aus Läufen, die wirklich so lang waren (bis 3 % länger wegen GPS), nichts hochgerechnet. Dazu längster Lauf und schnellste Pace. Bearbeiten, Löschen mit „Rückgängig“. Läufe sind normale Aktivitäten (Typ „Joggen“), der Schnelleintrag auf „Heute“ nutzt dasselbe Formular.
- **Gewohnheiten (Habit-Tracker):** „Tun“ (z. B. Wasser trinken) und „Lassen“ (z. B. keine Süßigkeiten), Rhythmus täglich, an bestimmten Wochentagen oder X-mal pro Woche. Abhaken per Tap auf „Heute“ (zweiter Tap macht es rückgängig, gestern lässt sich nachtragen), Tageszähler mit Fortschrittsring, Streaks mit Flamme, Meilensteine bei 3/7/14/30/60/100 mit Konfetti, Detailansicht mit Erfolgsquote und Kalender-Raster, Archiv statt Löschen. Vorschläge zum Anlegen mit einem Tap.
- **Training:** Trainingspläne mit Wiederholungsbereich und Satzpause, Workouts mit Satz-Logging (Werte vom letzten Mal als Vorgabe). Abgeschlossene Workouts erscheinen automatisch als Aktivität „Krafttraining“. Dazu:
  - **Satzpausentimer** nach jedem abgehakten Satz (läuft über einen Zeitstempel weiter, auch nach Neuladen oder Sperrbildschirm), ±15 s, überspringen, Vibration am Ende (wo das Gerät es unterstützt)
  - **Progressionsvorschlag** pro Übung mit Begründung (doppelte Progression: erst Wiederholungen, dann Gewicht; zweimal unter dem Bereich → ca. 10 % leichter), per „Übernehmen“ in die Sätze
  - **Aufwärmsätze** (Satznummer antippen oder „+ Aufwärmsatz“) und optionale **RPE**-Angabe; Aufwärmsätze zählen nicht für Rekorde, Volumen und Vorschläge
  - **Rekorde** (schwerstes Gewicht, geschätztes 1RM nach Epley, meiste Wiederholungen mit einem Gewicht, bester Satz) mit Hinweis und Zusammenfassung am Ende
  - **Übung tauschen** im laufenden Workout (ähnliche Muskeln und Bewegung, Plan bleibt gleich)
  - **Plan-Generator** (2–5 Tage, Studio/Zuhause, Erfahrung, Ziel) inklusive Termine im Kalender
  - **Kalender** mit erledigten Workouts, geplanten Trainings, Ruhetagen und Terminen
  - **Analyse**: Sätze/Tonnage/Workouts der letzten 8 Wochen, **Muskel-Heatmap** (vorne/hinten), Verlauf und Bestwerte pro Übung
  - **Übungsliste** mit 56 Übungen (Muskelgruppen, Equipment, Ort) und eigene Übungen mit Muskelzuordnung
- **Fortschritt** (vier Bereiche): **Körper** mit „Gewicht & Maße“ (Kurve, Vorher/Nachher) und „Fotos“ (Kamera oder Galerie, automatisch auf ~300 KB verkleinert, Zeitleiste, Vergleich nebeneinander oder mit Schieberegler); **Auswertung** inkl. Wochenübersicht aller Gewohnheiten; **Glow-up**; **Verlauf** mit „Alle Aktivitäten“ und „Krafttraining“
  - **Glow-up:** Programm über 14, 30, 90 oder eigene 7–180 Tage mit Startdatum, Bereichen (Fitness, Bewegung, Ernährung, Schlaf, Hautpflege, Lesen, Regeneration, Entwicklung, Wohlbefinden), bis zu 3 Zielen und bis zu 12 Tagesaufgaben: Vorschläge, eigene Aufgaben (Wochentage wählbar) oder **verknüpft** mit bestehenden Gewohnheiten, Routinen, Schrittziel, Trinkziel, Check-in oder Aktivität – die zählen automatisch, nichts wird doppelt erfasst. Ring für heute, „Gestern nachtragen“, Kalender, Programm-Serie (ein Tag gilt ab 80 % als geschafft), Wochenreflexion, optionale Vorher-/Nachher-Fotos aus den Fortschrittsfotos, Pausieren (verlängert das Programm), Aufgaben anpassen, Beenden mit Rückgängig, Abschlussübersicht und frühere Programme. Auch als Widget „Glow-up-Fortschritt“ auf „Heute“. Nur für dich sichtbar.
  - **Auswertung:** **Smart Insights** aus Trainings, Läufen, Rekorden, Schritten, Wasser, Gewohnheiten, Routinen, Check-ins, gemeinsamen Zielen und Challenges – positiv formuliert, mit konkreten Werten und Zeitraum, jede Regel mit Mindestdatenmenge, Zusammenhänge ausdrücklich nicht als Ursache, keine Diagnosen oder Supplement-Tipps; nach Relevanz sortiert, einzeln ausblendbar (mit Rückgängig), auf „Heute“ höchstens 3. **Wochenreport** (Mo–So, Berlin): Trainings geplant vs. erledigt (Kalender, sonst Ziel aus dem Profil), aktive Zeit, Laufkilometer, Schritte, Trinkziel, Gewohnheitsquote, Routinen, Rekorde, Check-in-Durchschnitte, gemeinsame Ziele, „Das lief gut“, ein Hinweis zum Potenzial, Vergleich zur Vorwoche (nur abgeschlossene Wochen mit genug Daten), Wochenhighlight und Verlauf der letzten 8 Wochen. **Monatsrückblick** als wischbare Story (nur Seiten mit echten Daten, Fortschrittsbalken, Wischen/Buttons/Pfeiltasten), persönlich oder gemeinsam, frühere Monate, jede Seite als Bild teilen oder speichern. Alles wird beim Öffnen berechnet, nichts gespeichert.
- **Benachrichtigungen:** 🔔 oben rechts mit allen Mitteilungen (Erinnerungen, Einladungen, Anstupser, Reaktionen, Matches, Challenges, Meilensteine, Wochenreport, Monatsrückblick) – Antippen springt an die richtige Stelle. Optional Web Push pro Gerät; unter Profil → Erinnerungen: Kategorien, Uhrzeiten, Wochentage, Ruhezeit, Tageslimit, Geräte, Testmitteilung. Auf dem iPhone nur als installierte App (Home-Bildschirm); sonst bleibt alles in der App sichtbar.
- **Rezepte („Empfehlungen“):** 31 gesunde Alltagsgerichte (Frühstück, Mittag, Abend, Snacks; max. 40 Min). Filter nach Kategorie und Tags, Suche, Sortierung nach Eiweiß, Kalorien oder Zeit, Detailansicht mit Zutaten für 2 Portionen, Zubereitung, ca.-Nährwerten und Quelle. Favoriten per Herz. Wer im Profil ein Kalorien- oder Eiweißziel einträgt, sieht Hinweise wie „Passt zu deinem Eiweißziel“.
- **Ernährung (Tab „Rezepte“):** Bereiche Rezepte / Woche / Einkauf / Matching.
  - **Eigene Rezepte** mit Zutaten (eine pro Zeile), Schritten, Portionen, ca.-Nährwerten, Tags und optionalem Foto (vor dem Hochladen auf max. 1200 px / ca. 300 KB verkleinert). Beide sehen die Rezepte des anderen; bearbeiten und löschen kann nur der Besitzer.
  - **Wochen-Speiseplan** Mo–So mit Frühstück/Mittag/Abend/Snack, Rezept oder freiem Eintrag („Essen gehen“), Portionen, ca. kcal und Eiweiß pro Tag und Person, Entfernen mit Rückgängig. Der Plan des Partners lässt sich einblenden.
  - **Einkaufsliste** (gemeinsam): per Knopfdruck aus dem Wochenplan, Mengen auf die geplanten Portionen umgerechnet und gleiche Zutaten zusammengefasst (g/kg, ml/l, EL, TL, Stück …). Unklare Mengen bleiben als Text stehen. Gewürze/Öl landen unter „Vorrat prüfen“. Beide können ergänzen und abhaken; Erledigte entfernen mit Rückgängig.
  - **Rezept-Matching:** Karten wischen (oder ✕/♥ tippen). Ein Match gibt es nur, wenn beide ♥ gegeben haben; einzelne Swipes sieht der Partner nie.
- **Wir:** Bereiche Übersicht / Ziele / Challenges / Kalender / Bingo (Zähler zeigen offene Einladungen).
  - **Übersicht:** „Für dich“ (Einladungen, fällige Erinnerungen), gemeinsamer Streak, Vergleich der letzten 7/30 Tage, Gewichtsveränderung in % (keine absoluten Werte), Wochen-Challenge (Trainings, Minuten oder Kilometer), Aktivitäts-Feed mit **Reaktionen** (❤️ 🔥 👏 💪 🎉, ein Tap, wechseln oder zurücknehmen, sofort sichtbar), freigegebene Fotos und Gewohnheiten, „Anstupsen“
  - **Gemeinsame Ziele:** Titel, Zielwert, Zeitraum (Woche, Monat, bis Datum), Quelle (Trainings, km, Schritte, Gerichte aus dem Speiseplan, Spaziergänge, Gewohnheiten), optionale Belohnung. Fortschritt automatisch aus den vorhandenen Einträgen, mit Balken, Zeitmarke, Meilensteinen 25/50/75/100 %, Beitrag pro Person, Feier beim Erreichen und Verlauf.
  - **Gemeinsamer Streak:** Jeder legt bis zu drei eigene Tagesanforderungen fest (Schrittziel, Trinkziel, Aktivität, Check-in, eine eigene Routine oder Gewohnheit). Der Streak wächst an Tagen, an denen beide alles erfüllt haben; der laufende Tag zählt nicht als verpasst, Pausentage (max. 4 pro Monat) unterbrechen nichts. Aktueller und längster Streak, Meilensteine, Verlauf, aufmunternde Neustart-Texte.
  - **Challenges und Duelle:** persönlich, gemeinsam, Wettbewerb oder Duell, mit Einladung, Annehmen/Ablehnen, Live-Stand, Restzeit, Abbrechen, Ergebnis (auch Unentschieden), Belohnung und Verlauf. Duelle (3/7/14/30 Tage oder eigenes Enddatum) über Schrittziel, Trainingskonstanz, Gewohnheitsquote, Laufen, Trinkziel oder Wochenziele – fair, weil jeder an seinem eigenen Ziel gemessen wird (Ziel erreicht = gleich viele Punkte). Keine Duelle über Gewicht oder Kalorien.
  - **Gemeinsamer Kalender:** Workout, Spaziergang, Wanderung, Laufen, Tennis, Radfahren, Kochen, Regeneration, Sonstiges, mit Datum, Uhrzeit, Dauer, Ort, Beschreibung, Einladung (Zusagen/Absagen), Verschieben, Wöchentlich wiederholen, Erinnerung in der App. Beim Abschließen entsteht für jeden Teilnehmer eine Aktivität (Kochen: keine), die in gemeinsamen Zielen nur **einmal** zählt; „Zurücknehmen“ entfernt sie wieder. Die Termine erscheinen auch im Trainingskalender.
  - **Fitness-Bingo:** 4×4 pro Monat, gemeinsam oder persönlich, moderate Standardaufgaben, frei anpassbar (automatisch aus Daten oder per Tipp). Erkennt Reihen, Spalten und Diagonalen mit Animation, volle Karte extra, Verlauf der Vormonate.
- **Profil:** über den runden Knopf mit deinem Anfangsbuchstaben oben rechts

Helles, warmes Beige-Design mit Oliv als Akzent. Installierbar auf dem iPhone über „Zum Home-Bildschirm“.

**Live:** https://anton240199.github.io/fitduo/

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
| `npm run build` | Produktions-Build nach `dist/` (prüft auch TypeScript) |
| `npm test` | Unit-Tests (Vitest): Streaks, Zeitzone/Sommerzeit, ISO-Wochen, Check-in, Wasser, Supplements, Routinen, Dashboard, 1RM, Rekorde, Progression, Muskelvolumen, Plan-Generator, Lauf-Pace und -Rekorde, Schritte-Statistik, Mengen/Einkaufsliste, Speiseplan-Nährwerte, Swipe-Reihenfolge, gemeinsame Ziele (Termine zählen einmal), gemeinsamer Streak mit Pausen, Duell-Wertung, Bingo-Linien, Reaktionen, Terminserien und Erinnerungen, Glow-up (Zeitleiste mit Pausen und Sommerzeit, 80-%-Regel, Programm-Serie, Kalender, Wochenreflexion, Abschlussübersicht), Auswertungen (Insight-Regeln mit Mindestdaten, Rekorde, Wochenreport, ISO-Kalenderwochen, Monatsrückblick), Benachrichtigungen (Web-Push-Verschlüsselung gegen Gegenprobe, VAPID-Signatur, Ruhezeit/Tageslimit, Deep Links, Push-Fähigkeit iPhone), Sprachregeln für alle Oberflächentexte (siehe [`SPRACHPRUEFUNG.md`](SPRACHPRUEFUNG.md)) |
| `node scripts/text-inventory.mjs` | Textinventar: listet Verstöße gegen die Sprachregeln, mit `--all` alle Texte; Ergebnis in `test-results/textinventar.tsv` |
| `npm run lint` | ESLint (TypeScript + React-Hooks-Regeln) |
| `npm run typecheck` | TypeScript für App und E2E-Tests |
| `npm run e2e` | Ende-zu-Ende-Tests (Playwright, mobile Emulation) gegen das **Testprojekt**, siehe „Testumgebung“ |
| `npm run e2e:screens` | Screenshots aller Hauptbildschirme in 320/375/390/430 px nach `docs/screenshots/` |
| `npm run preview` | Build lokal ansehen |
| `npm run recipes:sql` | Erzeugt `supabase/migrations/003_recipes.sql` neu aus `data/recipes.json` (mit Prüfung der Daten) |

## Testumgebung

Die E2E-Tests laufen **nie gegen die echten Daten**, sondern gegen ein zweites, kostenloses Supabase-Projekt `fitduo-test` (alle Migrationen in Reihenfolge ausgeführt, „Confirm email“ aus). Zugangsdaten stehen in `.env.e2e.local` (nicht im Repo, per `.gitignore` ausgeschlossen):

```
VITE_SUPABASE_URL=https://<testprojekt>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key des Testprojekts>
E2E_USER_A=e2e-alex@example.com
E2E_PASS_A=<zufällig>
E2E_USER_B=e2e-sam@example.com
E2E_PASS_B=<zufällig>
```

Die Tests legen die zwei Testnutzer bei Bedarf selbst an und räumen vor jedem Lauf deren Daten auf. Der globale Setup bricht ab, falls die URL des echten Projekts eingetragen ist. Playwright nutzt den installierten Edge (`PW_CHANNEL=chrome` für Chrome), es werden keine Browser heruntergeladen. Varianten: `PW_PROD=1` testet gegen den Produktions-Build (für den Netzwerk-Test ohne StrictMode-Doppelaufrufe), `PWA=1` prüft Manifest, Service Worker, Deep Links und Offline gegen einen Build mit `BASE_PATH=/fitduo/` auf Port 5180.

Ergebnisse und offene Punkte von QA- und Abschluss-Durchgang: [`QA_REPORT.md`](QA_REPORT.md); UX-Aufräum-Durchgang mit Tap-Messung vorher/nachher: [`UX_REPORT.md`](UX_REPORT.md); Sprachregeln, Glossar und alle Textkorrekturen: [`SPRACHPRUEFUNG.md`](SPRACHPRUEFUNG.md); was nur auf dem iPhone prüfbar ist: [`IPHONE_TESTLISTE.md`](IPHONE_TESTLISTE.md).

Weitere E2E-Dateien: `e2e/edge.spec.ts` (Randfälle: fremde Zeitzone, ungültige Eingaben, Sonderzeichen, Doppeltipp, langsames Netz, offline) `e2e/taps.spec.ts` (zählt die Taps für 15 Kernaktionen ab App-Start, schlägt fehl über dem Ziel; Ergebnis in `test-results/taps.json`), `e2e/inventory.spec.ts` (nur mit `INVENTORY=1`: Karten, Bedienelemente und Seitenhöhe je Bildschirm), `e2e/seed.ts` (Demo-Daten für Screenshots und Tap-Messung, nur im Testprojekt) und `e2e/texts.spec.ts` (liest die Texte von 25 Bildschirmen für beide Testnutzer bei 320 px und prüft sie; Ergebnis in `test-results/texte-a.json`/`texte-b.json`).

## Design und Farben

Alle Größen stehen als Tokens im `:root`-Block von [`src/index.css`](src/index.css): Schriftgrößen `--fs-*` (Seitentitel 28, Kartentitel 18, Text 17, Zweittext 14/13), Abstände `--sp-*` (4er-Raster), Radien `--radius-xs/sm/md`, `--radius` (Karten) und `--radius-pill`, Mindest-Tippziel `--tap-min` (44 px). Umschalter melden ihren Zustand per `aria-pressed`, alle Bottom Sheets nutzen `useSheet()` aus `Sheet.tsx` (Escape, Fokus im Sheet halten, Fokus zurück zum Auslöser).

Alle Farben stehen zentral als CSS-Variablen im `:root`-Block oben in [`src/index.css`](src/index.css): Hintergrund `--bg`, Karten `--card`, Rahmen `--border`, Text `--text`/`--muted` und der Oliv-Akzent (`--accent` für Linien und Diagramme, `--accent-strong` für Buttons und farbigen Text, weil er besser lesbar ist). Wer die Farbe ändern will, ändert sie nur dort. Die Farbe der Statusleiste und des Startbildschirms steht zusätzlich in `index.html` (`theme-color`) und `vite.config.ts` (`background_color`, `theme_color`).

**Premium-Designsystem (2026-12-24):** Der letzte Block vor dem Dunkelmodus in `src/index.css` legt die gültigen Werte fest. Farben: Off-White `#F7F3EC`, Sand `--card-2`, Stein `--stone`, Anthrazit `--text`, tiefes Oliv `--accent-strong`, Salbei `--accent-soft`/`--sage`, Terrakotta `--terracotta`, dunkle Oliv-Fläche `--hero-bg` für die wichtigste Karte. Regeln: Radien 12/16/22/Pille, eine Schattenstufe für Karten, Titel 34 px, große Zahlen mit Tabellenziffern, flacher Hintergrund ohne Verläufe, Drück-Effekt auf allem Antippbaren, Animationen 150–250 ms (aus bei „Bewegung reduzieren“). Auf „Heute“ zeigt die Trainingskarte den geplanten Plan mit Muskelgruppen und geschätzter Dauer (Sätze × (40 s + Pause)). Rezepte stehen als Magazin-Raster mit großem Aufmacher. Echte Food-Fotos gibt es nur bei eigenen Rezepten mit Foto; für die eingebauten Rezepte bleiben Emoji auf Farbfläche, weil fremde Fotos weder heruntergeladen noch ohne Rechte genutzt werden.

## Bedienung im Überblick

- **„+“ unten rechts** (auf allen Tabs außer Profil): „Schnell eintragen“ mit 6 Kacheln (Wasser, Gewohnheit, Gewicht, Aktivität, Mahlzeit planen, Check-in), dazu Lauf, Schritte, Supplement und Foto. Was du oft nutzt, rückt nach vorn (gemerkt nur auf diesem Gerät).
- **Heute:** Ringe oben, danach höchstens 5 Karten – zuerst „Als Nächstes“ und Offenes, Erledigtes als kurze Zeile unter „Heute erledigt“, der Rest hinter „Mehr anzeigen“.
- **Bereiche:** Jeder Tab hat höchstens vier Bereiche als Segment-Leiste, manche mit einer Unteransicht. Bereich, Unteransicht, Rezeptfilter und Scroll-Position bleiben beim Tabwechsel erhalten; erneutes Tippen auf den aktiven Tab springt nach oben.
- **Profil:** Gruppen Konto, Ziele, Erinnerungen, Verbindungen, Einrichtung, Hilfe. Unter Hilfe: Begriffe erklärt (RPE/RIR, Progressive Overload, 1RM, Streak, Wochenwertung, Duell-Punkte) und „Hinweise wieder anzeigen“.
- **Alte Links** (`?tab=fortschritt&bereich=fotos|aktivitaeten|kraft`, `?tab=wir&bereich=challenges`) führen automatisch zum neuen Ort.

## Ringe auf „Heute“

Oben auf „Heute“ fasst ein Ringe-Dashboard den Tag zusammen. Alles wird aus vorhandenen Daten berechnet, nichts doppelt gespeichert, **keine Migration nötig**. Logik: [`src/lib/rings.ts`](src/lib/rings.ts) (mit Tests in `rings.test.ts`), Anzeige: `src/components/rings/`.

| Ring | Wert | Ziel |
| --- | --- | --- |
| Bewegung | Schritte des Tages | Schrittziel aus dem Profil, sonst Vorschlag 8.000 |
| Training | Aktivminuten (Aktivitäten + Workouts ohne eigene Aktivität); ein erledigtes Workout an einem geplanten Tag schließt den Ring | 30 min |
| Ernährung | Eiweiß der für heute eingeplanten Gerichte (Wochenplan, eine Portion pro Eintrag) | Eiweißziel aus dem Profil, sonst Vorschlag 1,6 g/kg (ohne Gewicht 100 g) |
| klein: Wasser, Gewohnheiten, Morgen-/Abendroutine, Check-in, Supplements | wie in den jeweiligen Widgets | nur angezeigt, wenn es ein Ziel oder eine Aufgabe gibt; sonst „Einrichten“ |

- **Ruhetage:** Ein Tag ist Ruhetag, wenn er im Trainingskalender so eingetragen ist, wenn die Woche Trainings im Kalender plant und dieser Tag keins hat, oder wenn das Wochenziel „Trainingstage pro Woche“ schon erreicht ist. Am Ruhetag zählt der Training-Ring die Gewohnheiten; ohne fällige Gewohnheit ist er „nicht geplant“ und zählt nicht als offen.
- **Status:** offen, geschlossen, übererfüllt (zweite Runde in dunklerem Ton), nicht geplant. Der laufende Tag gilt nie als verpasst. Tagesgrenze Europe/Berlin inkl. Sommerzeit.
- **Streak:** Tage in Folge, an denen alle geplanten großen Ringe zu waren (bis 62 Tage zurück; gerechnet mit den heutigen Zielen).
- **Bedienen:** Antippen öffnet die Details (Widget auf „Heute“ bzw. Training/Wochenplan), lange drücken oder „+“ öffnet die Schnelleingabe. Welche drei Ringe groß sind, steht unter „Dashboard anpassen“ (gespeichert in `profiles.dashboard_layout` als Eintrag `{ "hero": [...] }`).
- **Belohnung:** Glanz, Häkchen und Funken beim Schließen; „Alle Ringe geschlossen!“ mit Streak-Flamme einmal pro Tag (gemerkt im Gerät). „Bewegung reduzieren“ schaltet Animationen ab.
- **Partner:** geschlossene Ringe des anderen (Schritte, Wasser, Gewohnheiten über `daily_metrics`, Training über Kalender/Aktivitäten, Eiweiß über den Wochenplan) und die letzte Aktivität.

## Level, XP und Erfolge

Unter Fortschritt → Auswertung, Karte „Level & Erfolge“. Alles wird aus abgeschlossenen Workouts und eingetragenen Läufen berechnet: keine eigene Tabelle, **keine Migration**, nichts erfunden. Logik in [`src/lib/achievements.ts`](src/lib/achievements.ts), getestet in `fitduo2.test.ts`.

- **XP:** Workout 50, Lauf 30 plus 5 je km, Workout mit neuem Rekord +20, Woche mit mindestens zwei Einheiten +40. „So zählt’s“ zeigt die Aufstellung.
- **Level:** Level 2 ab 100 XP, 3 ab 300, 4 ab 600, 5 ab 1.000 … (jedes Level braucht 100 XP mehr als das vorige).
- **Erfolge:** erstes Workout, 10, 50 und 100 Workouts, erster Lauf, 10-km-Lauf, 100 km gesamt, erster Rekord, 10 Rekord-Workouts, „Starke Woche“ (3 Einheiten), „4 Wochen dran“. Jeweils mit Fortschritt bzw. Datum. Neu freigeschaltete werden einmal hervorgehoben (gemerkt im Gerät).
- **Serie fair:** gezählt werden Wochen in Folge mit mindestens zwei Einheiten, nicht lückenlose Tage. Ruhetage brechen also nichts. Die laufende Woche zählt erst, wenn sie erreicht ist.

## Erscheinungsbild und Bedienung (2026-12-23)

- **Dunkelmodus** folgt der Geräte-Einstellung (`prefers-color-scheme`). Die dunklen Werte stehen als eigener Block am Ende von `src/index.css`, die Statusleiste nutzt zwei `theme-color`-Einträge in `index.html`.
- **Titelleiste:** Sobald die große Überschrift wegscrollt, erscheint oben eine schmale Leiste (`CompactHeader.tsx`). Antippen scrollt nach oben.
- **Fenster wegwischen:** Alle Bottom Sheets schließen per Wisch nach unten (ab 110 px oder mit Schwung). Eingabefelder, Schieberegler und Sortier-Griffe sind ausgenommen.
- **Tab-Wechsel** gleitet kurz in Richtung des neuen Tabs. Mit „Bewegung reduzieren“ entfallen alle Animationen.
- **Erfolgsbildschirm** nach „Workout beenden“: Kennzahlen, Vergleich zum letzten Training desselben Plans, Rekorde, Übungen mit bestem Satz, dazu optional „Wie war’s?“ (Anstrengung, Tagesform, Gefühl; braucht Migration 015).

## Bewusst nicht umgesetzt und warum

- **KI-Coach:** Es gibt keine KI-Anbindung. Alle Empfehlungen (Steigerungsvorschlag, Plan-Generator, Erholung, Auswertungstexte) sind regelbasiert und als solche erklärt. Für echte KI-Texte bräuchte es einen Serverdienst (z. B. eine Supabase Edge Function mit API-Schlüssel als Secret), damit kein Schlüssel ins Frontend gelangt. Kosten und Datenschutz müssten vorher entschieden werden.
- **Apple Health:** Eine Web-App (PWA) kann HealthKit nicht direkt lesen. Schritte kommen deshalb über einen Kurzbefehl und den Import-Token (Migration 007) oder per Hand. Eine direkte Anbindung bräuchte eine native iOS-Hülle.
- **GPS-Lauftracking:** Safari stoppt die Standortabfrage, sobald der Bildschirm gesperrt ist. Ein Live-Tracker wäre deshalb unzuverlässig. Läufe werden eingetragen (Distanz, Dauer, Pace, Rekorde). Erfundene Strecken gibt es nicht.
- **Vibration:** iPhone-Safari unterstützt `navigator.vibrate` nicht. Der Pausentimer vibriert nur auf Geräten, die es können, und gibt sonst ein sichtbares Signal.

## Einrichtung (geführt)

Ein Assistent im Vollbild stellt in 3–5 Minuten alles Persönliche ein: Profil und Ist-Stand, Ernährungsziele, Trinkziel, Schrittziel (mit Kurzbefehl-Anleitung), Training, Supplements, Gewohnheiten, Routinen, Dashboard, Erinnerungen, Zusammen und eine Zusammenfassung. Braucht **Migration 013** (siehe unten).

- **Wo:** Neue Nutzer landen nach der Registrierung automatisch darin (ersetzt das alte Onboarding, das ohne Migration 013 weiter läuft). Später über Profil → Einrichtung, auch einzelne Schritte. Die „Einrichten“-Chips im Ringe-Dashboard öffnen den passenden Schritt. Auf „Heute“ steht „Einrichtung abschließen (x von 11 erledigt)“, bis alles erledigt oder bewusst übersprungen ist.
- **Speichern:** Jeder Schritt schreibt bei „Weiter“, „Zurück“ und „Später fortsetzen“ sofort in die bestehenden Tabellen (Profil, Körpermaße, Supplements, Gewohnheiten, Routinen, Benachrichtigungen, Challenges/Ziele). Der Fortschritt steht in `profiles.setup_state` (erledigt / übersprungen / unvollständig). Fehlende Angaben blockieren nie: der Schritt gilt dann als unvollständig und bleibt über die Startseite auffindbar.
- **Bestehende Werte:** werden vorbelegt und nie mit leeren Feldern überschrieben; geändert wird nur, was man selbst anpasst oder per „Übernehmen“ bestätigt.
- **Richtwerte** ([`src/lib/setup.ts`](src/lib/setup.ts), getestet in `setup.test.ts`), immer als Orientierung gekennzeichnet:
  - Kalorien: Mifflin-St Jeor × Aktivitätsfaktor nach Trainingstagen (1,2 / 1,375 / 1,55 / 1,725), Abnehmen −20 % (max. −500 kcal), Definition −10 % (max. −300), Muskelaufbau +10 % (max. +300); nie unter Grundumsatz bzw. 1.500 / 1.200 kcal; gerundet auf 50. Rechenweg wird angezeigt.
  - Eiweiß: 1,8 g/kg (Muskelaufbau, Abnehmen), 2,0 (Definition), 1,4 (Fitness halten); bei BMI über 30 auf das Gewicht bei BMI 25 bezogen.
  - Wasser: 35 ml/kg, auf 250 ml gerundet, 1,5–4 l. Schritte: 6.000 / 8.000 / 10.000 nach Level.
  - Zieldatum: sanfter Hinweis ab mehr als 1 % Körpergewicht pro Woche abnehmen bzw. 0,5 kg zunehmen.
  - Keine Dosierungsvorschläge für Supplements.
- **Wirkt sofort:** feste Trainingstage steuern den Training-Ring (andere Tage = Ruhetag) und den Plan-Generator; Satzpause, Wiederholungsbereich und Gewichtsschritt sind Standard für neue Übungen und freie Workouts; eigene Schnellmengen und das Standardglas erscheinen im Wasser-Tracker, in der Schnelleingabe und bei „Als Nächstes“.

## Rezepte

Die Rezepte stehen in [`data/recipes.json`](data/recipes.json). Beschreibungen, Zutaten und Schritte sind in eigenen Worten geschrieben, die Quelle ist pro Rezept verlinkt. Statt Fotos gibt es ein Emoji und eine Hintergrundfarbe. Nährwerte sind Schätzungen pro Portion und werden immer mit „ca.“ angezeigt. Die App lädt die Rezepte nur aus der eigenen Datenbank, nichts live aus dem Internet.

Rezepte ändern oder ergänzen: `data/recipes.json` bearbeiten → `npm run recipes:sql` → die neu erzeugte `003_recipes.sql` im SQL Editor ausführen. Bestehende Rezepte werden aktualisiert, Favoriten bleiben erhalten.

## Datenbank-Migrationen

| Datei | Inhalt |
| --- | --- |
| [`supabase/schema.sql`](supabase/schema.sql) | 001 – Grundgerüst: profiles, plans, plan_exercises, workouts, sets |
| [`supabase/migrations/002_aktivitaeten_koerper_fotos_partner.sql`](supabase/migrations/002_aktivitaeten_koerper_fotos_partner.sql) | 002 – body_measurements, activities, activity_types, exercises, progress_photos (+ Storage-Bucket), nudges, steps, neue Profilfelder |
| [`supabase/migrations/003_recipes.sql`](supabase/migrations/003_recipes.sql) | 003 – recipes (31 Rezepte), recipe_favorites |
| [`supabase/migrations/004_habits.sql`](supabase/migrations/004_habits.sql) | 004 – habits, habit_logs, Funktion berlin_today() |
| [`supabase/migrations/005_gesundheit_dashboard.sql`](supabase/migrations/005_gesundheit_dashboard.sql) | 005 – checkins, water_logs, supplements, supplement_logs, routines, routine_steps, routine_step_logs; Profilfelder water_goal_ml, steps_goal, dashboard_layout |
| [`supabase/migrations/006_krafttraining.sql`](supabase/migrations/006_krafttraining.sql) | 006 – Muskelgruppen/Equipment/Bewegung/Ort für exercises, Pause und Wiederholungsbereich für plan_exercises, Aufwärmsatz und RPE für sets, calendar_events |
| [`supabase/migrations/007_laufen_schritte.sql`](supabase/migrations/007_laufen_schritte.sql) | 007 – Laufdetails für activities (duration_sec, run_type, elevation_m, avg_hr), Herkunft für steps, import_tokens, Funktionen create_import_token, revoke_import_token, import_steps |
| [`supabase/migrations/008_ernaehrung.sql`](supabase/migrations/008_ernaehrung.sql) | 008 – user_recipes, meal_plan, shopping_items, recipe_swipes, Funktion recipe_matches, Storage-Bucket recipe-photos |
| [`supabase/migrations/009_gemeinsam.sql`](supabase/migrations/009_gemeinsam.sql) | 009 – gemeinsame Termine in calendar_events (Art, Uhrzeit, Dauer, Ort, Einladung, Serie, Erinnerung), activities.shared_event_id, shared_goals, challenges, streak_requirements, streak_pauses, feed_reactions, bingo_cards, bingo_marks; Funktionen respond_calendar_invite, complete_shared_event, reopen_shared_event, together_status, daily_metrics |
| [`supabase/migrations/010_glowup.sql`](supabase/migrations/010_glowup.sql) | 010 – glowup_programs, glowup_pauses, glowup_tasks, glowup_task_logs, glowup_reflections (alle privat, Guard-Trigger); Funktionen routine_complete, glowup_status; together_status korrigiert (Routinen mit verknüpften Schritten) |
| [`supabase/migrations/011_benachrichtigungen.sql`](supabase/migrations/011_benachrichtigungen.sql) | 011 – notification_settings, push_subscriptions, notifications (privat), push_keys (gesperrt); Ereignis-Trigger, queue_due_notifications, claim_notifications, ensure_push_cron; pg_cron + pg_net |
| [`supabase/migrations/012_qa_indizes.sql`](supabase/migrations/012_qa_indizes.sql) | 012 – Indizes für 25 Fremdschlüssel (rein additiv, keine Datenänderung); Kontrolle `fk_ohne_index = 0` |
| [`supabase/migrations/013_einrichtung.sql`](supabase/migrations/013_einrichtung.sql) | 013 – neue optionale Profilfelder für die Einrichtung (Geburtsjahr, Geschlecht, Kohlenhydrate/Fett, Trinkmengen, Trainingstage/-ort/Equipment, Standards fürs Training), `setup_state`, Ziel „Fitness halten“; Kontrolle `einrichtung_spalten = 15` |
| [`supabase/migrations/014_mehr_rezepte.sql`](supabase/migrations/014_mehr_rezepte.sql) | 014 – 30 weitere Rezepte der FitDuo-Küche (aus `data/recipes-more.json`, erzeugt mit `npm run recipes:sql`). Optional: Die App zeigt sie auch ohne; erst mit 014 lassen sie sich als Favorit merken, einplanen und matchen |
| [`supabase/migrations/015_workout_feedback.sql`](supabase/migrations/015_workout_feedback.sql) | 015 – optionale Spalten `effort`, `day_form` (je 1–5) und `feeling` (bis 200 Zeichen) an `workouts` für das Feedback nach dem Training. Rein additiv, bestehende RLS gilt mit. Ohne 015 blendet die App die Frage aus |
| [`supabase/functions/push-dispatch/`](supabase/functions/push-dispatch/) | Edge Function: Erinnerungen anlegen, Web Push verschicken (VAPID + aes128gcm in `webpush.ts`) |

Jede Migration einzeln und in dieser Reihenfolge im **SQL Editor** ausführen. Alle Dateien können gefahrlos erneut ausgeführt werden.

### Migration 002 ausführen

1. Supabase öffnen → **SQL Editor** → **New query**.
2. Den kompletten Inhalt von `supabase/migrations/002_aktivitaeten_koerper_fotos_partner.sql` einfügen → **Run**.
3. Supabase zeigt eventuell den Hinweis „Potential issue detected“ (wegen `drop policy if exists …`). Das ist erwartbar → **Run query** bzw. **Run and enable RLS** wählen.
4. Prüfen: Unter **Storage** gibt es jetzt den privaten Bucket **progress-photos**. Der Bucket wird von der Migration selbst angelegt, dafür ist kein Klick nötig.

Falls der Bucket nicht erscheint (z. B. weil das Projekt das Anlegen per SQL nicht erlaubt), bitte von Hand anlegen und danach die Migration **noch einmal** ausführen, damit die Zugriffsregeln greifen:

1. **Storage** → **New bucket**
2. Name: `progress-photos` (genau so)
3. **Public bucket: aus**
4. Unter „Additional configuration“: **Restrict file size** 1 MB, **Allowed MIME types** `image/jpeg`
5. **Save**

### Migration 003 ausführen (Rezepte)

1. Supabase öffnen → **SQL Editor** → **New query**.
2. Den kompletten Inhalt von `supabase/migrations/003_recipes.sql` einfügen → **Run**.
3. Beim Hinweis „Potential issue detected“ → **Run and enable RLS** bzw. **Run query** wählen.
4. Am Ende zeigt das Ergebnis `rezepte = 31`.

Fehlt die Migration, zeigt die Seite „Rezepte“ einen Hinweis statt einer Fehlermeldung.

### Migration 004 ausführen (Gewohnheiten)

1. Supabase öffnen → **SQL Editor** → **New query**.
2. Den kompletten Inhalt von `supabase/migrations/004_habits.sql` einfügen → **Run**.
3. Beim Hinweis „Potential issue detected“ → **Run query** bzw. **Run and enable RLS** wählen.
4. Am Ende zeigt das Ergebnis `habits_policies = 3` und `habit_logs_policies = 4`.

Fehlt die Migration, zeigt „Heute“ an Stelle der Gewohnheiten einen Hinweis.

### Migration 005 ausführen (Check-in, Wasser, Supplements, Routinen, Dashboard)

1. Supabase öffnen → **SQL Editor** → **New query**.
2. Den kompletten Inhalt von `supabase/migrations/005_gesundheit_dashboard.sql` einfügen → **Run**.
3. Beim Hinweis „Potential issues detected“ → **Run and enable RLS** wählen.
4. Am Ende zeigt das Ergebnis `checkins 4 · water_logs 4 · supplements 3 · supplement_logs 4 · routines 3 · routine_steps 3 · routine_step_logs 3`.

Fehlt die Migration, zeigt „Heute“ an Stelle der neuen Widgets einen Hinweis. (Im Projekt ist sie bereits ausgeführt.)

### Migration 006 ausführen (Krafttraining)

1. Supabase öffnen → **SQL Editor** → **New query**.
2. Den kompletten Inhalt von `supabase/migrations/006_krafttraining.sql` einfügen → **Run**.
3. Beim Hinweis „Potential issues detected“ → **Run and enable RLS** wählen.
4. Am Ende zeigt das Ergebnis `exercises_cols 5 · plan_cols 3 · set_cols 2 · calendar_policies 4`.

Die Migration ergänzt nur Spalten mit Standardwerten und eine neue Tabelle; bestehende Daten bleiben unverändert. (Im Projekt ist sie bereits ausgeführt.)

### Migration 007 ausführen (Laufen und Schritte-Import)

1. Supabase öffnen → **SQL Editor** → **New query**.
2. Den kompletten Inhalt von `supabase/migrations/007_laufen_schritte.sql` einfügen → **Run**.
3. Beim Hinweis „Potential issue detected“ → **Run query** wählen (betrifft nur `revoke`/`drop policy if exists` an der neuen Tabelle).
4. Am Ende zeigt das Ergebnis `activity_cols 4 · steps_source 1 · token_policies 1 · functions 3`.

Voraussetzung ist die Erweiterung `pgcrypto` im Schema `extensions` (bei Supabase standardmäßig aktiv). Rein additiv; im Projekt bereits ausgeführt.

### Migration 008 ausführen (Ernährung)

1. Supabase öffnen → **SQL Editor** → **New query**.
2. Den kompletten Inhalt von `supabase/migrations/008_ernaehrung.sql` einfügen → **Run**.
3. Beim Hinweis zu RLS → **Run and enable RLS** wählen.
4. Am Ende zeigt das Ergebnis die Anzahl der Regeln je Tabelle: `user_recipes 4 · meal_plan 4 · shopping_items 4 · recipe_swipes 4 · photo_policies 4`.

Rein additiv (neue Tabellen und ein privater Storage-Bucket mit max. 1 MB pro Foto); im Projekt bereits ausgeführt. Ohne die Migration zeigt der Tab „Rezepte“ weiter alle eingebauten Rezepte, die neuen Bereiche einen Hinweis.

### Migration 009 ausführen (Gemeinsam)

1. Supabase öffnen → **SQL Editor** → **New query**.
2. Den kompletten Inhalt von `supabase/migrations/009_gemeinsam.sql` einfügen → **Run**.
3. Beim Hinweis zu RLS → **Run and enable RLS** wählen.
4. Am Ende zeigt das Ergebnis `calendar_cols 9 · policies 26 · functions 5`.

Ergänzt `calendar_events` um neue Spalten (bestehende Termine bleiben unverändert) und legt neue Tabellen und Funktionen an. Statuswechsel bei Challenges und Einladungen prüft die Datenbank selbst (z. B. kann nur der Eingeladene annehmen). Im Projekt bereits ausgeführt. Ohne die Migration zeigen die neuen Bereiche im Tab „Wir“ einen Hinweis; der Rest läuft weiter.

### Migration 010 ausführen (Glow-up)

1. Supabase öffnen → **SQL Editor** → **New query**.
2. Den kompletten Inhalt von `supabase/migrations/010_glowup.sql` einfügen → **Run**.
3. Beim Hinweis zu RLS → **Run and enable RLS** wählen.
4. Am Ende zeigt das Ergebnis `policies 19 · functions 6`.

Rein additiv (neue, private Tabellen und Funktionen). Ersetzt außerdem `together_status`: Routinen mit verknüpften Schritten (Gewohnheit, Supplement, Wasser, Check-in) zählten im gemeinsamen Streak bisher nie als erfüllt – das ist damit behoben. Im Projekt bereits ausgeführt. Ohne die Migration zeigt der Bereich „Glow-up“ einen Hinweis und das Widget bleibt ausgeblendet.

### Migration 011 und Edge Function (Benachrichtigungen)

1. Supabase öffnen → **SQL Editor** → **New query** → kompletten Inhalt von `supabase/migrations/011_benachrichtigungen.sql` einfügen → **Run** (beim RLS-Hinweis **Run without RLS** – RLS wird im Skript selbst eingeschaltet).
2. Ergebnis: `policies 9 · functions 18 · extensions 2` (pg_cron und pg_net).
3. **Edge Functions** → **Deploy a new function** → im Editor `index.ts` und eine zweite Datei `webpush.ts` mit dem Inhalt aus `supabase/functions/push-dispatch/` anlegen → Name `push-dispatch` → **Deploy**. „Verify JWT“ bleibt an. (Mit der CLI: `supabase functions deploy push-dispatch`.)
4. Nichts weiter einrichten: Beim ersten Öffnen der App legt sie über `ensure_push_cron` den minütlichen Aufruf (pg_cron → pg_net → Function, mit dem öffentlichen anon-Key) an. Die VAPID-Schlüssel erzeugt die Function selbst und speichert sie in `push_keys` (für App-Nutzer gesperrt). Es gibt keine Secrets zu setzen.

Im Projekt bereits ausgeführt und bereitgestellt. Ohne Migration bleibt die Glocke ausgeblendet und die Einstellungen erscheinen nicht; der Rest läuft weiter.

### Migration 012 (Indizes)

`supabase/migrations/012_qa_indizes.sql` im SQL Editor ausführen. Ergebnis: `fk_ohne_index 0`. Nur `create index if not exists`, keine Daten- oder Rechteänderung; die App funktioniert auch ohne. Im Projekt bereits ausgeführt (2026-12-11).

### Migration 013 ausführen (Einrichtung)

1. Supabase öffnen → echtes Projekt → **SQL Editor** → **New query**.
2. Den kompletten Inhalt von `supabase/migrations/013_einrichtung.sql` einfügen → **Run**.
3. Prüfen: Die letzte Zeile zeigt `einrichtung_spalten = 15`.

Rein additiv: neue Spalten sind optional (leer = nicht gesetzt), bestehende Werte bleiben unverändert; erlaubt zusätzlich das Ziel „Fitness halten“. Gefahrlos erneut ausführbar. **Ohne die Migration** bleibt die App wie bisher (altes Onboarding, keine Einrichtungskarte, „Einrichten“-Chips blenden das Widget ein). Im Testprojekt ausgeführt (2026-12-11). Nächste Migration wäre `014_…sql`.

### Migration 015 ausführen (Feedback nach dem Training)

1. Supabase öffnen → **SQL Editor** → **New query**.
2. Den kompletten Inhalt von `supabase/migrations/015_workout_feedback.sql` einfügen → **Run**.
3. Prüfen: Unter **Table Editor → workouts** gibt es die Spalten `effort`, `day_form` und `feeling`.

Rein additiv und gefahrlos erneut ausführbar. **Ohne die Migration** erscheint die Karte „Wie war’s?“ auf dem Erfolgsbildschirm nicht; alles andere funktioniert. Die App erkennt die Spalten über `select('*')`, damit entsteht vorher kein Fehler.

### Benachrichtigungen: wie es funktioniert

- **Ereignisse** (Anstupser, Reaktion, Rezept-Match, Challenge-Einladung und -Antwort, Einladung zu gemeinsamen Terminen und Zu-/Absagen, gemeinsames Ziel erreicht, Glow-up geschafft) legen per Trigger eine Mitteilung an.
- **Erinnerungen** (Training, Routinen, Supplements, Wasser, Gewohnheiten, Wochenreport montags, Monatsrückblick am 1., Termin-Erinnerung x Minuten vorher) legt `queue_due_notifications()` jede Minute an – nur wenn wirklich etwas offen ist, höchstens einmal pro Tag und Art, ab der eingestellten Uhrzeit für 2 Stunden (deutsche Zeit, gewählte Wochentage).
- **In der App** erscheint alles unter 🔔 oben rechts (ungelesen-Zähler, Antippen springt an die passende Stelle, Entfernen mit Rückgängig). Aktualisiert beim Öffnen, bei Rückkehr in die App und bei eingehendem Push – kein Polling.
- **Push** pro Gerät unter Profil → Benachrichtigungen. Die Function verschlüsselt selbst (Web Push, aes128gcm, VAPID – ohne Bibliothek, getestet), hält Ruhezeit und Tageslimit ein, schickt nichts, was älter als 3 Stunden ist, und entfernt abgelaufene Geräte. Was nicht als Push rausgeht, bleibt in der App.
- **iPhone/iPad:** Push nur, wenn FitDuo über „Teilen → Zum Home-Bildschirm“ installiert ist (iOS ab 16.4); die App sagt das an der Stelle. Im normalen Safari bleibt es bei der In-App-Übersicht.
- **Kosten:** 1 Function-Aufruf pro Minute ≈ 43 000 im Monat (Free-Tier: 500 000).

### Krafttraining: wie gerechnet wird

Alles regelbasiert in [`src/lib/strength.ts`](src/lib/strength.ts), ohne externe Dienste:

- **Geschätztes 1RM** = Gewicht × (1 + Wdh./30) (Epley), nur bis 12 Wiederholungen.
- **Rekord** erst ab dem zweiten Mal (das erste Mal ist der Startwert). Aufwärmsätze zählen nie.
- **Vorschlag**: Alle Arbeitssätze am oberen Ende des Bereichs (und kein RPE 10) → Gewicht + Schritt (Langhantel 2,5 kg, Kurzhantel 2 kg, Maschine/Kabel 5 kg, Isolationsübungen kleiner). Zweimal in Folge unter dem Bereich → ca. 10 % leichter. Sonst gleiches Gewicht, eine Wiederholung mehr.
- **Muskel-Heatmap**: Hauptmuskel = 1 Satz, Nebenmuskel = ½. Stufen: 0 / unter 5 / unter 10 / 10–20 / über 20 Sätze pro Woche (grobe Orientierung, kein fester Wert).
- **Erholung (Schätzung)** in [`src/lib/recovery.ts`](src/lib/recovery.ts): je Muskel Abstand zum letzten Training und dessen Umfang. Bis 2 Sätze ≈ 24 h, 3–5 Sätze ≈ 48 h, ab 6 Sätzen ≈ 72 h. Unter 24 h „Kürzlich trainiert“, danach bis zur Schwelle „Regeneration läuft“, sonst „Wieder trainierbar“. Immer als Schätzung gekennzeichnet, keine medizinische Aussage. Zu sehen als Karte „Erholung“ unter Training → Pläne und beim Antippen eines Muskels in der Muskelkarte (Training → Analyse). Dort stehen auch letztes Training, Einheiten und Sätze der letzten 28 Tage, kg als Hauptmuskel, Übungen und der Vergleich der letzten 14 Tage mit den 14 davor.
- **Übungsverlauf**: Zeitraum 30 Tage, 90 Tage, 6 Monate, 1 Jahr oder alles. Ein Punkt im Diagramm lässt sich antippen und zeigt Wert, Datum, schwersten Satz und die Veränderung seit dem Anfang des Zeitraums.
- **Workout**: Leiste oben mit „Übung x von y · a von b Sätzen“ (bleibt beim Scrollen stehen), Muskel-Schilder je Übung (Hauptmuskeln hervorgehoben), Pause als Ring mit −15/+15.
- **Plan duplizieren**: kopiert Plan und Übungen als „… (Kopie)“. Schlägt das Kopieren der Übungen fehl, wird die Kopie wieder entfernt.
- Die eingebaute Übungsliste steht im Code ([`src/lib/exerciseCatalog.ts`](src/lib/exerciseCatalog.ts)); Übungen werden über den Namen (inkl. englischer Namen) erkannt.

### Gewohnheiten: wie gezählt wird

- **Tagesgrenze** ist Mitternacht in Berlin (Europe/Berlin), nicht UTC – in der App und in der Datenbank (`berlin_today()`).
- **Abhaken** geht nur für heute und gestern. Ältere Tage lehnt die Datenbank ab. Pro Gewohnheit und Tag gibt es höchstens einen Eintrag.
- **Streaks** werden nicht gespeichert, sondern aus `habit_logs` berechnet ([`src/lib/habits.ts`](src/lib/habits.ts)).
  - Täglich / Wochentage: aufeinanderfolgende geplante Tage. Nicht geplante Tage sind kein Fehltag. Der heutige Tag bricht den Streak nicht, solange er offen ist.
  - X-mal pro Woche: aufeinanderfolgende Wochen (Mo–So), in denen das Ziel erreicht wurde.
- **Rückfall** bei „Lassen“: in der Detailansicht „Heute nicht geklappt – neu starten“. Der aktuelle Streak beginnt neu, der längste bleibt sichtbar.
- **Animationen** laufen per CSS und einem kleinen Canvas-Skript ([`src/lib/confetti.ts`](src/lib/confetti.ts)), jeweils unter 1,5 Sekunden. Bei „Bewegung reduzieren“ (iPhone: Einstellungen → Bedienungshilfen → Bewegung) gibt es nur ein dezentes Einblenden, kein Konfetti.

### Wer sieht was?

| Daten | Ich | Partner |
| --- | --- | --- |
| Aktivitäten, Pläne, Workouts, eigene Typen/Übungen, Schritte | lesen + schreiben | nur lesen |
| Trainingskalender (geplante Trainings, Ruhetage, Termine) | lesen + schreiben | nur lesen |
| Gemeinsame Termine | Ersteller bearbeitet, verschiebt, löscht | Eingeladene sagen zu/ab und schließen mit ab (nur über Datenbank-Funktionen) |
| Gemeinsame Ziele, gemeinsame Bingo-Karte | gemeinsam: beide lesen und aktualisieren, löschen nur der Ersteller | gemeinsam |
| Persönliche Bingo-Karte | lesen + schreiben | nur lesen |
| Challenges und Duelle | beide lesen; Inhalt nach dem Anlegen unveränderlich, Status nach festen Regeln | beide lesen |
| Streak-Anforderungen und Pausentage | lesen + schreiben | nur Bezeichnung und „heute erfüllt ja/nein“ – keine Werte |
| Tageszahlen für Ziele/Duelle (`daily_metrics`) | nur lesen (berechnet) | nur Tageswerte: Schritte, Wasser, aktiv ja/nein, Lauf-km, Anzahl geplanter/erledigter Gewohnheiten – keine Namen |
| Reaktionen im Feed | lesen + schreiben (eine pro Eintrag) | lesen |
| Import-Schlüssel für Schritte | nur Hinweis (letzte 4 Zeichen), anlegen/widerrufen über die App | nichts |
| Gewicht & Körpermaße | lesen + schreiben | nur die Veränderung in % (über `weight_change_percent`) |
| Fortschrittsfotos | lesen + schreiben | nur Fotos mit Sichtbarkeit „Für Partner“ |
| Anstupsen-Nachrichten | Absender und Empfänger | |
| Rezepte | nur lesen (Änderungen nur per SQL Editor) | nur lesen |
| Rezept-Favoriten | lesen + schreiben | nichts |
| Eigene Rezepte und Rezeptfotos | lesen + schreiben | nur lesen |
| Wochen-Speiseplan | lesen + schreiben | nur lesen |
| Einkaufsliste | gemeinsam: beide ergänzen, abhaken und entfernen | gemeinsam |
| Rezept-Swipes | lesen + schreiben | nichts – nur gemeinsame Herzen erscheinen als Match |
| Glow-up-Programme, Aufgaben, Pausen, Reflexionen | lesen + schreiben (Aufgaben ab heute archivieren statt löschen) | nichts |
| Auswertungen (Insights, Wochenreport, Rückblick) | werden nur im eigenen Browser berechnet, nicht gespeichert; ausgeblendete Insights merkt sich das Gerät | gemeinsamer Rückblick zeigt nur, was der Partner ohnehin sieht (Aktivitäten, Schritte, Anzahl erledigter Gewohnheiten) |
| Mitteilungen, Benachrichtigungs-Einstellungen, Push-Geräte | lesen, als gelesen markieren, löschen; Einstellungen ändern; Geräte über `save_push_subscription` an-/abmelden | nichts (Mitteilungen über den Partner entstehen nur aus Dingen, die er dir schickt) |
| Check-ins, Supplements, Routinen | lesen + schreiben (Supplements/Routinen archivieren statt löschen) | nichts |
| Wasser | lesen + schreiben | nur lesen (für spätere gemeinsame Ziele/Duelle) |
| Gewohnheiten und ihre Einträge | lesen + schreiben (archivieren statt löschen) | nur bei „Für Partner sichtbar“ (Standard: aus). Ohne Freigabe nicht einmal der Name. Bei Freigabe ist auch die Notiz lesbar. |

### Weitere Tabellen ergänzen

Jede neue Tabelle mit einer Spalte `user_id` bekommt mit einer Zeile die passenden Regeln:

```sql
select public.apply_standard_rls('public.meine_tabelle'); -- beide lesen, jeder schreibt nur eigene Daten
select public.apply_private_rls('public.meine_tabelle');  -- nur der Besitzer liest und schreibt
```

Neue Änderungen kommen als nächste nummerierte Datei nach `supabase/migrations/` (z. B. `013_…sql`). Der Stand aller Phasen steht in [`IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md).

### Schritte

Die Tabelle `steps` (ein Eintrag pro Tag und Person: `day`, `steps`, `source`) wird auf „Heute“ angezeigt. Werte kommen von Hand oder per iPhone-Kurzbefehl; beide ersetzen den Tageswert.

**Import per Kurzbefehl (ohne Server, ohne Kosten):**

- In der App: „Heute“ → Schritte → **Verlauf** → „Automatisch vom iPhone“ → **Schlüssel erstellen**. Dort steht auch die Schritt-für-Schritt-Anleitung für die Kurzbefehle-App.
- Der Kurzbefehl ruft `POST <Projekt-URL>/rest/v1/rpc/import_steps` auf, mit Header `apikey` (öffentlicher anon-Key) und JSON `{"p_token": "…", "p_steps": 8421}`, optional `"p_day": "2026-12-09"`.
- Die Datenbankfunktion `import_steps` prüft den Schlüssel, erlaubt nur heute und die letzten 7 Tage (Berliner Zeit) und Werte von 0 bis 200.000.
- Gespeichert wird nur der SHA-256-Hash des Schlüssels (Tabelle `import_tokens`, nur für den Besitzer lesbar). Der Klartext erscheint genau einmal. Widerrufen geht in der App; höchstens 5 aktive Schlüssel.
- Eine Edge Function ist dafür nicht nötig: Die Prüfung läuft komplett in Postgres (`security definer`), der Schlüssel kann nur Schritte schreiben.
- Ehrlich: Die Kurzbefehl-Schritte sind nach Apple-Bezeichnungen beschrieben, aber nicht auf einem echten iPhone durchgespielt. Der Aufruf selbst ist getestet (gültig, ungültig, widerrufen, Datum, Grenzwerte).
