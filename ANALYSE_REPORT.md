# FitDuo – Gesamtanalyse

Stand: 15. Dezember 2026, Commit `331b3b6`. Reine Analyse: Am App-Code, an Migrationen und an der Konfiguration wurde nichts geändert.

**Grundlage:** Code, Migrationen und Dokumentation gelesen. App lokal gegen das Testprojekt gestartet, mit zwei Testpersonen und einem halben Jahr Daten: 96 Workouts, 1.584 Sätze, 162 Aktivitäten, 120 Tage Schritte. Alle Tabs und Bereiche bei 390 px fotografiert, Stichproben bei 320 und 430 px, dazu leere Zustände.

**Grenzen:**
- Nichts davon lief auf einem echten iPhone. Getestet wurde in Edge mit Pixel-7-Emulation.
- Die Datenbank erlaubt das Abhaken von Gewohnheiten nur für heute und gestern. Den langen Gewohnheitsverlauf habe ich deshalb beim Lesen simuliert.
- Das echte Projekt habe ich nicht abgefragt.
- Nur überflogen habe ich Routinen-, Supplement- und Planeditor, Fotovergleich und die hinteren Schritte der Einrichtung.

**Person A** (Testname Alex) trainiert viermal pro Woche. **Person B** (Testname Sam) nutzt Gewohnheiten, Ernährung und Motivation.

---

## 1. Kurzfazit

FitDuo ist technisch solide und optisch eigenständig, kann aber inzwischen mehr, als zwei Menschen im Alltag pflegen. Die fünf wichtigsten Befunde:

1. **Ab 1.000 Häkchen zeigt die App falsche Gewohnheiten.** Neue Haken wirken offen, Streaks verschwinden (T1).
2. **Der „+“-Knopf liegt über Dialogen und über „Pause überspringen“** (M1).
3. **Ernährung misst nur Geplantes, nicht Gegessenes.** Für B bleibt der Ring meist leer (M4).
4. **Sechs Streak-Zähler und fünf Formen gemeinsamer Ziele** konkurrieren miteinander (Abschnitt 3).
5. **Im Workout fehlen der Vergleich und ein hörbares Pausenende.** „Übernehmen“ kann sogar Wiederholungen senken (M2, M3).

| Bereich | Note | Begründung |
|---|---|---|
| Funktionsumfang | 2 | Alles Nötige ist da, aber zu viel Doppeltes; Ernährung bleibt halb fertig |
| Design | 2– | Ruhige Palette, klare Ringe; viele gleich laute Karten, blasse Diagramme, Emojis als Icons |
| Bedienung | 3+ | Kurze Wege, aber verdeckte Knöpfe und eine sehr lange Startseite |
| Technik | 2– | Gute Tests, schnell, sauber; abgewertet wegen der 1.000er-Grenze |
| **Gesamt** | **2–3** | Guter Kern, der vom Weglassen mehr gewinnt als vom Ausbauen |

---

## 2. Top-15-Maßnahmen

Sortiert nach Nutzen im Verhältnis zum Aufwand.

| # | Maßnahme | Aufwand | Nutzen | Risiko |
|---|---|---|---|---|
| M1 | „+“ ausblenden, wenn Dialog oder Pause offen ist | klein | groß | gering |
| M2 | „Übernehmen“ darf nie verschlechtern | klein | groß | gering |
| M3 | Gewohnheiten und Bestwerte vollständig laden | mittel | groß | mittel |
| M4 | „Gegessen“ statt nur „geplant“ | mittel | groß | mittel |
| M5 | Migration 013 im echten Projekt ausführen | klein | groß | gering |
| M6 | Pausenende hörbar, Bildschirm bleibt an | klein | groß | gering |
| M7 | Meilenstein-Meldung schließt sich selbst | klein | mittel | gering |
| M8 | „Heute“ auf das Wesentliche kürzen | mittel | groß | mittel |
| M9 | Training: nächsten Plan hervorheben | klein | groß | gering |
| M10 | Workout-Abschluss mit Vergleich | mittel | groß | gering |
| M11 | Erinnerungen pro Tageszeit | mittel | groß | mittel |
| M12 | Ziele, Challenges und Wochenwertung zusammenlegen | groß | groß | mittel |
| M13 | Diagramme lesbar machen | klein | mittel | gering |
| M14 | Laufprotokoll der Push-Aufgabe aufräumen | klein | mittel | gering |
| M15 | Eine Toast-Komponente für alles | mittel | mittel | gering |

### M1 – „+“ verdeckt Bedienelemente
- **Problem:** Dialog und „+“ haben beide `z-index: 20` (`src/index.css:309` und `:1755`). Der „+“-Knopf kommt später im HTML und liegt deshalb oben. Er verdeckt „Als Ziel speichern“ ([Bild](docs/analyse/sheet-plus-verdeckt.jpg)), Schalter in „Dashboard anpassen“ und die Dauerwahl der Challenge ([Bild](docs/analyse/wir-challenge-neu.jpg)). Im Workout liegt er fast deckungsgleich auf „⏭ Pause überspringen“ ([Bild](docs/analyse/workout-pause.jpg)): Wer überspringen will, öffnet die Schnelleingabe.
- **Vorschlag:** „+“ ausblenden, solange ein Dialog offen ist, und während eines laufenden Workouts ganz weglassen.
- **Betroffen:** `src/index.css`, `src/App.tsx`, `src/components/Sheet.tsx`

