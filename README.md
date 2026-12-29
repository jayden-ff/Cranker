# Cranker

Schneller Arena-Shooter im Browser mit aufziehbaren Blechfiguren. Eigene Maps, Waffen, Figuren, Texturen und Sounds; Grafik und Ton entstehen komplett im Code.

## Starten

```
npm install
npm run dev          # Übungsspiel mit Bots
npm run preview:cf   # Build + lokaler Cloudflare-Server, damit auch Online geht
npm test
```

`npm run build:single` baut das Übungsspiel als eine einzelne HTML-Datei nach `dist-single/`.

## Aufbau

- `src/shared` enthält die ganze Spiellogik: Movement, Kollision, Waffen, Maps, Bots, Runden. Läuft unverändert auf Server und Client.
- `src/server` enthält den Cloudflare Worker, ein Durable Object pro Raum und die Raumsuche.
- `src/client` enthält Bild, Ton, Eingabe und Menü.

Der Server entscheidet über Bewegung, Treffer, Leben und Punkte. Der Client schickt nur Eingaben und sagt die eigene Bewegung voraus.

Movement-Kniffe (Abpraller, Stempel, Drehwurm, Überdreht) stehen mit allen Stellschrauben in `src/shared/movement.ts`. Jede Map braucht `area`: die Innenseite der Außenmauern, darüber hinaus kommt keine Figur.

Level, Aufträge und Werkstatt liegen nur im Browser (`src/client/profile.ts`). Neue Aufsätze und Schlüssel: Name und Level in `src/shared/looks.ts`, Form in `src/client/render/figures.ts`.

## Auf Cloudflare

`npm run deploy` lädt alles hoch. Die Rangliste liegt in der D1-Datenbank `cranker`. Neue Migrationen: `npx wrangler d1 migrations apply cranker --remote`.
