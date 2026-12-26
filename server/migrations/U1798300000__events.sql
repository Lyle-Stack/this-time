-- Has paid or came once in this group, or a helper said so. Kept here, because old events go.
ALTER TABLE member ADD COLUMN trusted INTEGER NOT NULL DEFAULT 0;

CREATE TABLE event (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  grp           INTEGER NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  -- In the address: numbers in a row would let anybody look at every event
  code          TEXT NOT NULL UNIQUE,
  -- 主揪; empty when that person was taken out of the group
  host          BLOB REFERENCES person(id) ON DELETE SET NULL,
  title         TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 40),
  -- What the host chose. The first moment of a day; the last day only when there are several; hours are empty while 時間未定.
  day           INTEGER NOT NULL,
  last_day      INTEGER CHECK (last_day > day),
  hour          INTEGER CHECK (hour BETWEEN 0 AND 23),
  minute        INTEGER CHECK (minute BETWEEN 0 AND 59),
  end_hour      INTEGER CHECK (end_hour BETWEEN 0 AND 23),
  end_minute    INTEGER CHECK (end_minute BETWEEN 0 AND 59),
  -- Worked out from those by spanOf() in rules.ts
  start_at      INTEGER NOT NULL,
  end_at        INTEGER NOT NULL CHECK (end_at > start_at),
  canceled      INTEGER,
  place         TEXT CHECK (length(place) BETWEEN 1 AND 60),
  map           TEXT CHECK (length(map) BETWEEN 1 AND 300),
  meet          TEXT CHECK (length(meet) BETWEEN 1 AND 60),
  max           INTEGER NOT NULL CHECK (max BETWEEN 1 AND 300),
  wait_max      INTEGER NOT NULL CHECK (wait_max BETWEEN 0 AND 100),
  min           INTEGER CHECK (min BETWEEN 1 AND max),
  fee           TEXT NOT NULL CHECK (fee IN ('free', 'each', 'split', 'later')),
  amount        INTEGER CHECK (amount > 0),
  fee_note      TEXT CHECK (length(fee_note) BETWEEN 1 AND 50),
  text          TEXT CHECK (length(text) BETWEEN 1 AND 500),
  -- The most friends one person may bring
  mates         INTEGER CHECK (mates BETWEEN 0 AND 100),
  leave_hours   INTEGER NOT NULL CHECK (leave_hours BETWEEN 0 AND 168),
  confirm_hours INTEGER NOT NULL CHECK (confirm_hours BETWEEN 0 AND 168),
  -- Lists of rules.ts, never searched
  asks          TEXT NOT NULL,
  fields        TEXT NOT NULL,
  created       INTEGER NOT NULL
) STRICT;
CREATE INDEX event_grp ON event (grp, end_at);

-- One sign-up: a person and the friends they bring. It is never split.
CREATE TABLE party (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  event INTEGER NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  user  BLOB NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  -- 1 on the waitlist
  waits INTEGER NOT NULL CHECK (waits IN (0, 1)),
  since INTEGER NOT NULL,
  UNIQUE (event, user)
) STRICT;
CREATE INDEX party_user ON party (user);

-- One head each: the person, without a friend's name, and every friend
CREATE TABLE seat (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  party   INTEGER NOT NULL REFERENCES party(id) ON DELETE CASCADE,
  friend  TEXT CHECK (length(friend) BETWEEN 1 AND 20),
  answers TEXT NOT NULL
) STRICT;
CREATE INDEX seat_party ON seat (party);
CREATE UNIQUE INDEX seat_one_self ON seat (party) WHERE friend IS NULL;

-- 已付款 or 已到, for remembering only
CREATE TABLE mark (
  seat  INTEGER PRIMARY KEY REFERENCES seat(id) ON DELETE CASCADE,
  label TEXT NOT NULL
) STRICT;

CREATE TABLE notice (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  event INTEGER NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  user  BLOB NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  at    INTEGER NOT NULL,
  text  TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 200)
) STRICT;
CREATE INDEX notice_event ON notice (event);

CREATE TABLE log (
  id    INTEGER PRIMARY KEY,
  event INTEGER NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  at    INTEGER NOT NULL,
  who   TEXT NOT NULL,
  what  TEXT NOT NULL
) STRICT;
CREATE INDEX log_event ON log (event);

-- Friends brought before and what was filled in for them, for this person only; an empty name is the person
CREATE TABLE friend (
  id      INTEGER PRIMARY KEY,
  grp     INTEGER NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  user    BLOB NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  name    TEXT NOT NULL,
  answers TEXT NOT NULL,
  used    INTEGER NOT NULL,
  UNIQUE (grp, user, name)
) STRICT;