### M2 – Trainingsvorschlag kann zurückwerfen
- **Problem:** Letztes Mal 77,5 kg × 11/9/8. Der Vorschlag lautet „77,5 kg × 9, eine Wiederholung mehr“, weil er vom schwächsten Satz ausgeht. „Übernehmen“ setzt alle Sätze auf 9, also sinkt Satz 1 von 11 auf 9 ([Bild](docs/analyse/workout-ganz.jpg)).
- **Vorschlag:** Pro Satz steigern (11/10/9) oder mindestens den Wert vom letzten Mal behalten. Die Werte gleich vorausfüllen, dann entfällt der Knopf.
- **Betroffen:** `src/lib/strength.ts:128` (`suggestProgression`), `src/components/ActiveWorkout.tsx:379`, Tests

### M3 – 1.000-Zeilen-Grenze
- **Problem:** siehe T1.
- **Vorschlag:** Für „Heute“ nur die letzten 62 Tage laden. Streaks und Bestwerte über eine Datenbankfunktion oder seitenweise holen. Zusätzlich einen Test mit mehr als 1.000 Zeilen schreiben.
- **Betroffen:** `HabitsToday.tsx:34`, `PartnerPage.tsx:95` und `:119`, `ActiveWorkout.tsx:134` und `:414`
- **Risiko:** mittel, weil Streaks exakt gleich bleiben müssen.

### M4 – Ernährung erfasst nicht, was gegessen wurde
- **Problem:** Der Ring zählt das Eiweiß der eingeplanten Gerichte, eine Portion pro Eintrag, auch wenn niemand sie isst ([Bild](docs/analyse/sheet-ernaehrung.jpg)). Auswärts essen oder ein Quark zwischendurch geht nicht. Freitext zählt 0 g. Ein Kalorienziel gibt es, einen Tagesstand dazu nicht.
- **Vorschlag:** Am Planeintrag ein Haken „gegessen“. Dazu eine Schnelleingabe „+10 / +20 / +30 g Eiweiß“ und die vier zuletzt genutzten Mahlzeiten. Keine Lebensmitteldatenbank, kein Barcode.
- **Betroffen:** `src/lib/rings.ts`, `RingQuickSheet.tsx`, `MealPlanWeek.tsx`, eine neue Migration
- **Risiko:** Alte Tage brauchen eine Regel. Vorschlag: Vergangene Planeinträge gelten als gegessen.

### M5 – Migration 013 fehlt im echten Projekt
- **Problem:** Nach bisherigem Stand ist sie nur im Testprojekt ausgeführt. Dann seht ihr die neue Einrichtung, feste Trainingstage und eigene Trinkmengen nicht, sondern das alte Onboarding.
- **Vorschlag:** Migration im SQL Editor ausführen (README, Abschnitt „Migration 013 ausführen“). Danach kann `Onboarding.tsx` (rund 170 Zeilen) entfallen.

### M6 – Pausenende bleibt unbemerkt
- **Problem:** Am Pausenende gibt es nur `navigator.vibrate`. Das unterstützt iOS nicht. Ein Ton fehlt, und der Bildschirm kann während der Pause ausgehen.
- **Vorschlag:** Kurzer, abschaltbarer Ton und Wake Lock während des Workouts. Ein Ton bei gesperrtem Gerät ist in einer PWA nicht zuverlässig möglich; das sollte die App auch so sagen.
- **Betroffen:** `ActiveWorkout.tsx`. Muss auf einem echten iPhone geprüft werden.

### M7 – Meilenstein blockiert die Bereichswahl
- **Problem:** „3 Tage gemeinsam!“ legt sich über Titel, Glocke und Bereichsumschalter und bleibt stehen, bis jemand „Schließen“ tippt ([Bild](docs/analyse/wir-meilenstein-verdeckt.jpg)). Im Test war der Umschalter vier Minuten lang nicht bedienbar.
- **Vorschlag:** Nach sechs Sekunden ausblenden oder in die Streak-Karte einbauen.
- **Betroffen:** `TogetherStreak.tsx:213`

### M8 – „Heute“ ist zu lang
- **Problem:** Eingeklappt 3,0 Bildschirme, ausgeklappt 4,7 (A) und 5,3 (B). Wasser, Gewohnheiten, Routinen, Check-in und Supplements stehen jeweils zweimal da: als kleiner Ring und als Karte. Für B liegt die erste Gewohnheit unter der ersten Bildschirmseite ([Bild](docs/analyse/heute-ganz-person-b.jpg)).
- **Vorschlag:** Standard: Ringe, „Als Nächstes“, Gewohnheiten, Training heute, Partnerzeile. Alles andere öffnet sich über die kleinen Ringe. Ziel: höchstens zwei Bildschirme.
- **Betroffen:** `src/lib/dashboard.ts`, `TodayPage.tsx`, `RingsHero.tsx`
- **Risiko:** Eigene Anordnungen bleiben unangetastet. Nur der Standard ändert sich.

