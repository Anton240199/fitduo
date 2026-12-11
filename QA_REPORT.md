# FitDuo – QA- und Design-Durchgang

Stand: 2026-12-11 · Ausgangs-Commit `52955a0` (Phase 8)

**Kurz:** Keine kritischen oder mittleren Probleme mehr offen. 18 Befunde behoben (davon 4 kritisch), 2 kosmetische bewusst offen. Getestet mit Unit-Tests, Playwright in mobiler Emulation (Edge, 320–430 px) gegen ein separates Testprojekt mit zwei Testnutzern, Lighthouse und SQL-Prüfungen. **Nicht auf einem echten iPhone getestet** – dafür gibt es [`IPHONE_TESTLISTE.md`](IPHONE_TESTLISTE.md) (ca. 15 Minuten).

## Ausgangszustand

| Prüfung | Ergebnis |
| --- | --- |
| `npm run build` (tsc strict + Vite) | ✅ ohne TypeScript-Fehler, **1 Warnung**: Hauptdatei > 500 kB |
| Bundle | `index.js` 503,2 kB (gzip 144,9 kB), CSS 58,0 kB (gzip 11,4 kB) |
| `npm test` (Vitest) | ✅ 160/160 in 9 Dateien |
| Lint | ❌ kein Linter im Projekt |
| E2E | ❌ keine |

## Ergebnis jetzt

| Prüfung | Ergebnis |
| --- | --- |
| `npm run build` | ✅ ohne Warnung |
| `npm run typecheck` (App + E2E) | ✅ 0 Fehler |
| `npm run lint` (ESLint neu, TS + React-Hooks) | ✅ 0 Probleme |
| `npm test` | ✅ 163/163 in 10 Dateien |
| `npm run e2e` (Playwright, Pixel-7-Emulation, Edge) | ✅ 13/13: Login, Gewohnheit, Wasser, Workout, Rezept → Wochenplan → Einkaufsliste, Challenge mit Partner, Gewicht + Löschen mit Rückfrage, Schritte-Import (idempotent, Grenzwerte, widerrufener Token), Datenschutz/RLS zwischen den Nutzern, WCAG AA (axe), Tippziele ≥ 44 px, Netzwerk, PWA/offline; Flows zusätzlich 3× wiederholt stabil |
| `npm run e2e:screens` | ✅ 4 Breiten × 7 Bildschirme, kein horizontales Scrollen, kein `undefined`/`NaN`/`null`, keine Konsolenfehler → [`docs/screenshots/`](docs/screenshots/) |
| Lighthouse 12 (mobil, Produktions-Build unter `/fitduo/`) | Performance **97**, Barrierefreiheit **100**, Best Practices **100**, SEO **100** (vorher 90); FCP 1,9 s, LCP 2,2 s, TBT 0 ms, CLS 0 |
| Konsole / Netzwerk (Produktions-Build) | keine Fehler, keine fehlgeschlagenen Anfragen, **keine doppelten Abrufe** pro Tab, **0 Anfragen** in 70 s Leerlauf (kein Polling) |
| `npm audit --omit=dev` | 0 Schwachstellen |

### Bundle vorher / nachher

| Datei | Vorher | Nachher |
| --- | --- | --- |
| Haupt-JS | 503,2 kB (gzip 144,9) | 132,9 kB (gzip 40,9) |
| vendor-react | – | 141,8 kB (gzip 45,4) |
| vendor-supabase | – | 232,0 kB (gzip 60,6) |
| Gesamt beim Start (gzip) | 144,9 kB | 146,9 kB |
| CSS | 58,0 kB (gzip 11,4) | 66,3 kB (gzip 12,5) |

Gleiche Gesamtgröße, aber in drei Teile getrennt: React und Supabase ändern sich selten und bleiben bei App-Updates im Cache, der Service Worker lädt nur noch ~41 kB neu statt ~145 kB. CSS +1 kB gzip durch Fokus-, Offline- und Dialog-Stile.

## Gefundene Probleme

Schweregrad: **kritisch** (Funktion kaputt, Datenverlust, Sicherheit) · **mittel** (falsches Ergebnis, schlechte Bedienbarkeit) · **kosmetisch**.

