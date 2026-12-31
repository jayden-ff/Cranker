CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  -- Name in Kleinbuchstaben: Jayden und jayden sind derselbe
  handle TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  pass TEXT NOT NULL,
  -- Zeile in players, damit die Rangliste auf jedem Gerät dieselbe Person zählt
  player TEXT NOT NULL UNIQUE,
  -- Fortschritt als JSON, Nummer des Stands und Kennung der letzten Speicherung
  data TEXT NOT NULL,
  rev INTEGER NOT NULL DEFAULT 1,
  push TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL
);
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  account TEXT NOT NULL,
  used INTEGER NOT NULL
);
CREATE INDEX sessions_account ON sessions (account);
-- Bremse gegen Durchprobieren von Passwörtern
CREATE TABLE tries (
  id TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  until INTEGER NOT NULL
);