### M9 – Kein Hinweis auf den nächsten Plan
- **Problem:** Vier gleich laute Karten mit vier grünen Knöpfen „Workout starten“ ([Bild](docs/analyse/training-plaene.jpg)). Welcher Plan heute dran ist, steht nur auf „Heute“ und nur, wenn der Kalender gepflegt ist.
- **Vorschlag:** Oben eine große Karte „Heute dran: Oberkörper B, zuletzt vor 4 Tagen“. Reihenfolge aus Kalender, sonst der am längsten nicht trainierte Plan. Die übrigen Pläne als schmale Zeilen.
- **Betroffen:** `TrainingPage.tsx`

### M10 – Workout-Abschluss ohne Belohnung
- **Problem:** Vier Zahlen ohne Vergleich und „Fertig“ ([Bild](docs/analyse/workout-ende.jpg)). Genau hier will A den Fortschritt sehen.
- **Vorschlag:** „+320 kg gegenüber letztem Mal“, beste Übung, Rekorde namentlich, nächstes geplantes Workout. Die Reaktion des anderen kommt dann über den vorhandenen Feed.
- **Betroffen:** `ActiveWorkout.tsx` (Abschluss als eigene Komponente)

### M11 – Erinnerungen passen nicht zur Tageszeit
- **Problem** (`011_benachrichtigungen.sql:353–413`):
  - Supplements: eine Meldung um 8 Uhr, auch für Abendeinnahmen.
  - Routinen: eine Meldung um 7:30 Uhr für Morgen- und Abendroutine zusammen.
  - Training: nur mit Kalendereintrag. Der Plangenerator trägt vier Wochen ein (`PlanGenerator.tsx:56`), danach endet die Erinnerung ohne Hinweis.
- **Vorschlag:** Morgens und abends getrennt erinnern. Training zusätzlich aus `training_weekdays` ableiten.
- **Betroffen:** neue Migration, `NotificationSettings.tsx`

### M12 – Ein System für gemeinsame Ziele
Siehe Abschnitt 3.

### M13 – Diagramme sind zu blass
- **Problem:** Balkenfüllung `--accent-soft` auf der Karte hat nur Kontrast 1,15:1. Sichtbar ist fast nur die Oberkante ([Laufen](docs/analyse/training-laufen.jpg), [Analyse](docs/analyse/training-analyse.jpg)). Nötig wären 3:1 für Grafiken.
- **Vorschlag:** `.bar-fill` mit `--accent` (3,45:1), aktuelle Woche mit `--accent-strong`, Spur fast unsichtbar.
- **Betroffen:** `src/index.css:898–900`

### M14 – Protokolltabelle wächst unbegrenzt
Siehe T3.

### M15 – Uneinheitliche Rückmeldungen
- **Problem:** Es gibt eine zentrale `Toast.tsx`, aber ein Dutzend Komponenten baut eigene Meldungen mit eigener Dauer (6 oder 8 Sekunden).
- **Vorschlag:** Alles über eine Schnittstelle: `toast(text, { undo })`, einheitlich sechs Sekunden, immer unten.
- **Betroffen:** `MealPlanWeek`, `ShoppingList`, `RecipeMatch`, `GlowupSection`, `RunSection`, `Challenges`, `Bingo`, `SharedCalendar`, `SharedGoals`, `TogetherStreak`, `ActiveWorkout`

---

## 3. Vereinfachen oder streichen

Grundsatz: erst ausblenden, dann entfernen. Tabellen bleiben mindestens drei Monate erhalten.

### Wo sich Konzepte überschneiden

| Frage im Alltag | Heute dafür vorhanden |
|---|---|
| „Habe ich X heute gemacht?“ | Gewohnheit, Routineschritt, Supplement, Glow-up-Aufgabe, Streak-Bedingung, Bingo-Feld |
| „Schaffen wir das zusammen?“ | Gemeinsames Ziel, Challenge „Gemeinsam“, gemeinsames Bingo, gemeinsamer Streak |
| „Wer ist besser?“ | Wochenwertung, Challenge „Wettbewerb“, Duell |
| „Wie lange schon?“ | Ringe-, Gewohnheits-, Schritte-, Aktivitäts-, gemeinsamer und Glow-up-Streak |
| „Ich pausiere“ | Ruhetag, Streak-Pause, Glow-up-Pause |

### Empfehlungen

