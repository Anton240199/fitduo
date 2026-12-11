# FitDuo – iPhone-Testliste

Diese Punkte lassen sich nur auf einem echten iPhone prüfen. **Ich habe auf keinem echten iPhone getestet** – alles andere ist per Playwright (Edge, mobile Emulation 320–430 px) und Unit-Tests geprüft, siehe [`QA_REPORT.md`](QA_REPORT.md).

Dauer: etwa 15 Minuten. Am besten beide gleichzeitig, jeder auf dem eigenen iPhone. Ergebnis pro Punkt abhaken; wenn etwas abweicht, kurz notieren (Was getan? Was passiert? Screenshot).

## A. Installation (3 Min.)

| # | Schritte | Erwartet | ✓ |
| --- | --- | --- | --- |
| A1 | Safari → `https://anton240199.github.io/fitduo/` → Teilen-Symbol → **Zum Home-Bildschirm** → Hinzufügen | Symbol „FitDuo“ mit Oliv-Icon auf dem Home-Bildschirm | ☐ |
| A2 | FitDuo vom Home-Bildschirm öffnen | Startet ohne Safari-Leiste (Vollbild), Statusleiste beige, kein weißer Blitz | ☐ |
| A3 | Anmelden, falls nötig | Landet auf „Heute“ mit eurem Namen | ☐ |

## B. Ränder und Tastatur (3 Min.)

| # | Schritte | Erwartet | ✓ |
| --- | --- | --- | --- |
| B1 | Auf „Heute“ ganz nach oben schauen | Datum und Glocke/Profilknopf liegen **unter** Uhrzeit/Dynamic Island, nichts verdeckt | ☐ |
| B2 | Ganz nach unten scrollen | Letzte Karte („Dashboard anpassen“) ist vollständig über der Tab-Leiste sichtbar; Tab-Leiste über dem Home-Balken | ☐ |
| B3 | Fortschritt → Körper → ins Feld „Gewicht“ tippen | Kein Hineinzoomen; Feld bleibt sichtbar über der Tastatur | ☐ |
| B4 | „+ Aktivität hinzufügen“ → Typ wählen → „+ Details“ → Notiz antippen | Sheet scrollt, Notizfeld und „Speichern“ bleiben erreichbar | ☐ |
| B5 | Gerät quer drehen und zurück | Kein horizontales Verrutschen, Inhalte passen | ☐ |
| B6 | Profil → Ziel und Fitnesslevel ansehen | „Muskel-aufbau“ / „Fort-geschritten“ sauber getrennt, nichts abgeschnitten | ☐ |

## C. Haptik, Ton, Bewegung (3 Min.)

| # | Schritte | Erwartet | ✓ |
| --- | --- | --- | --- |
| C1 | Eine Gewohnheit abhaken | Häkchen-Animation und kleine Funken, sofort; nach Wischen aus der App und erneutem Öffnen ist der Haken noch da | ☐ |
| C2 | Training → Workout starten → Satz abhaken → Pausentimer laufen lassen | Timer zählt; bei 0 Hinweis. (iPhone vibriert im Browser **nicht** – Safari unterstützt keine Vibration; das ist erwartet) | ☐ |
| C3 | Einstellungen → Bedienungshilfen → Bewegung → **Bewegung reduzieren** an → Gewohnheit abhaken, Wasser bis zum Ziel | Keine Funken/Konfetti, nur ruhiger Wechsel. Danach wieder ausschalten | ☐ |

## D. Kamera und Fotos (2 Min.)

| # | Schritte | Erwartet | ✓ |
| --- | --- | --- | --- |
| D1 | Fortschritt → Fotos → **📷 Foto aufnehmen oder auswählen** → Foto aufnehmen | Kamera öffnet sich, Foto erscheint nach dem Speichern in der Liste | ☐ |
| D2a | Das Foto öffnen → „Foto löschen“ | Beige Rückfrage von unten im App-Design (kein graues Systemfenster); „Abbrechen“ behält, „Löschen“ entfernt | ☐ |
| D2 | Rezepte → „+ Eigenes Rezept“ → Foto aus der Mediathek | Vorschau erscheint, Speichern klappt | ☐ |

## E. Benachrichtigungen (3 Min.)

