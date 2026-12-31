# Cranker

- Texte im Spiel und Kommentare sind deutsch.
- Cranker ist ein eigenes Spiel: keine Maps, Namen, Figuren oder Assets aus anderen Spielen übernehmen.
- Kein Thema fürs ganze Spiel: jede Map hat ihr eigenes, deutlich anderes. Menü, Einstellungen, Modi, Waffen und Moves heißen normal und sofort verständlich, keine Wortspiele.
- Alles in `src/shared` muss ohne DOM und ohne Cloudflare laufen, weil Server und Client denselben Code ausführen. `stepMove`, `stepGun` und `shotDirs` müssen auf beiden Seiten dasselbe Ergebnis liefern.
- Neue Maps: in `src/shared/maps` anlegen und in `index.ts` eintragen. `npm test` prüft Startpunkte, Zonen und Wege automatisch und lässt Bots darauf spielen.
- Kostenloser Cloudflare-Tarif: Durable Objects nur mit SQLite-Klassen, eingehende Nachrichten sparsam (Eingaben gebündelt, 20 Pakete/s).
- Vor dem Mergen: `npm run build && npm test`.