| Was | Empfehlung | Begründung | Folge für Daten |
|---|---|---|---|
| Challenge „Gemeinsam“ | In „Gemeinsame Ziele“ aufgehen lassen | Gleiche Messgrößen (`GOAL_SOURCES`), zwei Orte | Laufende zu Ende führen, neue nur noch als Ziel |
| Challenge „Wettbewerb“ | Streichen, Duell behalten | Das Duell misst fairer, am eigenen Ziel | Alte bleiben im Verlauf sichtbar |
| Challenge „Persönlich“ | Streichen | Dafür gibt es Gewohnheiten und Glow-up | wie oben |
| Wochenwertung | Als dauerhaftes Duell zeigen oder streichen | Steht eingeklappt ganz unten | Wird berechnet, nichts geht verloren |
| Persönliches Bingo | Streichen | Das gemeinsame Bingo ist der nettere Teil | Karten ausblenden, Tabelle behalten |
| Glow-up | Als „Programm“ auf Gewohnheiten aufsetzen | Rund 1.760 Zeilen für eine dritte Abhakliste; bei B standen drei von vier Aufgaben doppelt auf „Heute“ | Bestehende Programme zu Ende laufen lassen, Reflexionen behalten |
| Routinen | Behalten, aber als Gruppe von Gewohnheiten denken | Nützlich für B; „Zehn Seiten lesen“ kann heute an drei Stellen stehen | Verknüpfte Schritte zeigen schon auf Gewohnheiten |
| Streaks | Nur drei sichtbar: Ringe, je Gewohnheit, gemeinsam | Sechs Flammen bedeuten nichts mehr | Reine Berechnung |
| Widget-Verwaltung mit 15 Einträgen | Auf Ein/Aus und „nach oben“ kürzen | 45 Bedienelemente für eine einmalige Aufgabe | Gespeicherte Anordnung bleibt lesbar |
| Rezept-Matching | Von der Hauptebene in „Rezepte“ verschieben | Nach 31 Rezepten ist es durch | Keine |
| Halbmarathon- und Marathon-Rekorde ohne Lauf | Leere Zeilen ausblenden | Fünfmal „noch kein Lauf“ demotiviert | Keine |
| Ziele in mehreren Dialogen | Nur im Profil und im Detaildialog ändern | Schrittziel ist an drei Stellen änderbar, mit verschiedenen Grenzen | Keine |

**Vermutlich nie oder selten genutzt** (Einschätzung, keine Messung): persönliches Bingo, Challenge „Persönlich“, Körpermaße im Wochentakt, RPE pro Satz, Getränkearten, Monats-Story als Bild, eigene Aktivitätstypen. Sie stören wenig, solange sie eingeklappt bleiben.

### Tippwege der zehn häufigsten Aktionen (ab App-Start)

| Aktion | Tipps | Bewertung |
|---|---|---|
| Satz abhaken (im Workout) | 1 | gut |
| Gewohnheit abhaken | 1 | gut, aber 1,7 Bildschirme scrollen |
| Schritte eintragen | 1 über den Ring, dann Zahl und Speichern | gut |
| Wasser | 1 in der Karte (2,3 Bildschirme tief), sonst 2 | 1 Tipp, sobald „Als Nächstes“ Wasser vorschlägt |
| Workout starten | 2 | mit M9 eindeutig statt Auswahl aus vier |
| Gewicht | 1 zum Feld | gut |
| Check-in | 2 bis zum Formular, dann fünf Antworten | in Ordnung |
| Supplement | 2 | in Ordnung |
| Mahlzeit planen | 2 bis zum Dialog, Mahlzeit steht immer auf „Abend“ | Vorauswahl nach Uhrzeit (`MealPlanWeek.tsx:260`) |
| Auf den anderen reagieren | 2 | gut |

Die Wege sind kurz. Das Problem ist das Finden, nicht das Tippen.

---

## 4. Potenzial und neue Ideen

Acht Ideen, alle im kostenlosen Tier umsetzbar.

| # | Idee | Warum | Aufwand | Nutzen |
|---|---|---|---|---|
| I1 | **Check-in wirkt aufs Training.** Bei schlechtem Schlaf oder starkem Muskelkater: „Heute lieber halten statt steigern“ | Schlaf, Muskelkater und Energie werden erfasst, ändern aber nichts. Damit hätte der Check-in für A einen Grund | mittel | groß |
| I2 | **Schlaf und Trainingsleistung** als Auswertung | Bisher gibt es nur Schlaf–Energie und Bewegung–Stimmung. Erst ab etwa 15 Paaren anzeigen | klein | mittel |
| I3 | **„Wir heute“** ganz oben auf „Heute“: beide Ringe nebeneinander, letzte Aktion, ein Tipp zum Reagieren | Der andere ist der stärkste Grund, die App täglich zu öffnen, steht aber unter „Mehr anzeigen“ | mittel | groß |
| I4 | **Duell-Ende als Ereignis:** Ergebnis per Push, Belohnung bleibt als „Sushi-Abend offen“ stehen | Duelle schließen heute erst, wenn jemand die Seite öffnet | mittel | groß |
| I5 | **Woche wiederholen** im Speiseplan | Größte Hürde beim Planen, 14 Einzeleingaben entfallen | klein | groß |
| I6 | **Sonntagsplanung in zwei Minuten:** Trainingstage, vier Gerichte, ein gemeinsamer Termin | Verbindet vorhandene Teile zu einem Ritual | mittel | groß |
| I7 | **Datenexport als Datei** im Profil | Es gibt keinen Export, und das kostenlose Supabase-Tier bietet keine automatischen Backups | klein | mittel |
| I8 | **Einkaufsliste offline abhaken** | Im Laden ist das Netz oft schlecht; heute scheitert das Abhaken | mittel | mittel |

