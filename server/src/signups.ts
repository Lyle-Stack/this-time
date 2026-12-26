import {StatusCode} from "trailbase-wasm/http";

import {CONFIG} from "../../config.ts";
import {canLeave, fit, freeFor, type Answers, type Ask} from "../../rules.ts";

import {inOne, type Db} from "./db.ts";
import {eventFor, fill, heads, isSame, needLive, note, type Event} from "./event.ts";
import {id, list, No, parts, post, text, userOf} from "./http.ts";

const conflict = (why: string) => new No(StatusCode.CONFLICT, why);

/** Only what the event asks for, and nothing that has to be there is missing */
function answersTo(asks: Ask[], value: unknown): string {
  const given = parts(value);
  const answers: Answers = {};
  for (const ask of asks) {
    const answer = fit(ask, given[ask.label]);
    if (answer === undefined || (!answer && ask.required)) throw new No(StatusCode.BAD_REQUEST, "answers");
    if (answer) answers[ask.label] = answer;
  }

  return JSON.stringify(answers);
}

interface Friend {id?: number; name: string; answers: string}
const friendsOf = (e: Event, value: unknown): Friend[] =>
  list(value, e.max).map(parts).map((f) => ({id: f.id === undefined ? undefined : id(f.id), name: text(f.name, 20), answers: answersTo(e.asks, f.answers)}));

/** For the next time; the ones brought longest ago are forgotten */
function remember(db: Db, grp: number, user: Uint8Array, mine: string, friends: Friend[]) {
  const now = Date.now();
  for (const [name, answers] of [["", mine], ...friends.map((f) => [f.name, f.answers])]) {
    // Another event asks other things, so what was known stays next to what is new
    db.run("INSERT INTO friend (grp, user, name, answers, used) VALUES (?, ?, ?, ?, ?) ON CONFLICT (grp, user, name) DO UPDATE SET answers = json_patch(answers, excluded.answers), used = excluded.used", grp, user, name, answers, now);
  }
  db.run("DELETE FROM friend WHERE grp = ?1 AND user = ?2 AND name <> '' AND id NOT IN (SELECT id FROM friend WHERE grp = ?1 AND user = ?2 AND name <> '' ORDER BY used DESC, id DESC LIMIT ?3)", grp, user, CONFIG.keepFriends);
}

const nameOf = (db: Db, party: number) =>
  db.row<[string]>("SELECT coalesce(m.name, w.line) FROM party AS p JOIN event AS e ON e.id = p.event JOIN person AS w ON w.id = p.user LEFT JOIN member AS m ON m.grp = e.grp AND m.user = p.user WHERE p.id = ?", party)![0];

/** One sign-up leaves as a whole. With `by`, someone else did it. */
export function takeOut(db: Db, event: number, party: number, what: string, by?: string) {
  note(db, event, by ?? nameOf(db, party), what);
  db.run("DELETE FROM party WHERE id = ?", party);
  fill(db, event);
}

