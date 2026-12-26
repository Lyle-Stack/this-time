-- Trailbase lets everybody delete their own account, with no switch against it. The black list and whoever runs a group would go along.
CREATE TRIGGER user_stays BEFORE DELETE ON _user
WHEN EXISTS (SELECT 1 FROM person WHERE id = OLD.id)
BEGIN SELECT RAISE(ABORT, 'delete the person first'); END;

-- What a page already opened, so that pressing again after a lost answer opens nothing twice
CREATE TABLE opened (
  key   TEXT PRIMARY KEY NOT NULL CHECK (length(key) BETWEEN 10 AND 50),
  user  BLOB NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  codes TEXT NOT NULL,
  at    INTEGER NOT NULL
) STRICT;

-- Also not with pictures of events that are opened and called off again and again
DROP TRIGGER photo_unused;
CREATE INDEX photo_user ON photo (user, made);
CREATE TRIGGER photo_unused BEFORE INSERT ON photo
WHEN (SELECT count(*) FROM photo AS p WHERE p.user = NEW.user AND NOT EXISTS (SELECT 1 FROM event_photo WHERE photo = p.id) AND NOT EXISTS (SELECT 1 FROM grp WHERE photo = p.id)) >= 20
  OR (SELECT count(*) FROM photo WHERE user = NEW.user AND made > (unixepoch() - 86400) * 1000) >= 100
BEGIN SELECT RAISE(ABORT, 'too many pictures'); END;