**Was motiviert, was ist Spielerei?** Motivierend sind für A Rekorde, Vorschläge und die Fortschrittskurve, für B Gewohnheits-Streaks und Reaktionen, für beide Duelle mit echter Belohnung. Spielerei sind Monats-Story, persönliches Bingo und der sechste Streak.

**Schwächster Kernbereich:** Ernährung. Planung und Rezepte sind gut, aber der Tag selbst wird nicht abgebildet (M4).

---

## 5. Design-Befunde

### Übergreifend

| Befund | Fundstelle | Zielzustand |
|---|---|---|
| Karten heben sich kaum ab (1,07:1), dafür hat alles einen Rahmen | `--card`, `--border` | Innere Karten ohne Rahmen. Nur die oberste Ebene behält Rahmen oder Schatten, nie beides |
| Schatten uneinheitlich: `.stat`, `.habit-row`, Glocke ja, `.card` nein | `src/index.css` | `--shadow` nur für Schwebendes: „+“, Pausenleiste, Toast |
| Viele volle grüne Knöpfe gleichzeitig | Training/Pläne, „Heute“ | Höchstens ein voller Knopf pro Bildschirm, sonst `secondary` |
| Emojis als Funktions-Icons, je nach System anders, farblich fremd (lila Kästchen, blaue Schale) | fast überall | SVG-Icons wie in der Tableiste für Wasser, Gewohnheit, Training, Check-in, Glocke. Emojis nur für selbst Gewähltes und Reaktionen |
| 24 Abstandsstufen, 12 Schriftgrößen | `:root` | Abstände 4/8/12/16/24/32; Schrift 12/14/16/18/22/36 |
| Wörter brechen mitten durch | Bingo, „OK“ bei 320 px | `hyphens: auto`, Knopftexte `white-space: nowrap` |
| Doppelte CSS-Regeln: `.suggest`, `.hint`, `.stepper` | Zeilen 996/1655, 596/1868, 1165/1836 | Eine Definition. „Reduzieren“ sieht heute wie „Halten“ aus, weil die spätere Regel gewinnt |
| Ein kräftigeres Grün auf dem Ring | `--accent` mit Weiß 3,68:1 | Weißer Text nur auf `--accent-strong` (5,53:1) |

**Kontrast:** Normaler Text und Zweittext bestehen WCAG AA (5,1 bis 5,5:1). Unter 4,5:1 liegen vergangene Tage im Wochenplan (3,46 bis 3,60:1) und Platzhalter in Eingabefeldern (rechnerisch 3,31:1), beide durch `opacity: 0.8`. Deaktivierte Knöpfe sind von der Norm ausgenommen. Die Farbwerte stehen sauber als Variablen in `:root`, fest codierte Hex-Farben in Regeln gibt es keine.

### Heute
Bilder: [erster Eindruck](docs/analyse/heute-oben.jpg), [Person A](docs/analyse/heute-ganz-person-a.jpg), [Person B](docs/analyse/heute-ganz-person-b.jpg), [leer](docs/analyse/heute-leer.jpg), [320 px](docs/analyse/heute-320.jpg), [430 px](docs/analyse/heute-430.jpg)

- **Gut:** Die Ringe sind sofort verständlich und das stärkste Bild der App.
- Ringe und Liste füllen den ersten Bildschirm ganz. Ring von 260 auf etwa 200 px verkleinern, dann passt „Als Nächstes“ noch darunter.
- Das Datum stößt innen an den Ring, vor allem bei zweistelligem Tag. Kürzen auf „Di, 15. Dez.“.
- Die kleinen Ringe bilden ein ungleichmäßiges Raster, der letzte zieht sich über die ganze Breite. Festes Zweierraster.
- „Noch kein Streak“ plus sieben blasse Ringe wirkt wie Scheitern. Ohne Streak nur die Wochenreihe zeigen.
- Bei 320 px bricht „OK“ in zwei Zeilen und „330 ml rückgängig“ läuft bis an den Kartenrand.
- Leerer Zustand: fünfmal „Einrichten“ und fünf Erklärkarten. Besser eine Karte „Womit willst du anfangen?“ mit drei Möglichkeiten.

### Training
Bilder: [Pläne](docs/analyse/training-plaene.jpg), [Workout](docs/analyse/workout-ganz.jpg), [Pause](docs/analyse/workout-pause.jpg), [Abschluss](docs/analyse/workout-ende.jpg), [Laufen](docs/analyse/training-laufen.jpg), [Kalender](docs/analyse/training-kalender.jpg), [Analyse](docs/analyse/training-analyse.jpg)

