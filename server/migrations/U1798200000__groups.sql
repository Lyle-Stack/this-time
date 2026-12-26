-- AUTOINCREMENT wherever a page sends an id back: without it the next row gets the id of the last one deleted, and an old page would mean somebody else.

-- What LINE says about someone; only a sign-in checked by the Worker changes it
CREATE TABLE person (
  id      BLOB PRIMARY KEY NOT NULL CHECK (is_uuid(id)) REFERENCES _user(id) ON DELETE CASCADE,
  line    TEXT NOT NULL,
  picture TEXT,
  -- Runs the whole site (站長)
  owner   INTEGER NOT NULL DEFAULT 0
) STRICT;

CREATE TABLE grp (
  id      INTEGER PRIMARY KEY,
  name    TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 20),
  mark    TEXT NOT NULL,
  created INTEGER NOT NULL
) STRICT;

CREATE TABLE member (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  grp    INTEGER NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  user   BLOB NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  -- 怎麼稱呼, in this group only
  name   TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 20),
  role   TEXT NOT NULL CHECK (role IN ('admin', 'helper', 'member')),
  joined INTEGER NOT NULL,
  UNIQUE (grp, user)
) STRICT;
CREATE INDEX member_user ON member (user, grp);
CREATE UNIQUE INDEX member_one_admin ON member (grp) WHERE role = 'admin';

-- Apart from the group, because only its admin and helpers may read it
CREATE TABLE invite (
  grp  INTEGER PRIMARY KEY REFERENCES grp(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE
) STRICT;

-- Someone asks for a new group; a yes turns it into one, a no stays readable for some days
CREATE TABLE application (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  user     BLOB NOT NULL UNIQUE REFERENCES person(id) ON DELETE CASCADE,
  name     TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 20),
  who      TEXT NOT NULL CHECK (length(who) BETWEEN 1 AND 50),
  why      TEXT NOT NULL CHECK (length(why) BETWEEN 1 AND 100),
  sent     INTEGER NOT NULL,
  declined INTEGER
) STRICT;

-- What pages read; the rules in config.textproto say who sees which row
CREATE VIEW my_group AS
  SELECT m.id, m.grp, m.user, m.name, m.role, g.name AS grp_name, g.mark
  FROM member AS m JOIN grp AS g ON g.id = m.grp;
CREATE VIEW group_member AS
  SELECT m.id, m.grp, m.user, m.name, m.role, m.joined, p.line, p.picture
  FROM member AS m JOIN person AS p ON p.id = m.user;
