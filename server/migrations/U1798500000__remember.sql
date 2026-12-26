-- 停止開團 stays with a person who leaves the group and comes back
CREATE TABLE quiet (
  grp  INTEGER NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  user BLOB NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  PRIMARY KEY (grp, user)
) STRICT;
-- Not when the group or the person itself is deleted
CREATE TRIGGER quiet_out AFTER DELETE ON member
WHEN OLD.no_post = 1 AND EXISTS (SELECT 1 FROM grp WHERE id = OLD.grp) AND EXISTS (SELECT 1 FROM person WHERE id = OLD.user)
BEGIN INSERT OR IGNORE INTO quiet (grp, user) VALUES (OLD.grp, OLD.user); END;
CREATE TRIGGER quiet_in AFTER INSERT ON member
WHEN EXISTS (SELECT 1 FROM quiet WHERE grp = NEW.grp AND user = NEW.user)
BEGIN
  UPDATE member SET no_post = 1 WHERE id = NEW.id;
  DELETE FROM quiet WHERE grp = NEW.grp AND user = NEW.user;
END;