- **Gut:** Vorausgefüllte Sätze, ein Tipp zum Abhaken, begründete Vorschläge.
- Das Workout ist 4,6 Bildschirme lang, der Vorschlagskasten nimmt bei jeder Übung fast so viel Platz wie die Sätze. Eine Zeile reicht: „Ziel heute: 77,5 kg × 11/10/9“. Erledigte Übungen einklappen.
- Offene Sätze zeigen bereits ein Häkchen-Symbol. Offen besser als leeren Kreis zeichnen.
- Die Satznummer schaltet auf „Aufwärmsatz“ um. Beim Testen habe ich das selbst versehentlich ausgelöst. In ein Menü verschieben.
- Muskelkarte: Der Hals ist sichtbar schief gezeichnet, die Figur wirkt unfertig. Liste der nicht trainierten Muskeln einklappen.
- Fortschrittskurve: Bei einem halben Jahr verdecken Punkte die Linie. Ab 20 Werten nur Linie plus letzter Punkt, dazu ein gleitender Mittelwert.

### Rezepte
Bilder: [Liste](docs/analyse/rezepte.jpg), [Wochenplan](docs/analyse/rezepte-wochenplan.jpg), [Einkauf](docs/analyse/rezepte-einkauf.jpg), [Matching](docs/analyse/rezepte-matching.jpg)

- Bis zum ersten Gericht kommen fünf Steuerzeilen. Suche und ein Filterknopf reichen.
- „Passt zu deinem Eiweißziel“ steht schon an den ersten Gerichten doppelt mit „Kalorienziel“. Ein Abzeichen „Passt zu dir“.
- 31 Karten über 6,8 Bildschirme. Zwei Spalten oder Gruppen „Schnell“, „Viel Eiweiß“, „Favoriten“.
- Emoji-Kacheln wirken als Platzhalter. Im Matching besonders, weil dort das Bild entscheidet. Eigene Fotos nach dem Kochen anbieten.
- Wochenplan: Das Kontrollkästchen „Plan von Sam mit anzeigen“ ist ein hohes, leeres Rechteck und kaum als Schalter erkennbar. Vorhandenen Schalter nutzen.
- „Einkaufsliste erstellen“ steht nach sieben Tageskarten. Nach oben neben die Wochenwahl.
- Einkauf: Das Eingabefeld ist schmaler als sein Knopf, der Platzhalter wird abgeschnitten („Magerq“). Feld breit, Knopf „+“.

### Fortschritt
Bilder: [Körper](docs/analyse/fortschritt-koerper.jpg), [Fotos leer](docs/analyse/fortschritt-fotos-leer.jpg), [Auswertung](docs/analyse/fortschritt-auswertung.jpg), [Auswertung 320 px](docs/analyse/fortschritt-auswertung-320.jpg), [Glow-up](docs/analyse/fortschritt-glowup.jpg), [Verlauf](docs/analyse/fortschritt-verlauf.jpg)

- Der Tab öffnet beim ersten Mal mit einem Formular, nicht mit Fortschritt. Kurve nach oben, Eingabe darunter oder nur über „+“.
- Auswertung: 3,9 Bildschirme, bei 320 px 6,6. Zuerst der Wochenreport, dann höchstens drei Hinweise, Rest hinter „Mehr“.
- Verlauf: „Krafttraining“ steht auf jeder Karte, der Planname fehlt. Titel „Oberkörper A“, nach Monaten gruppieren, als schmale Zeilen. Heute sind es 13,7 Bildschirme.
- Fotos leer: nur ein Textkasten. Drei Umrisse (vorn, Seite, hinten) zeigen besser, was zu tun ist.
- Bei 320 px ragt die dritte Kennzahl im Wochenreport in den Innenabstand. Zwei Spalten verwenden.

### Wir
Bilder: [Übersicht](docs/analyse/wir-uebersicht.jpg), [Challenge anlegen](docs/analyse/wir-challenge-neu.jpg), [gemeinsame Ziele](docs/analyse/wir-gemeinsame-ziele.jpg), [Kalender](docs/analyse/wir-kalender.jpg), [Bingo](docs/analyse/wir-bingo.jpg), [Bingo 320 px](docs/analyse/wir-bingo-320.jpg)

- **Gut:** Reaktionen mit einem Tipp, faire Duell-Wertung am eigenen Ziel.
- Fünf Reaktionsknöpfe unter jedem Eintrag sind lauter als der Eintrag. Ein Herz, langes Drücken öffnet die Auswahl.
- Bingo: „ausprobiere-n“, „Spaziergäng-e“, „Gemeinsam-er“. Bei 390 px wird das Wort „tippen“ in zwei Feldern angeschnitten. Kürzere Texte, Silbentrennung, „tippen“ durch einen leeren Kreis ersetzen.
- Die Zahl am Bereich „Kalender“ rutscht in die zweite Zeile. Als kleinen Punkt oben rechts setzen.
- „Kalender“ zeigt gar keinen Kalender, nur eine Liste. Umbenennen in „Termine“.

### Dialoge, Profil, Einrichtung
Bilder: [Schnelleingabe](docs/analyse/schnelleingabe.jpg), [Gewohnheit neu](docs/analyse/gewohnheit-neu.jpg), [Profil](docs/analyse/profil.jpg), [Einrichtung](docs/analyse/einrichtung.jpg)

