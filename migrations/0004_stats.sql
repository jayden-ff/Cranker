-- Spielzahlen zum Ausbalancieren, nur Summen und ohne Bezug zu einem Spieler. stand = BALANCE aus tally.ts, damit sich alte und neue Werte nicht mischen
CREATE TABLE stat_weapons (
  stand INTEGER NOT NULL,
  mode TEXT NOT NULL,
  weapon INTEGER NOT NULL,
  -- Sekunden in der Hand, nur Menschen
  secs REAL NOT NULL,
  shots INTEGER NOT NULL,
  hits INTEGER NOT NULL,
  damage REAL NOT NULL,
  heads INTEGER NOT NULL,
  -- gegen Menschen und gegen Bots oder Zombies
  kills INTEGER NOT NULL,
  deaths INTEGER NOT NULL,
  botkills INTEGER NOT NULL,
  botdeaths INTEGER NOT NULL,
  PRIMARY KEY (stand, mode, weapon)
) WITHOUT ROWID;
CREATE TABLE stat_modes (
  stand INTEGER NOT NULL,
  mode TEXT NOT NULL,
  map TEXT NOT NULL,
  -- zu Ende gespielt / vorher verlassen oder abgebrochen
  rounds INTEGER NOT NULL,
  quits INTEGER NOT NULL,
  secs REAL NOT NULL,
  humans INTEGER NOT NULL,
  -- Teams: Seite 0, Seite 1, unentschieden. Jeder gegen jeden: Bot, Mensch. Zusammen: verloren, geschafft
  win0 INTEGER NOT NULL,
  win1 INTEGER NOT NULL,
  ties INTEGER NOT NULL,
  -- Abstand am Ende als Anteil vom Ziel, Summe über die Runden
  gap REAL NOT NULL,
  PRIMARY KEY (stand, mode, map)
) WITHOUT ROWID;