-- Pages put pictures here themselves, as only Trailbase can write the file. Whoever knows the id sees the picture.
CREATE TABLE photo (
  id   BLOB PRIMARY KEY NOT NULL CHECK (is_uuid_v4(id)) DEFAULT (uuid_v4()),
  user BLOB NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  file TEXT NOT NULL CHECK (jsonschema('std.FileUpload', file, 'image/jpeg')),
  made INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
) STRICT;
-- Its own table: the next event of a series shows the same pictures
CREATE TABLE event_photo (
  event INTEGER NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  photo BLOB NOT NULL REFERENCES photo(id) ON DELETE CASCADE,
  nr    INTEGER NOT NULL,
  PRIMARY KEY (event, photo)
) STRICT;
CREATE INDEX event_photo_photo ON event_photo (photo);
-- Nobody fills the disk with pictures that belong to no event
CREATE TRIGGER photo_unused BEFORE INSERT ON photo
WHEN (SELECT count(*) FROM photo AS p WHERE p.user = NEW.user AND NOT EXISTS (SELECT 1 FROM event_photo WHERE photo = p.id)) >= 20
BEGIN SELECT RAISE(ABORT, 'too many pictures'); END;

-- What pages read. Whatever is worked out needs a CAST, or Trailbase does not know its type.
DROP VIEW my_group;
CREATE VIEW my_group AS
  SELECT m.id, m.grp, m.user, m.name, m.role, g.name AS grp_name, g.mark,
    CAST((SELECT count(*) FROM event AS e WHERE e.grp = m.grp AND e.canceled IS NULL AND e.end_at > unixepoch() * 1000) AS INTEGER) AS live
  FROM member AS m JOIN grp AS g ON g.id = m.grp;

CREATE VIEW group_event AS
  SELECT e.id, e.grp, e.code, e.host, e.title, e.day, e.last_day, e.hour, e.minute, e.end_hour, e.end_minute, e.start_at, e.end_at, e.canceled,
    e.place, e.map, e.meet, e.max, e.wait_max, e.min, e.fee, e.amount, e.fee_note, e.text, e.mates, e.leave_hours, e.confirm_hours, e.asks, e.fields,
    CAST((SELECT count(*) FROM party AS p JOIN seat AS s ON s.party = p.id WHERE p.event = e.id AND p.waits = 0) AS INTEGER) AS joined,
    CAST((SELECT count(*) FROM party AS p JOIN seat AS s ON s.party = p.id WHERE p.event = e.id AND p.waits = 1) AS INTEGER) AS waiting,
    CAST((SELECT json_group_array(lower(hex(x.photo))) FROM (SELECT photo FROM event_photo WHERE event = e.id ORDER BY nr) AS x) AS TEXT) AS photos,
    CAST(coalesce(m.name, p.line) AS TEXT) AS host_name, p.line AS host_line, p.picture AS host_picture
  FROM event AS e LEFT JOIN person AS p ON p.id = e.host LEFT JOIN member AS m ON m.grp = e.grp AND m.user = e.host;

CREATE VIEW group_party AS
  SELECT p.id, p.event, p.user, p.waits, p.since, e.grp, CAST(coalesce(m.name, w.line) AS TEXT) AS name, w.line, w.picture,
    CAST((SELECT s.id FROM seat AS s WHERE s.party = p.id AND s.friend IS NULL) AS INTEGER) AS seat,
    CAST((SELECT json_group_array(json_object('id', x.id, 'name', x.friend)) FROM (SELECT id, friend FROM seat WHERE party = p.id AND friend IS NOT NULL ORDER BY id) AS x) AS TEXT) AS friends,
    -- 1 for whoever is next on the waitlist
    CAST((SELECT count(*) FROM party AS q WHERE q.event = p.event AND q.waits = 1 AND (q.since < p.since OR (q.since = p.since AND q.id <= p.id))) AS INTEGER) AS place
  FROM party AS p JOIN event AS e ON e.id = p.event JOIN person AS w ON w.id = p.user LEFT JOIN member AS m ON m.grp = e.grp AND m.user = p.user;

CREATE VIEW seat_answer AS
  SELECT s.id, p.event, p.user, e.grp, e.host, s.answers, k.label
  FROM seat AS s JOIN party AS p ON p.id = s.party JOIN event AS e ON e.id = p.event LEFT JOIN mark AS k ON k.seat = s.id;

CREATE VIEW event_notice AS
  SELECT n.id, n.event, n.at, n.text, e.grp, e.host, CAST(coalesce(m.name, w.line) AS TEXT) AS name
  FROM notice AS n JOIN event AS e ON e.id = n.event JOIN person AS w ON w.id = n.user LEFT JOIN member AS m ON m.grp = e.grp AND m.user = n.user;

CREATE VIEW event_log AS
  SELECT l.id, l.event, l.at, l.who, l.what, e.grp, e.host FROM log AS l JOIN event AS e ON e.id = l.event;

CREATE VIEW member_trust AS SELECT m.id, m.grp, m.user, CAST(m.trusted OR m.role <> 'member' AS INTEGER) AS trusted FROM member AS m;
