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
| E1 | In der **installierten** App: Profil (runder Knopf oben rechts) → Benachrichtigungen → **Push auf diesem Gerät einschalten** | iOS fragt nach Erlaubnis; danach steht das Gerät in der Liste | ☐ |
| E2 | „Testmitteilung senden“ antippen, App schließen | Innerhalb von ~1 Minute Mitteilung auf dem Sperrbildschirm | ☐ |
| E3 | Mitteilung antippen | FitDuo öffnet sich direkt im passenden Bereich | ☐ |
| E4 | Partner tippt bei sich Wir → „Anstupsen“ | Mitteilung kommt beim anderen an; Glocke zeigt Zähler | ☐ |

## F. Kurzbefehl Schritte (2 Min., optional)

| # | Schritte | Erwartet | ✓ |
| --- | --- | --- | --- |
| F1 | Heute → Karte „Schritte“ → **Verlauf** → „So richtest du den Kurzbefehl ein“ befolgen, Kurzbefehl einmal ausführen | Meldung „ok“, Schritte erscheinen auf „Heute“ | ☐ |
| F2 | Kurzbefehl ein zweites Mal ausführen | Schrittzahl wird **ersetzt**, nicht verdoppelt | ☐ |

## G. Offline und Update (1 Min.)

| # | Schritte | Erwartet | ✓ |
| --- | --- | --- | --- |
| G1 | Flugmodus an → FitDuo öffnen | App startet, oben Hinweis „Offline – …“, Bereiche zeigen „Keine Verbindung“ statt endlos zu laden | ☐ |
| G2 | Flugmodus aus | Hinweis verschwindet, Inhalte laden nach | ☐ |
| G3 | Nach dem nächsten Update (neuer Commit online) App zweimal schließen und öffnen | Neue Version ist aktiv, keine alte Ansicht hängen geblieben | ☐ |
