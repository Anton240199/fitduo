# UX-Aufräum-Durchgang (Dezember 2026)

Ziel: FitDuo wirkt ruhiger, ist auf Anhieb verständlich, und jede wichtige Aktion
ist mit möglichst wenigen Taps erreichbar. Keine neuen Funktionen, nichts entfernt,
keine Datenbank-Migration nötig. Alles, was verschoben wurde, ist weiter erreichbar
und behält seine Daten.

Belege:
- Vorher-Screenshots: [`docs/screenshots/vorher/`](docs/screenshots/vorher/) (ganze Seiten, 320/375/390/430 px, Stand `fd3726f`)
- Nachher-Screenshots: [`docs/screenshots/nachher/`](docs/screenshots/nachher/) (dieselben Bildschirme, zusätzlich Schnelleingabe und Profil → Ziele)
- Tap-Messung: `e2e/taps.spec.ts` – zählt jeden Klick von App-Start (Tab „Heute“, nichts geöffnet) bis zum Ziel, 390 × 844 px, Demo-Daten aus `e2e/seed.ts`
- Vorher-Messung: dieselbe Zählweise gegen den Stand `fd3726f` (Hilfsspec im Vorher-Arbeitsbaum, nicht im Repo, weil sie nur gegen die alte Oberfläche läuft)
- Inventur: `e2e/inventory.spec.ts` (`INVENTORY=1`), zählt sichtbare Karten, Bedienelemente, Eingabefelder und Seitenhöhe

## 1. Inventur

### Bildschirmbaum (nachher)

```
Heute                       Ringe · Hinweis · bis zu 5 offene Karten · „Heute erledigt“ · Mehr anzeigen · Dashboard anpassen
  └ „+“ Schnell eintragen   Wasser · Gewohnheit · Gewicht · Aktivität · Mahlzeit planen · Check-in  (+ Lauf, Schritte, Supplement, Foto als Chips)
Training                    Pläne · Laufen · Kalender · Analyse
Rezepte                     Rezepte · Wochenplan · Einkauf · Matching
Fortschritt                 Körper (Gewicht & Maße | Fotos) · Auswertung · Glow-up · Verlauf (Alle Aktivitäten | Krafttraining)
Wir                         Übersicht · Ziele (Challenges & Duelle | Gemeinsame Ziele) · Kalender · Bingo
Profil (Knopf oben rechts)  Konto · Ziele · Erinnerungen · Verbindungen · Einrichtung · Hilfe
```

Vorher hatte Fortschritt sechs Bereiche (Körper, Fotos, Auswertung, Glow-up, Aktivitäten, Kraft)
und Wir fünf (Übersicht, Ziele, Challenges, Kalender, Bingo). Profil war eine lange Seite
ohne Gliederung. Höchste Tiefe jetzt: Tab → Bereich → Unteransicht (3 Ebenen).

### Sichtbare Elemente je Bildschirm (Demo-Konto, 390 px)

| Bildschirm | Karten vorher → nachher | Bedienelemente | Eingabefelder | Seitenhöhe (Bildschirme) |
|---|---|---|---|---|
| Heute | 15 → 7 | 45 → 36 | 1 → 1 | 4,4 → 2,8 |
| Training/Pläne | 1 → 1 | 11 → 12 | 0 → 0 | 1 → 1 |
| Training/Laufen | 3 → 3 | 8 → 8 | 0 → 0 | 1,4 → 1,5 |
| Training/Kalender | 1 → 1 | 39 → 39 | 0 → 0 | 1 → 1 |
| Training/Analyse | 1 → 1 | 6 → 6 | 0 → 0 | 1 → 1 |
| Rezepte/Rezepte | 31 → 31 | 81 → 75 | 2 → 2 | 5,7 → 5,5 |
| Rezepte/Wochenplan | 9 → 9 | 16 → 16 | 1 → 1 | 1,8 → 1,8 |
| Rezepte/Einkauf | 1 → 1 | 8 → 8 | 1 → 1 | 1 → 1 |
| Rezepte/Matching | 0 → 0 | 11 → 11 | 0 → 0 | 1 → 1 |
| Fortschritt/Körper | 5 → 3 | 12 → 15 | 2 → 7¹ | 1,5 → 1,1 |
| Fortschritt/Fotos | 2 → 1 | 9 → 9 | 0 → 0 | 1 → 1 |
| Fortschritt/Auswertung | 4 → 5² | 11 → 9 | 0 → 0 | 1,6 → 1,9 |
| Fortschritt/Glow-up | 1 → 1 | 9 → 7 | 0 → 0 | 1 → 1 |
| Fortschritt/Aktivitäten (jetzt Verlauf) | 3 → 2 | 10 → 10 | 0 → 0 | 1 → 1 |
| Fortschritt/Kraft (jetzt Verlauf) | 2 → 1 | 8 → 8 | 0 → 0 | 1 → 1 |
| Wir/Übersicht | 6 → 5 | 25 → 28 | 0 → 0 | 2,4 → 1,5 |
| Wir/Ziele | 1 → 1 | 8 → 9 | 0 → 0 | 1 → 1 |
| Wir/Challenges (jetzt Ziele) | 2 → 2 | 9 → 10 | 0 → 0 | 1,7 → 1,8 |
| Wir/Kalender | 1 → 1 | 8 → 7 | 0 → 0 | 1 → 1 |
| Wir/Bingo | 1 → 1 | 10 → 9 | 0 → 0 | 1 → 1 |
| Profil | 5 → 0³ | 42 → 7 | 28 → 0 | 4,7 → 1 |