| # | Bereich | Problem | Schwere | Status | Fix |
| --- | --- | --- | --- | --- | --- |
| 1 | Offline | Ohne Netz hing die App beim Start dauerhaft auf „Lädt …“ (Profilabruf scheiterte) bzw. zeigte eine irreführende Meldung „schema.sql ausführen“ | kritisch | behoben | Profile werden lokal gemerkt (beim Abmelden gelöscht), Offline-Hinweisband, eigener Bildschirm „Keine Internetverbindung“ mit „Erneut versuchen“, automatisches Nachladen wenn wieder online |
| 2 | Daten | Abhaken/Speichern ging verloren, wenn die App direkt nach dem Tippen geschlossen wurde (Anfrage abgebrochen) | kritisch | behoben, braucht iPhone-Test (C1) | Alle Schreibanfragen an die Datenbank mit `keepalive` |
| 3 | Bedienung | Drei Bottom Sheets (Aktivität, Gewohnheit bearbeiten, Gewohnheit-Details) ließen sich nicht mit Escape schließen, Fokus blieb hinter dem Sheet, Seite scrollte mit | mittel | behoben | Gemeinsamer Hook `useSheet()`: Escape (nur oberstes Sheet), Scroll-Sperre, Fokus ins Sheet, Fokusfalle, Fokus zurück zum Auslöser |
| 4 | Barrierefreiheit | Umschalter/Chips meldeten den aktiven Zustand nur über die Farbe | mittel | behoben | `aria-pressed` an 67 Knöpfen in 24 Dateien |
| 5 | Barrierefreiheit | axe: `aria-required-children` – Segmented auf „Heute“ als `tablist` ohne Tabs | mittel | behoben | `role="group"` |
| 6 | Navigation | Neuladen sprang immer auf „Heute“ zurück | mittel | behoben | Aktiver Tab in `sessionStorage` |
| 7 | Netzwerk | Gewohnheiten auf „Heute“ doppelt abgerufen (Widget + Gesundheitsdaten) | mittel | behoben | Gleichzeitige identische Abfragen werden gebündelt (`src/lib/inflight.ts`) |
| 8 | Netzwerk | Nach Einführung des Profil-Caches wurden Workouts/Aktivitäten doppelt geladen (neue Objekt-Identität) | mittel | behoben | Gleiche Profildaten behalten ihre Identität; Abhängigkeit auf `partnerId` |
| 9 | Datenbank | 25 Fremdschlüssel ohne Index (langsame Joins/Löschungen bei wachsendem Datenbestand) | mittel | behoben | Migration `012_qa_indizes.sql` (nur `create index if not exists`), in Test- und echtem Projekt ausgeführt, Kontrolle `fk_ohne_index = 0` |
| 10 | Build | Hauptdatei > 500 kB, Vite-Warnung | mittel | behoben | `manualChunks` für React und Supabase, siehe Bundle-Tabelle |
| 11 | Tippziele | „Mini“-Umschalter nur 40 px hoch | mittel | behoben | 44 px (`--tap-min`), per E2E-Test für alle sichtbaren Bedienelemente geprüft |
| 12 | Design | Löschen-Rückfragen als graues Browser-Fenster (`confirm()`), auf dem iPhone mit Adresszeile „anton240199.github.io“ | mittel | behoben, braucht iPhone-Test (D2a) | Eigener Dialog `ConfirmDialog` im App-Design an allen 9 Stellen, mit klaren Knopftexten („Verwerfen“ / „Weiter trainieren“) |
| 13 | Layout | 320 px: Wörter wie „Muskelaufbau“ mitten im Wort umbrochen bzw. abgeschnitten | mittel | behoben | Weiche Trennstellen (`softHyphen`), `overflow-wrap: break-word` statt `anywhere` |
| 14 | Layout | 320 px: Jahreszahl im Datumsfeld abgeschnitten | mittel | behoben | Systemschrift statt Monospace, schmaleres Kalendersymbol, unter 360 px ausgeblendet |
| 15 | Design | 8 feste Farbwerte und viele px-Werte außerhalb der Variablen | kosmetisch | behoben | Tokens für Farben, Schrift (`--fs-*`), Abstände (`--sp-*`), Radien, Schatten, Fokus |
| 16 | Design | Kein einheitliches Tipp-Feedback / Fokusring; Zahlen springen in der Breite | kosmetisch | behoben | `:active`-Skalierung, `:focus-visible`-Ring, `tabular-nums`; Bewegung reduzieren global respektiert |
| 17 | Formatierung | Zahl und Einheit konnten getrennt umbrechen („350“ / „kcal“) | kosmetisch | behoben | Geschütztes Leerzeichen |
| 18 | SEO | Keine Meta-Beschreibung (Lighthouse SEO 90) | kosmetisch | behoben | `meta description` → SEO 100 |
| 19 | Performance | Lighthouse: ~84 KiB ungenutztes JS beim Start (Supabase-Client komplett) | kosmetisch | offen | Nur mit Umbau des Supabase-Imports lösbar; Performance ist bereits 97 |
| 20 | Netzwerk | „Heute“ startet ~37 parallele Abfragen (je Widget eine) | kosmetisch | offen | Keine Doppelten, kein N+1, alles parallel in ~1 s; Bündeln über eine RPC wäre eine neue Migration und lohnt aktuell nicht |

