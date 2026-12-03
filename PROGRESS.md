# Lumvero Ludo – Stand 03.12.2026

Kostenlos, offline, Deutsch, iPhone zuerst. Capacitor 8.6 (iOS), Vanilla-JS, keine weiteren Abhängigkeiten.
Bundle-ID: `de.lumvero.ludo`. Im App Store eingereicht (siehe unten).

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

## App Store (Stand 03.12.2026)
- Repo öffentlich: AndiiSharp/lumvero-ludo-ios (ios.yml = Bau/Simulatortest/Upload, demo-video.yml = Prüfvideo, app=ludo).
- Bundle-ID de.lumvero.ludo registriert, App-Store-Profil 106d6f00-8f10-44aa-aedf-3d0e56f60319 (new-app-signing.mjs).
- Icon/Splash: `assets/icon.svg`, `assets/splash.svg` (über prep-ios.ps1 eingebaut, nur Hochformat auf iPhone).
- ASO: Recherche `ios-tools/aso/recherche-ludo.json`, Texte `ios-tools/aso/metadata7.json` (de-DE, en-US, en-GB),
  Screenshots `aso/raw7`, Store-Grafiken `aso/store7` (iPhone 6,9" + iPad 13", 30 Stück).
- Support/Datenschutz: https://andiisharp.github.io/lumvero-apps/ludo-support.html / ludo-datenschutz.html
- ASC-App-ID 6842373930 („Lumvero Ludo – Offline“, SKU lumvero-ludo-ios), App-Datenschutz „Keine Daten erfasst“ veröffentlicht.
- 03.12.2026: Version 1.0.0 Build 2 eingereicht → WAITING_FOR_REVIEW, Veröffentlichung automatisch nach Freigabe.
  Prüfvideo: `qa/demo-video-2/ludo-review.mp4`. Erneut befüllen: `ios-tools/aso/ludo-release.ps1 -AppId 6842373930 [-Video …] [-Submit]`.
