import {readFileSync} from "trailbase-wasm/fs";
import {StatusCode} from "trailbase-wasm/http";

import {CONFIG} from "../../config.ts";
import {goneBefore} from "../../days.ts";
import {canLeave} from "../../rules.ts";
import {read} from "../../worker/ticket.ts";

import {inOne, type Db} from "./db.ts";
import {LIVE, needOwner, needStaff, newCode, standing} from "./event.ts";
import {get, id, maybe, No, post, text, userOf} from "./http.ts";
import {join, joining, outOfEvents} from "./members.ts";

/** start.sh puts them there */
const setting = (name: string) => new TextDecoder().decode(readFileSync(`/${name}`)).trim();

const isFull = (db: Db) => db.row<[number]>("SELECT count(*) FROM grp")![0] >= CONFIG.maxGroups;
/** Declined ones whose days are over count as gone, even before the job below comes by */
export const tidyApplications = (db: Db) => db.run("DELETE FROM application WHERE declined < ?", goneBefore(Date.now()));

const owners = () => setting("owners").split(/[\s,]+/).filter(Boolean);
/** Whoever was taken off the list, or put on it, without having signed in again */
export const lookAtOwners = (db: Db) => {
  const list = owners();

  return db.run(`UPDATE person SET owner = NOT owner WHERE owner <> (id IN (SELECT id FROM _user WHERE provider_user_id IN (${list.map(() => "?").join(", ")})))`, ...list);
};