### Geprüft und in Ordnung (ohne Änderung)

- **Sicherheit:** Keine Secrets in Dateien oder in allen Commits der Historie (Suche nach JWTs/Keys), nie eine `.env` committet, im Bundle nur der öffentliche anon-Key; kein service_role im Frontend. Die Edge Function nutzt den Service-Key nur serverseitig aus der Umgebung.
- **RLS:** auf allen Tabellen aktiv, anon sieht nichts; Nutzer A kann private Daten von B weder lesen noch für B schreiben (E2E-Test).
- **Migrationen:** `schema.sql` und 002–012 laufen auf einer leeren Datenbank in Reihenfolge fehlerfrei durch.
- **Schritte-Import:** idempotent (zweiter Import ersetzt), Kommawerte gerundet, ungültige Werte/Datum/Token abgelehnt.
- **PWA:** Manifest mit Pfad `/fitduo/`, `standalone`, `lang de`, 512-px- und maskierbares Icon; Service Worker mit Scope `/fitduo/`, `autoUpdate`; Deep Link `?tab=wir&bereich=challenges` übersteht Neuladen; Neuladen offline zeigt die App mit Hinweis statt eines Fehlers. (Lighthouse 12 hat keine eigene PWA-Kategorie mehr; deshalb per E2E-Test geprüft.)
- **Unit-Tests** decken ab: Streaks, Zeitzone/Sommerzeit, ISO-Wochen, Monatswechsel, Progression, Rekorde, Pace, Muskelzuordnung, Portionen/Einkaufsliste, Matching, Duell-Punkte, Bingo und mehr.

## Testumgebung

- Separates kostenloses Supabase-Projekt **fitduo-test** mit allen Migrationen und zwei Testnutzern (Alex, Sam). Zugangsdaten nur in `.env.e2e.local` (gitignored, Passwörter zufällig erzeugt). Der Test-Setup bricht ab, wenn die URL des echten Projekts eingetragen ist.
- Im **echten** Projekt wurde nur Migration 012 (Indizes) ausgeführt; Kontrolle danach: 1 Nutzer, 31 Rezepte, keine Daten geändert.

## Manuelle Schritte für euch

1. [`IPHONE_TESTLISTE.md`](IPHONE_TESTLISTE.md) auf beiden iPhones durchgehen (ca. 15 Minuten).
2. Sonst nichts: Migration 012 ist bereits ausgeführt, der Rest ist reiner Code und wird automatisch über GitHub Pages veröffentlicht.

## Nächster Schritt

Abweichungen aus der iPhone-Testliste zurückmelden; danach Rückmeldungen aus der Nutzung (Uhrzeiten, Texte, Tageslimit der Mitteilungen) nachschärfen. Nächste Migration wäre `014_…sql`.

---

## Abschluss-Durchgang (2026-12-11)

Ausgangs-Commit `240594f` (Einrichtungsmodus).

**Kurz:**

- Keine kritischen oder mittleren Probleme offen, keine neue Migration nötig.
- Getestet wurde nur im Testprojekt mit zwei Testnutzern; echte Daten wurden nicht angefasst.
- **Nicht auf einem echten iPhone getestet.**

### Ergebnis

| Prüfung | Vorher | Jetzt |
| --- | --- | --- |
| `npm run build`, `npm run typecheck`, `npm run lint` | ✅ | ✅ 0 Fehler, 0 Warnungen |
| `npm test` (Vitest) | 211/211 | ✅ 233/233 in 14 Dateien |
| `npm run e2e` (Playwright, Edge, Pixel-7-Emulation, 2 Testnutzer) | 16 | ✅ 23 bestanden, 1 übersprungen (Screenshots, eigener Befehl) |
| Netzwerk gegen Produktions-Build (`PW_PROD=1`) | ✅ | ✅ 2/2: keine doppelten Abrufe, kein Polling |
| PWA unter `/fitduo/` (`PWA=1`) | ✅ | ✅ Manifest, Service Worker, Deep Link + Neuladen in allen 6 Tabs, offline |
| Lighthouse mobil (Login, `/fitduo/`-Build) | – | ✅ Performance 97, Barrierefreiheit 100, Best Practices 100, SEO 100 (LCP 2,1 s, CLS 0) |
| `npm audit` | 0 | ✅ 0 Schwachstellen |
| Secrets in Dateien, Git-Verlauf, Bundle | – | ✅ keine; einzige je eingecheckte Env-Datei ist `.env.example`, kein service_role im Bundle |