- **Gut:** Schnelleingabe und Profil sind klar und ruhig. Vorlagen machen eine neue Gewohnheit zum Ein-Tipp-Vorgang.
- Dialoge lassen sich nicht nach unten wischen, und die Zurück-Geste schließt sie nicht. Beides ist auf dem Handy erwartbar.
- Einrichtung: zwölf Schritte, der erste länger als ein Bildschirm. Vier Pflichtschritte (Profil, Ziele, Gewohnheiten, Partner), der Rest später dort, wo er gebraucht wird.

---

## 6. Technische Befunde

### Zustand

| Prüfung | Ergebnis |
|---|---|
| Build, Lint | fehlerfrei |
| Unit-Tests | 245 von 245 bestanden |
| E2E | 45 bestanden, 2 übersprungen, 3 rot (Erklärung unten) |
| Lighthouse mobil (nur Anmeldeseite) | Performance 96, Accessibility 100, Best Practices 100, SEO 91; LCP 2,3 s |
| „Heute“, langsames 4G, ohne Cache | Ringe nach 2,4 bis 2,8 s |
| „Heute“, langsames 4G, mit Cache | Ringe nach 1,8 bis 2,0 s |
| Anfragen an Supabase beim Start | 48 |

- Ladezeiten gemessen mit gedrosseltem Netz und vierfach verlangsamter CPU, ohne Service Worker, je drei Läufe.
- Die verwendete Lighthouse-Version hat keine PWA-Wertung mehr.
- **Rote E2E-Tests:** `network.spec` erwartet den Produktions-Build und besteht dort. Die beiden `texts.spec`-Tests melden einen echten kleinen Textfehler (K6). Sie schlagen nur bei bestimmten Daten an und sind deshalb wechselhaft.
- Im ersten Durchlauf fielen weitere Tests aus, die nach dem Aufräumen meiner Demo-Daten bestanden. Die Tests hängen also von Resten im Testprojekt ab.

### Kritisch

**T1 – Supabase liefert höchstens 1.000 Zeilen, die App rechnet mit mehr.**
- **Beleg:** Im Testprojekt lieferte eine Abfrage mit `limit=3000` nur 1.000 von 1.584 Sätzen.
- **Gewohnheiten:** `HabitsToday.tsx:34` lädt alle Haken, älteste zuerst, mit `.limit(10000)`. Sobald es mehr als 1.000 sind, fehlen die neuesten. In der Simulation zeigte die App 0 von 6 erledigt und keinen Streak, obwohl Haken vorhanden waren ([Bild](docs/analyse/beleg-gewohnheiten-nach-1000.jpg)).
- **Wann es eintritt:** bei 5 täglichen Gewohnheiten nach etwa 200 Tagen, bei 8 nach etwa 125 Tagen, pro Person.
- **Partneransicht:** gleicher Fehler in `PartnerPage.tsx:95` und `:119`.
- **Die Daten selbst sind nicht betroffen**, nur die Anzeige.
- **Annahme:** Im echten Projekt gilt die Standardgrenze. Prüfbar unter Project Settings → API → Max rows. Sie dort zu erhöhen, hilft kurzfristig, ersetzt aber M3 nicht.

### Mittel

- **T2 – Rekorde nach längerer Zeit ungenau.** `ActiveWorkout.tsx:134` verlangt 3.000 Sätze und bekommt 1.000. Alte Bestwerte fallen weg, dann sind falsche „neue Rekorde“ möglich. Beim Übungstausch (`:414`) fehlt sogar die Sortierung. Bei vier Workouts pro Woche nach etwa einem Jahr zu erwarten.
- **T3 – `cron.job_run_details` wird nie geleert.** Die Push-Aufgabe läuft jede Minute (Migration 011, Zeile 535), also rund 43.000 Protokollzeilen im Monat. Geschätzt 25 bis 30 MB monatlich, nicht gemessen. Damit wäre die 500-MB-Grenze in ein bis zwei Jahren erreicht. Abhilfe: eine tägliche Aufgabe löscht Einträge, die älter als sieben Tage sind. Die Zahl der Function-Aufrufe ist unkritisch.
- **T4 – Eingetippte Sätze gehen verloren.** Gewicht oder Wiederholungen ändern, nicht abhaken, Tab wechseln: Der alte Wert steht wieder da (nachgestellt). Entwurf lokal speichern.
- **T5 – Sätze brauchen Netz.** Im Keller-Studio scheitert das Abhaken. Eine kleine lokale Warteschlange nur für `sets` würde reichen.
- **T6 – 48 Anfragen beim Start.** Allein die Hinweise laden 17 Datenpakete, darunter ein Jahr Workouts mit allen Sätzen. Einmal täglich berechnen und lokal merken.
- **T7 – Archivieren ändert die Vergangenheit.** `daily_metrics` filtert nach dem heutigen Archivstatus. Wer eine Gewohnheit archiviert, verändert alte Quoten und laufende Duelle. Ein Archivdatum berücksichtigen.
- **T8 – Zwei Datenwege für Gewohnheiten.** `HabitsToday` und `useHealth` laden getrennt und gleichen sich über Browser-Ereignisse ab. Gemeinsam mit M3 zusammenführen.
- **T9 – Duelle enden nur, wenn jemand die Seite öffnet.** Der Abschluss gehört in die vorhandene Cron-Aufgabe.

