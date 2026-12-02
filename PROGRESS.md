# Lumvero Ludo – Stand 03.12.2026

Kostenlos, offline, Deutsch, iPhone zuerst. Capacitor 8.6 (iOS), Vanilla-JS, keine weiteren Abhängigkeiten.
Bundle-ID (vorgesehen): `de.lumvero.ludo`. Kein Upload, kein ASC-Eintrag.

## Aufbau
- `www/js/engine.js` – reine Spiellogik (feste V1-Regeln), Bot-Wahl (Ziel > Schlagen > Fortschritt, stabil).
- `www/js/controller.js` – Speichern (localStorage `lumvero-ludo.save.v1`), Bot-Takt, Schutz gegen Doppeltippen/alte Timer (seq + gameId).
- `www/js/app.js` – Ansichten Start / Brett / Sieg, SVG-Brett 15×15, Farben + Symbole (Rot ● Grün ▲ Gelb ■ Blau ◆).
- `ios/` – Capacitor-iOS-Projekt (nur Hochformat auf iPhone). Nach www-Änderungen: `npx cap sync ios`.

## Regeln (V1, keine Varianten)
Positionen: Haus −1, Laufbahn 0–50, Zielbereich 51–55, Ziel 56. 6 = raus (Vorrang, wenn eigenes Startfeld frei);
alle Figuren im Haus → bis zu 3 Würfe; 6 = Zusatzwurf; Schlagen schickt ins Haus; keine eigenen Stapel;
Ziel nur exakt; im Zielbereich nicht überspringen; kein Zug → automatisch weiter, außer Zusatz-/Rauswurf offen.

## Tests
- `npm test` – 16 Node-Tests mit festen Würfen (Raussetzen, Zusatzwurf, Schlagen, kein Zug, exaktes Ziel, Sieg,
  Fortsetzen mit offenem Wurf, Bot-Fortsetzen, Doppeltipp/alte Timer, Rotation 3/4, 300 Bot-Simulationen).
- `npm run test:webkit` – 28 Prüfungen in WebKit (iPhone-15-Emulation, Netz außer localhost blockiert):
  1 Mensch + 1 Bot bis Sieg, Nochmal, Fortsetzen nach Reload mit offenem Wurf, Überschreiben-Bestätigung,
  Bot-Fortsetzen, alter Bot-Timer, Rotation 3/4 Plätze, 2 Menschen mit Übergabe-Dialog. Screenshots in `qa/`.
- URL-Parameter nur für Tests: `?fast=1` (kurze Bot-Pausen), `?seed=N` (feste Würfelfolge).

## Referenzsichtung (REA, nur Interaktionsprinzipien)
- foony.com/games/ludo: Bot-Spiel als erster, großer Einstieg; Einstellungen vor Spielstart in einem Schritt.
- playpager.com/ludo: nur Cookie-Dialog sichtbar (nicht akzeptiert) → kein Brett gesichtet.
- Nichts übernommen außer: großer Startknopf, Besetzung vor Start festlegen.

## Offen
- Kein iOS-Build und kein iPhone-Test erfolgt (Windows; Mac-Bau nur über GitHub Actions, nicht angestoßen).
- Kein App-Icon/Splash, keine Store-Texte.