¹ Die Felder für Datum und Körpermaße liegen jetzt eingeklappt unter „Weitere Angaben“.
Die Inventur zählt eingeklappte Eingabefelder im DOM mit. Sichtbar sind nur Gewicht und Speichern.
² Die Gewohnheiten-Wochenübersicht ist aus Heute nach Auswertung gewandert.
³ Profil öffnet jetzt mit sechs zugeklappten Gruppen. Jede Gruppe zeigt aufgeklappt nur ihre eigenen Felder.

### Doppelungen, die gefunden wurden

| Doppelung | Entscheidung |
|---|---|
| Großer Knopf „+ Aktivität hinzufügen“ auf Heute **und** Schnelleingabe am Ring „Bewegung“ | Knopf entfernt. Aktivität läuft jetzt über das globale „+“, der Ring-„+“ bleibt. |
| „Fotos“ als eigener Fortschritt-Bereich **und** Fotos im Glow-up | Fotos ist jetzt Unteransicht von Körper. Glow-up verlinkt dorthin. |
| „Aktivitäten“ und „Kraft“ als getrennte Bereiche mit fast gleicher Liste | Zusammengelegt zu „Verlauf“ mit zwei Unteransichten. |
| „Ziele“ und „Challenges“ in Wir: beides gemeinsame Vorhaben | Zusammengelegt zu „Ziele“ mit zwei Unteransichten. |
| Karten „Woche“/„Zuletzt“/„Ziele“ auf Heute wiederholen Ringe bzw. Fortschritt | Für **neue** Layouts ausgeblendet. Gespeicherte Layouts bleiben, wie sie sind. Über „Dashboard anpassen“ jederzeit einblendbar. |
| Schritte-Import im Profil **und** im Einrichtungs-Assistenten | Bleibt an beiden Stellen (Assistent = erstes Einrichten, Profil → Verbindungen = später ändern). Im Profil steht er jetzt an genau einer Stelle. |
| Langer Erklärtext zu Streak/Wochenwertung jeweils inline | Ein Satz plus „i“-Knopf. Die vollständige Erklärung steht auch unter Profil → Hilfe → Begriffe erklärt. |

## 2. Taps für die 15 Kernaktionen

Zählweise: jeder Klick ab App-Start bis zur Aktion. Tippen von Zahlen zählt nicht, der abschließende
„Speichern“-Tap ist gesondert ausgewiesen („+ Sp.“). „Tiefe“ = wie weit das Ziel ohne Scrollen
unter dem oberen Rand lag (in Bildschirmhöhen bei 844 px). Alles über 1,0 heißt: erst scrollen.
Beide Spalten sind gemessen, nicht geschätzt.