### Klein

- **K1** Kraftverlauf zählt Aufwärmsätze beim Volumen mit (`WorkoutHistory.tsx:62`), Analyse und Abschluss nicht. Zwei Zahlen für dasselbe Training.
- **K2** Verlauf endet ohne Hinweis nach 100 Workouts und 300 Aktivitäten.
- **K3** Unterschiedliche Grenzen: Schritte bis 100.000 im Ring-Dialog, bis 200.000 im Schritte-Dialog.
- **K4** Große Dateien: `insights.ts` 811 Zeilen, `ActiveWorkout.tsx` 690, `TodayPage.tsx` 599. Zuerst `ActiveWorkout` teilen: Satzzeile, Pausenleiste, Abschluss.
- **K5** Tests heißen nach Phasen (`phase1.test.ts` …) statt nach Themen. Die Rechenlogik ist gut abgedeckt. Es fehlen Tests für große Datenmengen und die SQL-Erinnerungen.
- **K6** Überzählige Trennpunkte am Zeilenanfang: „· Gleichstand“, „· 3 Gewohnheiten“ (`PartnerPage.tsx:423` und Umgebung).
- **K7** Hinweise wie „Bitte Migration 004 ausführen“ stehen in der Oberfläche (`HabitsToday.tsx:194`, `RecipesPage.tsx:152`, `TodayPage.tsx:291`).

### Geprüft und in Ordnung
Zugriffsregeln pro Person, nur drei Laufzeit-Abhängigkeiten, nachgeladene Tabs, passende Indexe, Fotos vor dem Hochladen verkleinert, Berliner Tageswechsel, kein Doppelbuchen bei schnellem Tippen, keine Hintergrundabfragen. Auch der Basispfad `/fitduo/` und das Verhalten beim Update bestanden im letzten PWA-Test; für diese Analyse habe ich ihn nicht wiederholt.

### Texte (Stichprobe)
- „1 Sätze erledigt“ im Workout (`ActiveWorkout.tsx:507`).
- „Training“ heißt an Ruhetagen „Ruhetag“ und zählt dann Gewohnheiten. Das versteht niemand ohne Erklärung. Besser: Ring an Ruhetagen als erledigt zeigen.
- Mischung aus Streak, Serie, „in Folge“ sowie Challenge, Duell, Wettbewerb, Ziel. Nach M12 je ein Wort festlegen.
- „Noch kein Streak“ und „Potenzial: Gewohnheiten zu 43 % erledigt“ klingen nach Zeugnis, mitten in der laufenden Woche.

---

## 7. Empfohlene Reihenfolge

### Paket A – Quick Wins
Reihenfolge nach Dringlichkeit:
1. **Eigener Prompt „Datenkorrektheit“:** M3, T2, K1, mit Tests für mehr als 1.000 Zeilen.
2. **Eigener Prompt „Verdeckte Knöpfe und Workout“:** M1, M2, M6, M7, M9, T4, M13, K6 und „1 Sätze“.
3. **Selbst erledigen:** M5, Migration 013 ausführen.
4. **Kleiner Prompt „Datenbankpflege“:** M14.

### Paket B – Aufräumen und Design
1. **Eigener Prompt „Heute kürzen“:** M8 und I3.
2. **Eigener Prompt „Ziele zusammenlegen“:** M12 mit den Streichungen aus Abschnitt 3. Vorher entscheiden, was wegfällt.
3. **Eigener Prompt „Design-System“:** Abstände, Schriftgrößen, Icons, Schatten, doppelte CSS-Regeln, M15.
4. **Eigener Prompt „Bildschirme nachziehen“:** Rezepte, Verlauf, Bingo, Muskelkarte, leere Zustände, Dialog-Gesten.

### Paket C – Größere Verbesserungen
1. **Eigener Prompt „Ernährung im Alltag“:** M4 und I5.
2. **Eigener Prompt „Training mit Rückmeldung“:** M10, I1, I2.
3. **Eigener Prompt „Erinnerungen und Duell-Ende“:** M11, I4, T9.
4. **Eigener Prompt „Offline“:** T5 und I8.
5. Danach bei Bedarf I6 und I7.

Die Sprachprüfung am besten nach Paket B, weil sich dort viele Begriffe ändern.

---

## 8. Offene Fragen

1. **Nutzt ihr Glow-up, Bingo und Challenges wirklich?** Wenn ja, rückt M12 hinter die Ernährung, und die Streichliste wird kürzer.
2. **Will B Essen überhaupt erfassen?** Wenn nicht, ersetzt ein einfacher Ring „Gesund gegessen: ja/nein“ die Maßnahme M4, mit deutlich weniger Aufwand.