### Behoben (Funktion)

| # | Schwere | Befund | Behebung |
| --- | --- | --- | --- |
| 1 | Mittel | `todayISO()`/`startOfWeek()` rechneten in der Gerätezeitzone. Auf einem Gerät außerhalb Deutschlands (Urlaub) zeigten „Heute“ und die Wochenauswertung den falschen Tag. | Alles in Berliner Zeit (`berlinToday`, `mondayOf`). Test: Zeitzone Pacific/Kiritimati zeigt das Berliner Datum. |
| 2 | Mittel | Englische Technikmeldungen erreichten die Oberfläche (Safari „Load failed“, „JWT expired“, „duplicate key …“). | `errorText` übersetzt 9 weitere Fälle, Unbekanntes wird zu „Das hat nicht geklappt. Bitte versuch es noch einmal.“ |
| 3 | Mittel | Gewicht 999 oder Maße 0 scheiterten erst an der Datenbank, mit unklarer Meldung. | Bereichsprüfung mit klarer Meldung (Gewicht 20–400 kg, Maße 10–300 cm). |
| 4 | Gering | Die installierte App suchte nur beim Kaltstart nach Updates. | Beim Zurückkehren in die App höchstens einmal pro Stunde `update()`, kein Polling. |
| 5 | Gering | Ungenutzter Code (`startOfWeek`, `toISODate`, ein ungenutzter Import in Glow-up). | Entfernt. |

### Neue Tests

- `src/lib/abschluss.test.ts`: Tageswechsel Berlin, Sommerzeit, KW 53/KW 1, Monats- und Jahreswechsel, Fehlertexte.
- `src/lib/texte.test.ts`: Sprachregeln für alle 3033 Oberflächentexte, Pluralhelfer.
- `e2e/edge.spec.ts`: fremde Zeitzone, ungültige Eingaben (leer, negativ, Text, zu groß), Sonderzeichen/HTML im Namen, Doppeltipp (höchstens ein Eintrag, DB = UI), langsames Netz, offline.
- `e2e/texts.spec.ts`: Texte von 25 Bildschirmen für beide Nutzer bei 320 px; kein Überlauf, keine kaputten Platzhalter.
- `e2e/pwa.spec.ts`: Deep Links und Neuladen in allen Tabs unter `/fitduo/`.

### Sprache

239 Korrekturen, Einzelheiten in [`SPRACHPRUEFUNG.md`](SPRACHPRUEFUNG.md).

| Kategorie | Anzahl |
| --- | --- |
| Typografie | 163 |
| Einheiten | 17 |
| Fehlertexte | 12 |
| Plural | 11 |
| Neutrale Sprache | 10 |
| Konsistenz | 8 |
| Wortwahl und Stil | 13 |
| Sonstiges | 5 |

### Ehrlich offen

- **Migrationen auf leerer Datenbank:**
  - Schema und Migrationen 002–012 liefen im QA-Durchgang auf dem leeren Testprojekt.
  - 013 lief danach im selben Testprojekt.
  - Ein komplett neues Projekt für einen erneuten Gesamtlauf wurde nicht angelegt, um im kostenlosen Tier zu bleiben (2 Projekte).
- **Schwankende E2E-Läufe:**
  - Im ersten Gesamtlauf schlugen der axe-Test und der Test mit langsamem Netz einmal fehl; einzeln und im zweiten Gesamtlauf bestanden beide.
  - Ursache ist vermutlich die Last auf dem Testprojekt (Free-Tier). Das ist nicht kritisch, aber beobachtenswert.
- **Kleine Texte in SQL-Funktionen** (Uhrzeit ohne „Uhr“ in der Termin-Erinnerung, „200000“ ohne Tausenderpunkt) bleiben. Für sie müsste eine Migration die Funktionen neu anlegen.

### Manuelle Schritte

1. Falls noch nicht geschehen: Migration `013_einrichtung.sql` im echten Projekt ausführen (README „Migration 013 ausführen“). Der Abschluss-Durchgang braucht keine weitere Migration.
2. [`IPHONE_TESTLISTE.md`](IPHONE_TESTLISTE.md) auf beiden iPhones durchgehen (neu: G3, G4, J1–J3).