| # | Aktion | Vorher (schnellster Weg) | Nachher (schnellster Weg) | Ziel ≤ 2 |
|---|---|---|---|---|
| 1 | Wasser | 1 · Karte, 3 Bildschirme tief | **2 ohne Scrollen** (+ → Wasser, sofort gebucht mit Rückgängig) oder 1 in der Karte (2,3 tief) | ✓ |
| 2 | Satz loggen | 1 je Satz | 1 je Satz (Gewicht/Wdh. vorausgefüllt) | ✓ (≤ 1) |
| 3 | Gewohnheit abhaken | 1 · 2 Bildschirme tief | 1 · 1,7 tief, offene Karten stehen oben | ✓ |
| 4 | Schritte | 1 + Sp. (Ring-„+“) | 1 + Sp. (Ring-„+“) oder 2 + Sp. über „+“ | ✓ |
| 5 | Mahlzeit planen | 3 + Sp. (Rezepte → Woche → + Gericht) | **2 + Sp.** (+ → Mahlzeit planen, heute vorausgewählt) | ✓ |
| 6 | Gewicht | 1 + Sp. (Fortschritt → Feld leer) | 1 + Sp. (Feld vorbelegt, ± 0,1) oder 2 + Sp. über „+“ (Feld fokussiert) | ✓ |
| 7 | Foto hochladen | 3 (Fortschritt → Fotos → Aufnehmen) | 3 (+ → Foto → Aufnehmen) | ✗ siehe Abwägung |
| 8 | Workout starten | 2 | 2 | ✓ |
| 9 | Einkaufsliste | 2 | 2 | ✓ |
| 10 | Partner-Feed | 1 · ganz unten, 1,9 tief | **1 · ganz oben, 0,2 tief** | ✓ |
| 11 | Check-in | 1 · 2,7 Bildschirme tief | **2 ohne Scrollen** (+ → Check-in) oder 1 in der Karte (2,0 tief) | ✓ |
| 12 | Supplement | 2 (Ring → abhaken) | 2 | ✓ |
| 13 | Lauf erfassen | 3 + Sp. (Training → Laufen → + Lauf) | **2 + Sp.** (+ → Lauf) | ✓ |
| 14 | Rezept finden | 2 (Suche → Treffer) | 2, Suche und Filter bleiben beim Tabwechsel erhalten | ✓ |
| 15 | Reaktion senden | 2 · 2 Bildschirme tief | **2 · oben im Feed** | ✓ |

Ehrlich gesagt: Bei den reinen Tap-Zahlen war der Altstand schon nah am Ziel. Der Gewinn liegt vor allem
im **Scrollen**. Wasser, Check-in, Feed und Reaktion lagen zwei bis drei Bildschirmhöhen tief und sind jetzt
ohne Scrollen erreichbar. Heute ist von 4,4 auf 2,8 Bildschirmhöhen geschrumpft. Echte Tap-Ersparnis gibt es
bei Mahlzeit planen (3 → 2) und Lauf (3 → 2). Keine Aktion ist schlechter geworden: Alle alten Wege
(Ring-„+“, Wasser-Karte, Fortschritt → Gewicht) gibt es weiterhin.

## 3. Änderungen je Bildschirm

Status: ✅ umgesetzt und per Test abgesichert · 🔶 umgesetzt, nur am iPhone prüfbar (siehe IPHONE_TESTLISTE.md)

### Heute
- **Problem:** 15 Karten, 4,4 Bildschirmhöhen. Erledigtes stand zwischen Offenem. Ein großer „Aktivität hinzufügen“-Knopf doppelte den Ring.
- **Änderung:** Ringe bleiben oben. Danach stehen höchstens 5 Karten, zuerst „Als Nächstes“, dann offene Aufgaben, dann Infos. Erledigte Karten schrumpfen zu einer Zeile in „Heute erledigt“; antippen klappt sie wieder auf. Der Rest liegt hinter „Mehr anzeigen (N)“. Gerade abgehakte Karten bleiben bis zum nächsten Öffnen stehen, damit nichts unter dem Finger wegspringt. Das globale „+“ öffnet „Schnell eintragen“ mit 6 Kacheln, sortiert nach eigener Nutzung, der Rest als Chips. Wasser buchen zeigt einen Toast mit „Rückgängig“.
- **Begründung:** Erst das Offene, dann das Erledigte. So weiß man beim Öffnen sofort, was noch fehlt. Ein Einstieg „+“ für alle Eingaben statt verstreuter Knöpfe.
- **Status:** ✅ (`flows.spec.ts`, `taps.spec.ts`, `ux.test.ts`: `arrangeToday`); Lage des „+“ über dem Home-Balken 🔶

