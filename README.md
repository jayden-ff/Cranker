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

## Auf Cloudflare

`npm run deploy` lädt alles hoch. Die Bestenliste braucht eine D1-Datenbank, siehe Kommentar in `wrangler.jsonc`, danach `npx wrangler d1 migrations apply cranker --remote`.
