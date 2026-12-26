-- What the admin of a group sets
ALTER TABLE grp ADD COLUMN photo BLOB REFERENCES photo(id) ON DELETE SET NULL;
-- 1: everyone new waits for a yes, whichever link they opened
ALTER TABLE grp ADD COLUMN review INTEGER NOT NULL DEFAULT 0;
-- Who may open events: the admin and helpers, everybody with a yes, or everybody
ALTER TABLE grp ADD COLUMN posting TEXT NOT NULL DEFAULT 'staff' CHECK (posting IN ('staff', 'review', 'free'));
-- Events one member may have at the same time
ALTER TABLE grp ADD COLUMN own_max INTEGER NOT NULL DEFAULT 3 CHECK (own_max BETWEEN 1 AND 300);
-- Kinds of payment the group added itself, a list of words
ALTER TABLE grp ADD COLUMN labels TEXT NOT NULL DEFAULT '[]';
-- Since when the site owner keeps it closed
ALTER TABLE grp ADD COLUMN stopped INTEGER;

-- 停止開團
ALTER TABLE member ADD COLUMN no_post INTEGER NOT NULL DEFAULT 0;

-- 1 while nobody said yes to it. Only the host, helpers and the admin know about it then.
ALTER TABLE event ADD COLUMN proposed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE event ADD COLUMN declined INTEGER;

-- Someone with a link of the group, waiting for a yes; a no stays readable for some days
CREATE TABLE request (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  grp      INTEGER NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  user     BLOB NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  name     TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 20),
  note     TEXT CHECK (length(note) BETWEEN 1 AND 50),
  sent     INTEGER NOT NULL,
  declined INTEGER,
  UNIQUE (grp, user)
) STRICT;

-- Never told to the person
CREATE TABLE black (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  grp  INTEGER NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  user BLOB NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  -- What they were called here
  name TEXT NOT NULL,
  at   INTEGER NOT NULL,
  UNIQUE (grp, user)
) STRICT;

-- The picture of a group belongs to no event either, and stays
DROP TRIGGER photo_unused;
CREATE TRIGGER photo_unused BEFORE INSERT ON photo
WHEN (SELECT count(*) FROM photo AS p WHERE p.user = NEW.user AND NOT EXISTS (SELECT 1 FROM event_photo WHERE photo = p.id) AND NOT EXISTS (SELECT 1 FROM grp WHERE photo = p.id)) >= 20
BEGIN SELECT RAISE(ABORT, 'too many pictures'); END;

-- Who may look into which group; every rule in config.textproto asks here. Nobody while a group is stopped, and the site owner without being a member.
CREATE VIEW may AS
  SELECT m.grp, m.user, m.role <> 'member' AS staff FROM member AS m JOIN grp AS g ON g.id = m.grp WHERE g.stopped IS NULL
  UNION ALL
  SELECT g.id, p.id, 1 FROM person AS p JOIN grp AS g WHERE p.owner = 1 AND g.stopped IS NULL;

-- What a page has to know about a group, the same for a member and for the site owner. Written out twice: Trailbase finds no types through a second view.
DROP VIEW my_group;
CREATE VIEW my_group AS
  SELECT m.id, m.grp, m.user, m.name, m.role, m.no_post, g.name AS grp_name, g.mark, g.review, g.posting, g.own_max, g.labels, g.stopped,
    CAST(CASE WHEN g.photo IS NULL THEN NULL ELSE lower(hex(g.photo)) END AS TEXT) AS photo,
    CAST((SELECT count(*) FROM event AS e WHERE e.grp = g.id AND e.proposed = 0 AND e.canceled IS NULL AND e.end_at > unixepoch() * 1000) AS INTEGER) AS live,
    CAST((SELECT count(*) FROM event AS e WHERE e.grp = g.id AND e.proposed = 1 AND e.declined IS NULL AND e.end_at > unixepoch() * 1000) AS INTEGER) AS pending
  FROM member AS m JOIN grp AS g ON g.id = m.grp;
