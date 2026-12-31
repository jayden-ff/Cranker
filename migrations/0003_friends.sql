-- seen: zuletzt gemeldet, place: wo jemand gerade ist, als JSON
ALTER TABLE accounts ADD COLUMN seen INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN place TEXT NOT NULL DEFAULT '';
ALTER TABLE accounts ADD COLUMN clan TEXT;
CREATE INDEX accounts_clan ON accounts (clan);
-- a hat b gefragt. ok = 1: angenommen, gilt dann für beide
CREATE TABLE friends (
  a TEXT NOT NULL,
  b TEXT NOT NULL,
  ok INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (a, b)
);
CREATE INDEX friends_b ON friends (b);
CREATE TABLE clans (
  id TEXT PRIMARY KEY,
  tag TEXT NOT NULL,
  handle TEXT NOT NULL UNIQUE,
  owner TEXT NOT NULL
);
CREATE TABLE clan_invites (
  account TEXT NOT NULL,
  clan TEXT NOT NULL,
  PRIMARY KEY (account, clan)
);