### Training
- **Problem:** Plankarte mit langer Übungsliste, mehrere gleich starke Knöpfe, Fehler per `alert`.
- **Änderung:** Plankarte zeigt Name, „N Übungen“ (aufklappbar) und **einen** Hauptknopf „Workout starten“. „Neuer Plan“, „Vorschlagen lassen“ und „Meine Übungen“ sind kleine Nebenknöpfe. Fehler erscheinen in der App statt per `alert`. Der Leerzustand hat einen Satz und eine Aktion. Ein einmaliger Hinweis erklärt das Abhaken der Sätze. „i“ bei RPE/RIR, Progressive Overload und 1RM.
- **Status:** ✅

### Rezepte
- **Problem:** Filter, Zielhinweis und Suche standen alle offen über der Liste. Filter gingen beim Tabwechsel verloren.
- **Änderung:** „Filter (n)“ als ein Knopf. Der Zielhinweis ist eingeklappt. Suche, Kategorie, Tags, Favoriten und Sortierung bleiben für die Sitzung erhalten. „Woche“ heißt jetzt „Wochenplan“.
- **Status:** ✅

### Fortschritt
- **Problem:** Sechs Bereiche, zum Teil mit überlappendem Inhalt. Beim Gewicht wurden zuerst alle Einträge und Vorher/Nachher gezeigt, das Eingabefeld war leer.
- **Änderung:** Vier Bereiche (Körper, Auswertung, Glow-up, Verlauf) mit Unteransichten. Gewicht ist mit dem letzten Wert vorbelegt, hat ± 0,1 kg und Dezimaltastatur. Datum und Maße liegen unter „Weitere Angaben“. Speichern zeigt einen Toast mit Rückgängig. Die Eintragsliste und Vorher/Nachher sind aufklappbar. Löschen fragt weiterhin nach.
- **Status:** ✅

### Wir
- **Problem:** Der Feed stand ganz unten (1,9 Bildschirme tief). Vergleich und Wochenwertung nahmen viel Platz ein, Challenges hatte einen eigenen Bereich neben „Ziele“.
- **Änderung:** Reihenfolge: Für dich → Feed (5 Einträge, „Mehr anzeigen“) → Gemeinsamer Streak → Anstupsen → „Wochenwertung und Vergleich“ (eingeklappt, Stand im Titel) → „Von Partner freigegeben“ (eingeklappt, Anzahl im Titel). Challenges und Gemeinsame Ziele liegen zusammen unter „Ziele“.
- **Status:** ✅

### Profil
- **Problem:** Eine lange Seite (4,7 Bildschirme, 28 Felder) ohne Gliederung.
- **Änderung:** Sechs Gruppen: Konto, Ziele, Erinnerungen, Verbindungen, Einrichtung, Hilfe. Höchstens eine Gruppe ist offen (sie bleibt in der Sitzung gemerkt), jede Gruppe zeigt eine Zusammenfassung im Kopf. Die Glocke öffnet direkt „Erinnerungen“. Unter Hilfe stehen „Begriffe erklärt“ und „Hinweise wieder anzeigen“.
- **Status:** ✅ (`a11y.spec.ts` prüft jede Gruppe, `setup.spec.ts` den Neustart der Einrichtung)