CREATE VIEW owned_group AS
  SELECT g.id, g.name AS grp_name, g.mark, g.review, g.posting, g.own_max, g.labels, g.stopped,
    CAST(CASE WHEN g.photo IS NULL THEN NULL ELSE lower(hex(g.photo)) END AS TEXT) AS photo,
    CAST((SELECT count(*) FROM event AS e WHERE e.grp = g.id AND e.proposed = 0 AND e.canceled IS NULL AND e.end_at > unixepoch() * 1000) AS INTEGER) AS live,
    CAST((SELECT count(*) FROM event AS e WHERE e.grp = g.id AND e.proposed = 1 AND e.declined IS NULL AND e.end_at > unixepoch() * 1000) AS INTEGER) AS pending,
    CAST((SELECT count(*) FROM member WHERE grp = g.id) AS INTEGER) AS members, m.name AS admin_name, p.line AS admin_line, p.picture AS admin_picture
  FROM grp AS g JOIN member AS m ON m.grp = g.id AND m.role = 'admin' JOIN person AS p ON p.id = m.user;

DROP VIEW group_event;
CREATE VIEW group_event AS
  SELECT e.id, e.grp, e.code, e.host, e.title, e.day, e.last_day, e.hour, e.minute, e.end_hour, e.end_minute, e.start_at, e.end_at, e.canceled,
    e.place, e.map, e.meet, e.max, e.wait_max, e.min, e.fee, e.amount, e.fee_note, e.text, e.mates, e.leave_hours, e.confirm_hours, e.asks, e.fields,
    e.proposed, e.declined, e.created,
    CAST((SELECT count(*) FROM party AS p JOIN seat AS s ON s.party = p.id WHERE p.event = e.id AND p.waits = 0) AS INTEGER) AS joined,
    CAST((SELECT count(*) FROM party AS p JOIN seat AS s ON s.party = p.id WHERE p.event = e.id AND p.waits = 1) AS INTEGER) AS waiting,
    CAST((SELECT json_group_array(lower(hex(x.photo))) FROM (SELECT photo FROM event_photo WHERE event = e.id ORDER BY nr) AS x) AS TEXT) AS photos,
    CAST(coalesce(m.name, p.line) AS TEXT) AS host_name, p.line AS host_line, p.picture AS host_picture
  FROM event AS e LEFT JOIN person AS p ON p.id = e.host LEFT JOIN member AS m ON m.grp = e.grp AND m.user = e.host;

DROP VIEW group_party;
CREATE VIEW group_party AS
  SELECT p.id, p.event, p.user, p.waits, p.since, e.grp, e.proposed, e.host, CAST(coalesce(m.name, w.line) AS TEXT) AS name, w.line, w.picture,
    CAST((SELECT s.id FROM seat AS s WHERE s.party = p.id AND s.friend IS NULL) AS INTEGER) AS seat,
    CAST((SELECT json_group_array(json_object('id', x.id, 'name', x.friend)) FROM (SELECT id, friend FROM seat WHERE party = p.id AND friend IS NOT NULL ORDER BY id) AS x) AS TEXT) AS friends,
    -- 1 for whoever is next on the waitlist, 0 for who is in
    CAST(CASE WHEN p.waits = 0 THEN 0 ELSE (SELECT count(*) FROM party AS q WHERE q.event = p.event AND q.waits = 1 AND (q.since < p.since OR (q.since = p.since AND q.id <= p.id))) END AS INTEGER) AS place
  FROM party AS p JOIN event AS e ON e.id = p.event JOIN person AS w ON w.id = p.user LEFT JOIN member AS m ON m.grp = e.grp AND m.user = p.user;

-- The site owner writes without being a member, and is called by what they are
DROP VIEW event_notice;
CREATE VIEW event_notice AS
  SELECT n.id, n.event, n.at, n.text, e.grp, e.host, CAST(coalesce(m.name, CASE WHEN w.owner THEN '站長' ELSE w.line END) AS TEXT) AS name
  FROM notice AS n JOIN event AS e ON e.id = n.event JOIN person AS w ON w.id = n.user LEFT JOIN member AS m ON m.grp = e.grp AND m.user = n.user;

-- Only for the admin and helpers, so apart from what every member reads
DROP VIEW member_trust;
CREATE VIEW member_trust AS SELECT m.id, m.grp, m.user, CAST(m.trusted OR m.role <> 'member' AS INTEGER) AS trusted, m.no_post FROM member AS m;

CREATE VIEW join_request AS
  SELECT r.id, r.grp, r.user, r.name, r.note, r.sent, r.declined, p.line, p.picture FROM request AS r JOIN person AS p ON p.id = r.user;
CREATE VIEW black_list AS
  SELECT b.id, b.grp, b.user, b.name, b.at, p.line, p.picture FROM black AS b JOIN person AS p ON p.id = b.user;
