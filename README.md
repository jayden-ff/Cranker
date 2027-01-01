# Cranker

Schneller Arena-Shooter im Browser. Eigene Maps, Waffen, Figuren, Texturen und Sounds; die Grafik entsteht komplett im Code.

## Starten

```
npm install
npm run dev          # Übungsspiel mit Bots
npm run balance      # Waffen mit Bots durchmessen, `npm run balance modi` für die Team-Modi
npm run preview:cf   # Build + lokaler Cloudflare-Server, damit auch Online geht
npm test
```

`npm run build:single` baut das Übungsspiel als eine einzelne HTML-Datei nach `dist-single/`.

## Aufbau

- `src/shared` enthält die ganze Spiellogik: Movement, Kollision, Waffen, Maps, Bots, Runden. Läuft unverändert auf Server und Client.
- `src/server` enthält den Cloudflare Worker, ein Durable Object pro Raum und die Raumsuche.
- `src/client` enthält Bild, Ton, Eingabe und Menü.

Der Server entscheidet über Bewegung, Treffer, Leben und Punkte. Der Client schickt nur Eingaben und sagt die eigene Bewegung voraus.

Movement-Tricks (Abpraller, Stampfer, Drehung, Turbo) stehen mit allen Stellschrauben in `src/shared/movement.ts`. Jede Map braucht `area`: die Innenseite der Außenmauern, darüber hinaus kommt keine Figur.

Level, Aufträge und Aussehen liegen nur im Browser (`src/client/profile.ts`). Neue Köpfe, Outfits und Sachen für den Rücken: Name und Level in `src/shared/looks.ts`, Form in `src/client/render/fighter.ts`.

Killcam und bester Abschuss: `src/shared/replay.ts` schneidet auf dem Server mit und bewertet die Abschüsse (`rate`), `src/client/replay.ts` spielt die Aufnahme ab.

Koop-Modi (Generator verteidigen, Begleitschutz, Flucht, Boss-Jagd, Team gegen Bots): `src/shared/koop.ts`, Stellschrauben stehen ganz oben. Die ersten vier sind ein `Mission`-Auftrag über der Horde aus `zombies.ts`, der letzte ein Rules-Objekt wie bei den Party-Modi. Generatorplatz, Roboterstrecke und Landeplatz entstehen aus dem Wegenetz, neue Maps brauchen dafür nichts.

Modi für einen allein (Zeitlauf, Zielübung, Duell-Leiter, Ein Leben, Tagesaufgabe): `src/shared/solo.ts`, Stellschrauben stehen über jedem Modus. Sie laufen nur im Browser, der Server lehnt sie ab. Strecken entstehen aus dem Wegenetz der Map, die Tagesaufgabe aus dem Datum.

Ladescreen: `src/client/lader.ts`. Das Bild jeder Map liegt in `public/maps` und entsteht nach einer neuen oder umgebauten Map mit `npx vite build && node werkzeug/ladebilder.mjs <id>`.

Ton: `src/client/audio.ts` spielt fertig gemischte Klänge ab und rechnet Richtung, Entfernung, Wände und Raumhall, `src/client/steps.ts` macht Schritte aus den Positionen der anderen. Die Klänge mischt `werkzeug/klang/mischen.py` aus freien Aufnahmen (CC0), dort stehen auch die Quellen. Neue Waffe: dort eine Zeile `two(id, ...)` ergänzen und neu mischen.

## Auf Cloudflare

`npm run deploy` lädt alles hoch. Die Rangliste liegt in der D1-Datenbank `cranker`. Neue Migrationen: `npx wrangler d1 migrations apply cranker --remote`.