export const signups = [
  /** Comes, or waits as a whole. `waits` is what the page promised: nobody lands on the waitlist without having read so. */
  post("/app/signup", (req, body) => {
    const user = userOf(req);

    return inOne((db) => {
      const {e, role} = eventFor(db, id(body.event), user);
      // The site owner looks after every group, and joins one like anybody else
      if (!role) throw new No(StatusCode.FORBIDDEN, "member");
      needLive(e);
      if (db.row("SELECT 1 FROM party WHERE event = ? AND user = ?", e.id, user)) throw conflict("already");
      const [mine, friends] = [answersTo(e.asks, body.answers), friendsOf(e, body.friends)];
      const size = 1 + friends.length;
      if (e.mates !== null && friends.length > e.mates) throw conflict("mates");
      // The host is always there, so a party this large would wait for ever
      if (size > e.max - Number(e.host !== null)) throw conflict("big");
      const now = heads(db, e.id);
      const waits = size > freeFor({...now, max: e.max});
      if (waits && now.waiting + size > e.wait_max) throw conflict("nowait");
      if (waits && body.waits !== true) throw conflict("taken");
      const [party] = db.row<[number]>("INSERT INTO party (event, user, waits, since) VALUES (?, ?, ?, ?) RETURNING id", e.id, user, Number(waits), Date.now())!;
      db.run("INSERT INTO seat (party, answers) VALUES (?, ?)", party, mine);
      for (const f of friends) db.run("INSERT INTO seat (party, friend, answers) VALUES (?, ?, ?)", party, f.name, f.answers);
      remember(db, e.grp, user, mine, friends);
      note(db, e.id, nameOf(db, party), `${waits ? "排候補" : "報名"}${friends.length ? `，帶 ${friends.length} 位朋友：${friends.map((f) => f.name).join("、")}` : ""}`);

      return {waits};
    });
  }),

  /** Other answers, other friends. More people only while there is room for them. */
  post("/app/change", (req, body) => {
    const user = userOf(req);
    inOne((db) => {
      const {e, isHost} = eventFor(db, id(body.event), user);
      needLive(e);
      const [party, waits] = db.row<[number, number]>("SELECT id, waits FROM party WHERE event = ? AND user = ?", e.id, user) ?? [];
      if (party === undefined) throw conflict("notin");
      if (!waits && !isHost && !canLeave(e, Date.now())) throw conflict("late");
      const [mine, friends] = [answersTo(e.asks, body.answers), friendsOf(e, body.friends)];
      const old = new Map(db.rows<[number, string]>("SELECT id, friend FROM seat WHERE party = ? AND friend IS NOT NULL", party));
      const more = friends.length - old.size;
      if (more > 0 && e.mates !== null && friends.length > e.mates) throw conflict("mates");
      if (more > 0 && more > freeFor({...heads(db, e.id), max: e.max})) throw conflict("taken");
      const kept = new Set(friends.flatMap((f) => (f.id === undefined ? [] : [f.id])));
      if (kept.size !== friends.filter((f) => f.id !== undefined).length || [...kept].some((key) => !old.has(key))) throw conflict("notin");

      const who = nameOf(db, party);
      db.run("UPDATE seat SET answers = ? WHERE party = ? AND friend IS NULL", mine, party);
      for (const [key, name] of old) {
        if (kept.has(key)) continue;
        db.run("DELETE FROM seat WHERE id = ?", key);
        note(db, e.id, who, `少帶一位朋友：${name}`);
      }
      for (const f of friends) {
        if (f.id === undefined) {
          db.run("INSERT INTO seat (party, friend, answers) VALUES (?, ?, ?)", party, f.name, f.answers);
          note(db, e.id, who, `多帶一位朋友：${f.name}`);
        } else {
          db.run("UPDATE seat SET friend = ?, answers = ? WHERE id = ?", f.name, f.answers, f.id);
          if (old.get(f.id) !== f.name) note(db, e.id, who, `把朋友「${old.get(f.id)}」改成「${f.name}」`);
        }
      }
      remember(db, e.grp, user, mine, friends);
      fill(db, e.id);
    });
  }),

  /** `waits` is what the page showed: whoever moved up meanwhile has to hear that first */
  post("/app/withdraw", (req, body) => {
    const user = userOf(req);
    inOne((db) => {
      const {e} = eventFor(db, id(body.event), user);
      needLive(e);
      const [party, waits] = db.row<[number, number]>("SELECT id, waits FROM party WHERE event = ? AND user = ?", e.id, user) ?? [];
      if (party === undefined) throw conflict("notin");
      if (isSame(e.host, user)) throw conflict("hosting");
      if (!waits && body.waits === true) throw conflict("movedup");
      if (!waits && !canLeave(e, Date.now())) throw conflict("late");
      takeOut(db, e.id, party, waits ? "不再候補" : "退出");
    });
  }),

  /** 不再記住 */
  post("/app/forget", (req, body) => {
    const user = userOf(req);
    const names = list(body.names, CONFIG.keepFriends).map((n) => text(n, 20));
    inOne((db) => {for (const name of names) db.run("DELETE FROM friend WHERE grp = ? AND user = ? AND name = ?", id(body.grp), user, name);});
  }),
];