| # | Schritte | Erwartet | ✓ |
| --- | --- | --- | --- |
| E1 | In der **installierten** App: Profil (runder Knopf oben rechts) → Mitteilungen → **Push auf diesem Gerät einschalten** | iOS fragt nach Erlaubnis; danach steht das Gerät in der Liste | ☐ |
| E2 | „Testmitteilung senden“ antippen, App schließen | Innerhalb von ~1 Minute Mitteilung auf dem Sperrbildschirm | ☐ |
| E3 | Mitteilung antippen | FitDuo öffnet sich direkt im passenden Bereich | ☐ |
| E4 | Partner tippt bei sich Wir → „Anstupsen“ | Mitteilung kommt beim anderen an; Glocke zeigt Zähler | ☐ |

## F. Kurzbefehl Schritte (2 Min., optional)

| # | Schritte | Erwartet | ✓ |
| --- | --- | --- | --- |
| F1 | Heute → Karte „Schritte“ → **Verlauf** → „So richtest du den Kurzbefehl ein“ befolgen, Kurzbefehl einmal ausführen | Meldung „ok“, Schritte erscheinen auf „Heute“ | ☐ |
| F2 | Kurzbefehl ein zweites Mal ausführen | Schrittzahl wird **ersetzt**, nicht verdoppelt | ☐ |

## H. Ringe auf „Heute“ (2 Min.)

| # | Schritte | Erwartet | ✓ |
| --- | --- | --- | --- |
| H1 | App öffnen, ganz oben schauen | Ringe vollständig sichtbar, nicht unter Uhrzeit/Dynamic Island; Glocke und Profilknopf überdecken keinen Ring | ☐ |
| H2 | Kleinen Ring „Wasser“ **lange drücken** | Nach ca. ½ Sekunde öffnet sich die Schnelleingabe von unten; kein Text wird markiert, kein iOS-Menü (Kopieren/Teilen) erscheint | ☐ |
| H3 | Im Sheet so oft „+750 ml“ tippen, bis das Ziel erreicht ist, Sheet schließen | Ring läuft voll, kurzer Glanz am Ringende, Häkchen, ein paar Funken; Bedienung bleibt währenddessen möglich. (Vibration gibt es im iPhone-Browser nicht – erwartet) | ☐ |
| H4 | Alle großen Ringe schließen (oder unter „Dashboard anpassen“ zwei leichte Ringe wählen) | Meldung „Alle Ringe geschlossen!“ mit Flamme; nach Schließen und erneutem Öffnen der App erscheint sie **nicht** noch einmal | ☐ |
| H5 | App aus dem App-Umschalter schließen und neu öffnen | Ringe füllen sich in unter einer Sekunde vom letzten Stand aus, ohne Ruckeln | ☐ |

## I. Einrichtung (4 Min., braucht Migration 013)

| # | Schritte | Erwartet | ✓ |
| --- | --- | --- | --- |
| I1 | Profil → Einrichtung → „Einrichtung starten“ | Vollbild: „Schritt 1 von 12“ und „Später fortsetzen“ stehen unter der Uhrzeit/Dynamic Island, „Weiter“ unten über dem Home-Balken, nichts abgeschnitten | ☐ |
| I2 | In „Größe“, dann ins Gewichtsfeld tippen | Zahlentastatur erscheint; das Feld bleibt sichtbar und wird nicht von Tastatur oder „Weiter“-Leiste verdeckt | ☐ |
| I3 | Bei „Schrittziel“ → „Kurzbefehl jetzt einrichten“ → Schlüssel erzeugen und der Anleitung folgen | Schlüssel lässt sich kopieren, Kurzbefehl schickt Schritte; Menünamen können je nach iOS-Version abweichen | ☐ |
| I4 | Bei „Erinnerungen“ in **Safari (nicht installiert)** | Hinweis „nur über Zum Home-Bildschirm“, **keine** Systemabfrage; Erinnerungen lassen sich trotzdem einstellen | ☐ |
| I5 | Dasselbe in der **installierten App** → „Erinnerungen aktivieren“ | Erst jetzt fragt iOS nach Mitteilungen; bei „Nicht erlauben“ bleibt die App voll nutzbar, Hinweis auf 🔔 in der App | ☐ |
| I6 | Mitten drin „Später fortsetzen“, App schließen, neu öffnen | Auf „Heute“ steht „Einrichtung abschließen (x von 11 erledigt)“; „Weiter einrichten“ macht beim offenen Schritt weiter, Eingaben sind gespeichert | ☐ |
| I7 | Am Ende „Los geht’s“ | Kurzes Häkchen mit Glanz, dann „Heute“ mit den neuen Zielen; mit „Bewegung reduzieren“ ohne Animation. (Keine Vibration – erwartet) | ☐ |