export const groups = [
  /** After every sign-in: the name and picture as LINE has them now. Only the Worker can sign such a note. */
  post("/app/person", async (req, body) => {
    const user = userOf(req);
    const who = await read<{user: string; sub: string; name?: string; picture?: string}>("person", String(body.note), setting("secret"));
    if (!who || who.user !== req.user()!.id) throw new No(StatusCode.FORBIDDEN, "note");
    const isOwner = owners().includes(who.sub);
    inOne((db) => db.run(
      "INSERT INTO person (id, line, picture, owner) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (id) DO UPDATE SET line = ?2, picture = ?3, owner = ?4",
      user, who.name || "LINE 使用者", who.picture ?? null, Number(isOwner),
    ));
  }),

  /** What a link leads to, also for someone who has not signed in: the name and the picture, and for who has, whether they are in or waiting */
  get("/app/invite/{code}", (req) => inOne((db) => {
    const [grp, ...group] = db.row<[number, string, string, string, number, number | null]>("SELECT g.id, g.name, g.mark, lower(hex(g.photo)), g.review, g.stopped FROM invite AS i JOIN grp AS g ON g.id = i.grp WHERE i.code = ?", req.getPathParam("code") ?? "") ?? [];
    if (!grp) throw new No(StatusCode.NOT_FOUND, "link");
    const [name, mark, photo, review, stopped] = group;
    if (stopped) throw new No(StatusCode.FORBIDDEN, "stopped");

    return {grp, name, mark, photo: photo || null, review, ...(req.user() && joining(db, grp, userOf(req)))};
  })),

  post("/app/join", (req, body) => {
    const user = userOf(req);
    const name = text(body.name, 20);
    const words = maybe(body.note, 50);

    return inOne((db) => {
      const code = String(body.code);
      // The link of an event leads into its group too, until the event is over
      const grp = db.row<[number]>(`SELECT grp FROM invite WHERE code = ?1 UNION ALL SELECT grp FROM event AS e WHERE code = ?1 AND ${LIVE}`, code)?.[0];
      if (!grp) throw new No(StatusCode.NOT_FOUND, "link");
      if (db.row("SELECT 1 FROM grp WHERE id = ? AND stopped IS NOT NULL", grp)) throw new No(StatusCode.FORBIDDEN, "stopped");

      return {grp, state: join(db, grp, user, name, words)};
    });
  }),

  post("/app/rename", (req, body) => {
    const user = userOf(req);
    const name = text(body.name, 20);
    inOne((db) => {
      if (!standing(db, id(body.grp), user).role) throw new No(StatusCode.FORBIDDEN, "member");
      db.run("UPDATE member SET name = ? WHERE grp = ? AND user = ?", name, id(body.grp), user);
    });
  }),

  post("/app/leave", (req, body) => {
    const user = userOf(req);
    const grp = id(body.grp);
    inOne((db) => {
      const {role} = standing(db, grp, user);
      if (!role) throw new No(StatusCode.FORBIDDEN, "member");
      if (role === "admin") throw new No(StatusCode.CONFLICT, "admin");
      // An event is never left without a host or with a place nobody told the host about
      if (db.row(`SELECT 1 FROM event AS e WHERE grp = ? AND host = ? AND ${LIVE}`, grp, user)) throw new No(StatusCode.CONFLICT, "hosting");
      const mine = db.rows<[number, number]>(`SELECT e.start_at, e.leave_hours FROM party AS p JOIN event AS e ON e.id = p.event WHERE e.grp = ? AND p.user = ? AND p.waits = 0 AND ${LIVE}`, grp, user);
      if (mine.some(([start_at, leave_hours]) => !canLeave({start_at, leave_hours}, Date.now()))) throw new No(StatusCode.CONFLICT, "late");
      outOfEvents(db, grp, user, "退出團體");
      db.run("DELETE FROM member WHERE grp = ? AND user = ?", grp, user);
    });
  }),

  /** The old link stops working at once */
  post("/app/invite", (req, body) => {
    const user = userOf(req);
    const grp = id(body.grp);
    inOne((db) => {
      needStaff(db, grp, user);
      db.run("UPDATE invite SET code = ? WHERE grp = ?", newCode(), grp);
    });
  }),

  post("/app/apply", (req, body) => {
    const user = userOf(req);
    const [name, who, why] = [text(body.name, 20), text(body.who, 50), text(body.why, 100)];
    inOne((db) => {
      tidyApplications(db);
      if (isFull(db)) throw new No(StatusCode.CONFLICT, "full");
      if (db.row("SELECT 1 FROM application WHERE user = ?", user)) throw new No(StatusCode.CONFLICT, "twice");
      db.run("INSERT INTO application (user, name, who, why, sent) VALUES (?, ?, ?, ?, ?)", user, name, who, why, Date.now());
    });
  }),

  /** Who asks for a group, for the site owner */
  get("/app/owner/applications", (req) => {
    const user = userOf(req);

    return inOne((db) => {
      needOwner(db, user);
      tidyApplications(db);

      return {
        records: db.rows<[number, string, string, string, number, number | null, string, string | null]>(
          "SELECT a.id, a.name, a.who, a.why, a.sent, a.declined, p.line, p.picture FROM application AS a JOIN person AS p ON p.id = a.user ORDER BY a.sent LIMIT 500",
        ).map(([key, name, who, why, sent, declined, line, picture]) => ({id: key, name, who, why, sent, declined, by: {name: line, line, picture}})),
      };
    });
  }),

  /** Yes makes the group, its admin and its link at once; no can still become a yes for some days */
  post("/app/decide", (req, body) => {
    const user = userOf(req);
    const key = id(body.id);

    return inOne((db) => {
      needOwner(db, user);
      tidyApplications(db);
      const asked = db.row<[Uint8Array, string, string]>("SELECT a.user, a.name, p.line FROM application AS a JOIN person AS p ON p.id = a.user WHERE a.id = ?", key);
      if (!asked) throw new No(StatusCode.NOT_FOUND, "gone");
      if (body.yes !== true) {
        db.run("UPDATE application SET declined = ? WHERE id = ? AND declined IS NULL", Date.now(), key);

        return {};
      }
      if (isFull(db)) throw new No(StatusCode.CONFLICT, "full");
      const [by, name, line] = asked;
      const [grp] = db.row<[number]>("INSERT INTO grp (name, mark, created) VALUES (?, 'sparkles', ?) RETURNING id", name, Date.now())!;
      db.run("INSERT INTO member (grp, user, name, role, joined) VALUES (?, ?, ?, 'admin', ?)", grp, by, [...line].slice(0, 20).join(""), Date.now());
      db.run("INSERT INTO invite (grp, code) VALUES (?, ?)", grp, newCode());
      db.run("DELETE FROM application WHERE id = ?", key);

      return {grp};
    });
  }),
];
