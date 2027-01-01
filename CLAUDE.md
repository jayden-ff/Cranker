# Cranker

- Texte im Spiel und Kommentare sind deutsch.
- Cranker ist ein eigenes Spiel: keine Maps, Namen, Figuren oder Assets aus anderen Spielen übernehmen.
- Kein Thema fürs ganze Spiel: jede Map hat ihr eigenes, deutlich anderes. Menü, Einstellungen, Modi, Waffen und Moves heißen normal und sofort verständlich, keine Wortspiele.
- Alles in `src/shared` muss ohne DOM und ohne Cloudflare laufen, weil Server und Client denselben Code ausführen. `stepMove`, `stepGun` und `shotDirs` müssen auf beiden Seiten dasselbe Ergebnis liefern.
- Neue Maps: in `src/shared/maps` anlegen und in `index.ts` eintragen. `npm test` prüft Startpunkte, Zonen und Wege automatisch und lässt Bots darauf spielen.
- Zombie-Story: Ablauf, Preise und Boss stehen in `src/shared/story.ts`, die Map `bergwerk` gehört nur diesem Modus (`mapFor`) und steht nicht in `MAP_IDS`. Tore sind Körper außerhalb von `map.solids`: Server und Client setzen sie mit `World.close()`.
- Koop-Modi: `src/shared/koop.ts`. Generator und Roboter sind für die Zombies ein unechter Spieler (`decoy`), der Generator ist ein Körper über `World.close()`. Die Zustands-Nachricht kommt beim Client vor dem Ereignis an: Ansagen dürfen nicht noch einmal abziehen.
- Jeder Merge auf `main` startet alle laufenden Räume neu. `src/shared/lobby.ts` speichert dafür die Runde: neuer Zustand, der das überstehen soll, gehört in `Seat` oder `Saved` und muss reines JSON sein.
- Ein Raum wechselt Modus und Map, ohne neu zu entstehen: `Room.load()` muss jeden Modus-Zustand zurücksetzen. `tests/raum.test.ts` geht alle Wechsel durch.
- Kostenloser Cloudflare-Tarif: Durable Objects nur mit SQLite-Klassen, eingehende Nachrichten sparsam (Eingaben gebündelt, 15 Pakete/s; wer im Menü oder ausgeschaltet ist, schickt nichts).
- Konten: `src/server/accounts.ts` und `src/client/account.ts`. Neue Felder in `Data` (`profile.ts`) brauchen eine Regel in `merge`, sonst gehen sie zwischen Geräten verloren.
- Datenbank: neue Datei in `migrations`. Das Deployment führt sie nicht aus, sie muss vor dem Mergen auf der echten D1 laufen (und in `d1_migrations` stehen).
- Balance: Waffenwerte nicht nach Gefühl ändern. `npm run balance` (Waffen) und `npm run balance modi` (Seiten) rechnen Bot-Runden durch, was Menschen auf dem Server spielen, steht anonym summiert in D1 (`stat_weapons`, `stat_modes`, siehe `src/shared/tally.ts`). Nach jeder Änderung an der Balance `BALANCE` dort um eins erhöhen.
- In `Room.step()` nie nach fester Reihenfolge oder nach `id % 2` entscheiden: Rot hat immer ungerade Ids, das gab Rot einen Vorteil.
- Netze aus `Parts` zum Schluss durch `tight()` schicken (gleiche Ecken zusammenlegen, mit meshoptimizer sortieren) und beim Kopieren von Geometrien den Index mitnehmen (`twin()`). Nie die Szene aus einem `onBeforeRender` heraus noch einmal zeichnen und Lichter auf allen Ebenen lassen: sonst prüft three.js jedes Bild alle Materialien neu.
- Neue fremde Bausteine gehören mit Lizenz in `public/lizenzen.txt`.
- Menü: die Startseite zeigt nur eine kurze Liste (`src/client/modepick.ts`: Vorschlag, Favoriten, zuletzt gespielt). Neue Modi und Maps erscheinen von selbst in den Schubladen „Alle Modi“ und „Map wählen“.
- Vor dem Mergen: `npm run build && npm test`.