## G. Offline und Update (1 Min.)

| # | Schritte | Erwartet | ✓ |
| --- | --- | --- | --- |
| G1 | Flugmodus an → FitDuo öffnen | App startet, oben Hinweis „Offline – …“, Bereiche zeigen „Keine Verbindung“ statt endlos zu laden | ☐ |
| G2 | Flugmodus aus | Hinweis verschwindet, Inhalte laden nach | ☐ |
| G3 | Nach dem nächsten Update (neuer Commit online) App in den Hintergrund schicken, nach ein paar Sekunden wieder öffnen; danach App einmal ganz schließen und neu öffnen | FitDuo sucht beim Zurückkehren selbst nach einer neuen Version (höchstens einmal pro Stunde); spätestens nach dem Neustart ist die neue Version aktiv, keine alte Ansicht hängen geblieben | ☐ |
| G4 | WLAN an, aber ohne Internet (z. B. Router ausstecken), dann einen Eintrag speichern | Meldung „Keine Verbindung. Bitte prüfe dein Internet.“ – **nicht** das englische „Load failed“ von Safari | ☐ |

## J. Sprache und Darstellung (2 Min.)

| # | Schritte | Erwartet | ✓ |
| --- | --- | --- | --- |
| J1 | Auf dem kleinsten iPhone (z. B. SE/mini) durch Heute, Rezepte und Wir scrollen | Lange Wörter werden mit Trennstrich getrennt, nichts ragt aus Karten heraus | ☐ |
| J2 | Werte wie „62 %“, „2,5 km“, „18:30 Uhr“ ansehen | Zahl und Einheit stehen nie getrennt auf zwei Zeilen | ☐ |
| J3 | Einstellungen → Allgemein → Datum & Uhrzeit → Zeitzone kurz auf z. B. New York stellen, FitDuo öffnen | „Heute“ zeigt weiterhin das Datum in Deutschland (FitDuo rechnet immer in Berliner Zeit). Danach Zeitzone zurück auf „Automatisch“ | ☐ |

## K. Bedienung nach dem UX-Durchgang (4 Min.)

| # | Schritte | Erwartet | ✓ |
| --- | --- | --- | --- |
| K1 | Installierte App öffnen, auf „Heute“ ganz nach unten scrollen | Das runde „+“ unten rechts sitzt über der Tab-Leiste und über dem Home-Balken, verdeckt keinen Knopf; die letzte Karte lässt sich ganz über „+“ hinaus scrollen | ☐ |
| K2 | „+“ → „Gewicht“ | Fortschritt öffnet sich, das Gewichtsfeld ist fokussiert, die Zahlentastatur (mit Komma) erscheint und verdeckt das Feld nicht | ☐ |
| K3 | „+“ → „Schritte“ und „+“ → „Lauf“ | Sheet öffnet sich, die Tastatur schiebt „Speichern“ nicht aus dem Bild | ☐ |
| K4 | „+“ → „Foto“ → „Foto aufnehmen oder auswählen“ | iOS bietet Kamera und Mediathek an | ☐ |
| K5 | Auf „Rezepte“ weit nach unten scrollen, zu „Heute“ wechseln, zurück zu „Rezepte“ | Liste steht wieder an derselben Stelle, Filter und Suche sind noch gesetzt; erneutes Tippen auf „Rezepte“ springt nach oben | ☐ |
| K6 | „+“ → „Wasser“ | Kurzer Hinweis unten mit „Rückgängig“, liegt über der Tab-Leiste und ist mit dem Daumen gut erreichbar | ☐ |
| K7 | Einstellungen → Bedienungshilfen → Bewegung → „Bewegung reduzieren“ an, App öffnen | Sheets und Hinweise erscheinen ohne Gleit-Animation | ☐ |