### Übergreifend
- **Erklärungen:** „i“-Knöpfe (Tippfläche 44 px) für RPE/RIR, Progressive Overload, 1RM, Streak, gemeinsamen Streak, Wochenwertung und Duell-Punkte. Die Texte sind gegen die tatsächliche Berechnung geprüft. ✅
- **Erstnutzung:** fünf einmalige Hinweise (Schnelleingabe, Ringe, Bereiche, Workout, Wir), wieder einschaltbar unter Profil → Hilfe. ✅
- **Rückmeldung:** ein gemeinsamer Toast unten über der Tab-Leiste, mit „Rückgängig“ wo möglich (Wasser, Gewicht). Gefährliches (Löschen) fragt weiterhin im App-Dialog nach. ✅
- **Ruhe:** Karten ohne Schatten, nur eine Linie. Zahlen mit Tabellenziffern. Bereichsleisten als Segment-Steuerung. Neue Farben nur über CSS-Variablen. Bei „Bewegung reduzieren“ keine Animationen. Die Seite hat unten genug Platz, damit „+“ und Tab-Leiste nichts verdecken. ✅
- **Tempo:** Scroll-Position je Tab bleibt erhalten (erneutes Tippen auf den aktiven Tab springt nach oben). Bereiche, Unteransichten und Rezeptfilter werden gemerkt. Wasser und Gewicht werden optimistisch angezeigt. Skelette beim Laden von Körper und Wir. ✅ Verhalten am iPhone 🔶
- **Alte Links:** `?tab=fortschritt&bereich=fotos|aktivitaeten|kraft` und `?tab=wir&bereich=challenges` leiten auf den neuen Bereich mit passender Unteransicht weiter. Gespeicherte alte Bereichsnamen im Gerät werden beim Lesen umgeschrieben. Base-Path `/fitduo/` unverändert. ✅ (`ux.test.ts`, `texts.spec.ts`, `pwa.spec.ts`)

## 4. Abwägungen

- **Challenges unter „Ziele“ (Wir), nicht unter Training:** Challenges und Duelle sind etwas, das ihr zu zweit vereinbart, genau wie gemeinsame Ziele. Training bleibt das eigene Trainieren.
- **Fotos unter „Körper“, nicht unter Glow-up:** Fotos sind Körperdaten wie Gewicht und Maße. Glow-up ist eine Auswertung und verlinkt auf die Fotos.
- **Kraft unter „Verlauf“, nicht unter Auswertung:** Die Kraft-Ansicht ist eine Liste vergangener Workouts, also Verlauf. Kurven und Bestwerte stehen weiterhin in Training → Analyse.
- **Gewohnheiten-Woche von Heute nach Auswertung:** Heute ist für den heutigen Tag. Der Wochenrückblick gehört zu den Auswertungen.
- **Höchstens 5 Karten (untere Grenze des Rahmens 5–6):** Mit Ringen und „Als Nächstes“ ist Heute so schon 2,8 Bildschirmhöhen lang. Jede weitere Karte schiebt „Mehr anzeigen“ weiter nach unten.
- **Woche/Zuletzt/Ziele nur für neue Layouts ausgeblendet:** Wer sein Dashboard schon angepasst hat, behält es. Keine stillen Änderungen an gespeicherten Einstellungen.
- **Foto bleibt bei 3 Taps:** Der Browser öffnet die Kamera- oder Dateiauswahl nur nach einem eigenen Tipp im selben Dialog (Sicherheitsregel). Ein Tipp weniger ginge nur, wenn „+“ → Foto die Auswahl ohne eigenes Bedienelement öffnet. Das ist am iPhone unzuverlässig, deshalb nicht umgesetzt.
- **Wasser über „+“ wechselt auf Heute:** Die Buchung passiert sofort mit Rückgängig. Der Wechsel zeigt, wo der Wert landet.
- **Reihenfolge im „+“ je Gerät:** Die Nutzungszählung liegt nur im Browser (`localStorage`), nicht in der Datenbank. Keine Migration, keine zusätzlichen Daten über euch.
- **Rezeptfilter je Sitzung statt dauerhaft:** Ein dauerhaft gemerkter Filter überrascht beim nächsten Öffnen („Warum sehe ich nur 3 Rezepte?“).

## 5. Offene Punkte

- Am iPhone ungetestet (siehe IPHONE_TESTLISTE.md): Lage des „+“ über dem Home-Balken, Tastatur bei Sheets mit fokussiertem Feld, Kamera-Auswahl aus der Schnelleingabe, Wiederherstellen der Scroll-Position im installierten Modus.
- Rezepte/Rezepte bleibt lang (31 Karten). Das ist die Rezeptliste selbst. Eine Seitenaufteilung wäre eine neue Funktion und gehört nicht in diesen Durchgang.
- Training/Kalender hat 39 Bedienelemente (ein Tag je Feld). Bewusst unverändert.
- Der Netzwerk-Test (`network.spec.ts`) gilt für den Produktions-Build (`PW_PROD=1`). Im Dev-Modus ruft React StrictMode Effekte doppelt auf. Das war schon vor diesem Durchgang so.
