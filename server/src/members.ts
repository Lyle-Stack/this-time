import {StatusCode} from "trailbase-wasm/http";

import {CONFIG} from "../../config.ts";
import {goneBefore} from "../../days.ts";
import {marksFor} from "../../rules.ts";

import {inOne, type Db} from "./db.ts";
import {isSame, LIVE, nameIn, needAdmin, needOwner, needStaff} from "./event.ts";
import {bytesOf} from "./events.ts";
import {id, list, maybe, No, parts, post, text, userOf, whole} from "./http.ts";
import {takeOut} from "./signups.ts";

const conflict = (why: string) => new No(StatusCode.CONFLICT, why);

/** Kinds of payment the group added itself */
export const labelsOf = (db: Db, grp: number) => JSON.parse(db.row<[string]>("SELECT labels FROM grp WHERE id = ?", grp)![0]) as string[];
/** Declined ones whose days are over count as gone, even before the hourly job comes by */
export const tidyRequests = (db: Db) => db.run("DELETE FROM request WHERE declined < ?", goneBefore(Date.now()));

export type Joining = "in" | "waiting" | "declined" | "blocked";
/** How far someone is on the way into a group; nothing for whoever has not tried yet */
export function joining(db: Db, grp: number, user: Uint8Array): {state?: Joining; declined?: number} {
  if (db.row("SELECT 1 FROM member WHERE grp = ? AND user = ?", grp, user)) return {state: "in"};
  if (db.row("SELECT 1 FROM black WHERE grp = ? AND user = ?", grp, user)) return {state: "blocked"};
  tidyRequests(db);
  const asked = db.row<[number | null]>("SELECT declined FROM request WHERE grp = ? AND user = ?", grp, user);
  if (!asked) return {};

  return asked[0] ? {state: "declined", declined: asked[0]} : {state: "waiting"};
}

const enter = (db: Db, grp: number, user: Uint8Array, name: string) => db.run("INSERT INTO member (grp, user, name, role, joined) VALUES (?, ?, ?, 'member', ?) ON CONFLICT (grp, user) DO NOTHING", grp, user, name, Date.now());

/** Any link of the group leads here. The words the page showed may be old, so it hears what really came of it. */
export function join(db: Db, grp: number, user: Uint8Array, name: string, words: string | null): Joining {
  const {state} = joining(db, grp, user);
  // Whoever asked waits for the answer, also when the group stopped asking in the meantime
  if (state) return state;
  if (!db.row("SELECT 1 FROM grp WHERE id = ? AND review = 1", grp)) {
    enter(db, grp, user, name);

    return "in";
  }
  db.run("INSERT INTO request (grp, user, name, note, sent) VALUES (?, ?, ?, ?, ?)", grp, user, name, words, Date.now());

  return "waiting";
}

/** Somebody of this group who is not the person asking, and whom they may do something with: the admin nobody, a helper only plain members */
function other(db: Db, grp: number, key: number, user: Uint8Array) {
  const {isAdmin} = needStaff(db, grp, user);
  const [who, role, name] = db.row<[Uint8Array, string, string]>("SELECT user, role, name FROM member WHERE id = ? AND grp = ?", key, grp) ?? [];
  if (!who) throw conflict("gone");
  if (isSame(who, user) || role === "admin" || (role === "helper" && !isAdmin)) throw new No(StatusCode.FORBIDDEN, "staff");

  return {who, role: role!, name: name!};
}

/** Whatever this person still has to do with the events of the group. Without a host an event is looked after by the admin and helpers. */
export function outOfEvents(db: Db, grp: number, who: Uint8Array, what: string, by?: string) {
  db.run("DELETE FROM event WHERE grp = ? AND host = ? AND proposed = 1", grp, who);
  const mine = db.rows<[number, number]>(`SELECT p.id, e.id FROM party AS p JOIN event AS e ON e.id = p.event WHERE e.grp = ? AND p.user = ? AND ${LIVE}`, grp, who);
  db.run(`UPDATE event AS e SET host = NULL WHERE e.grp = ? AND e.host = ? AND ${LIVE}`, grp, who);
  for (const [party, event] of mine) takeOut(db, event, party, what, by);
}

export const members = [
  /** Yes or no to someone who wants to come in; a no can still become a yes for some days */
  post("/app/admit", (req, body) => {
    const user = userOf(req);
    const key = id(body.id);
    inOne((db) => {
      tidyRequests(db);
      const [grp, who, name] = db.row<[number, Uint8Array, string]>("SELECT grp, user, name FROM request WHERE id = ?", key) ?? [];
      if (!grp) throw conflict("gone");
      needStaff(db, grp, user);
      if (body.yes === true) {
        enter(db, grp, who!, name!);
        db.run("DELETE FROM request WHERE id = ?", key);
      } else db.run("UPDATE request SET declined = ? WHERE id = ? AND declined IS NULL", Date.now(), key);
    });
  }),

  /** 加入白名單 and 移出白名單 */
  post("/app/trust", (req, body) => {
    const user = userOf(req);
    const grp = id(body.grp);
    inOne((db) => {
      needStaff(db, grp, user);
      if (!db.run("UPDATE member SET trusted = ? WHERE id = ? AND grp = ?", Number(body.on === true), id(body.member), grp)) throw conflict("gone");
    });
  }),
  /** 停止開團 and 恢復開團 */
  post("/app/nopost", (req, body) => {
    const user = userOf(req);
    const grp = id(body.grp);
    inOne((db) => {
      const {role} = other(db, grp, id(body.member), user);
      if (role !== "member") throw new No(StatusCode.FORBIDDEN, "staff");
      db.run("UPDATE member SET no_post = ? WHERE id = ?", Number(body.on === true), id(body.member));
    });
  }),
  /** 設為小幫手 and 取消小幫手 */
  post("/app/helper", (req, body) => {
    const user = userOf(req);
    const grp = id(body.grp);
    inOne((db) => {
      needAdmin(db, grp, user);
      other(db, grp, id(body.member), user);
      if (body.on === true) db.run("UPDATE member SET role = 'helper', no_post = 0 WHERE id = ?", id(body.member));
      // Whoever ran the group is no stranger to it
      else db.run("UPDATE member SET role = 'member', trusted = 1 WHERE id = ? AND role = 'helper'", id(body.member));
    });
  }),

  /** Out of the group, and with `black` for good */
  post("/app/expel", (req, body) => {
    const user = userOf(req);
    const grp = id(body.grp);
    inOne((db) => {
      const {who, name} = other(db, grp, id(body.member), user);
      outOfEvents(db, grp, who, `把「${name}」移出團體`, nameIn(db, grp, user));
      db.run("DELETE FROM member WHERE id = ?", id(body.member));
      if (body.black === true) db.run("INSERT INTO black (grp, user, name, at) VALUES (?, ?, ?, ?) ON CONFLICT (grp, user) DO NOTHING", grp, who, name, Date.now());
    });
  }),
  post("/app/unblack", (req, body) => {
    const user = userOf(req);
    const grp = id(body.grp);
    inOne((db) => {
      needStaff(db, grp, user);
      if (!db.run("DELETE FROM black WHERE id = ? AND grp = ?", id(body.id), grp)) throw conflict("gone");
    });
  }),

  /** 移交管理員 by the admin, who becomes a helper. The site owner puts another one in, and the old one, `from` as the page showed it, becomes a plain member. */
  post("/app/handover", (req, body) => {
    const user = userOf(req);
    const grp = id(body.grp);
    inOne((db) => {
      const [old, name] = db.row<[Uint8Array, string]>("SELECT user, name FROM member WHERE grp = ? AND role = 'admin'", grp) ?? [null];
      const isOwn = body.replace !== true;
      if (!isOwn) needOwner(db, user);
      else if (!isSame(old, user)) throw new No(StatusCode.FORBIDDEN, "staff");
      else needAdmin(db, grp, user);
      if (!db.row("SELECT 1 FROM member WHERE id = ? AND grp = ? AND role <> 'admin'", id(body.member), grp)) throw conflict("gone");
      if (!isOwn && body.from !== name) throw conflict("gone");
      // Never two at the same time
      db.run("UPDATE member SET role = ?, trusted = 1 WHERE grp = ? AND role = 'admin'", isOwn ? "helper" : "member", grp);
      db.run("UPDATE member SET role = 'admin', no_post = 0 WHERE id = ?", id(body.member));
    });
  }),

  /** Everything on the settings page at once. `was` is what the page showed when the changes began, so nobody overwrites what somebody else saved since without having seen it. */
  post("/app/settings", (req, body) => {
    const user = userOf(req);
    const grp = id(body.grp);
    const was = parts(body.was);
    const name = text(body.name, 20);
    const mark = String(body.mark);
    const posting = String(body.posting);
    const labels = list(body.labels, CONFIG.maxOwnPayLabels).map((l) => text(l, 10));
    const all = [...marksFor("each", labels), ...marksFor("free", [])];
    if (!/^[a-z]{1,20}$/.test(mark) || !["staff", "review", "free"].includes(posting) || new Set(all).size !== all.length) throw new No(StatusCode.BAD_REQUEST, "text");
    const own_max = whole(body.own_max, 1, CONFIG.maxLive);
    const hex = maybe(body.photo, 32);
    const photo = hex === null ? null : bytesOf(hex);
    inOne((db) => {
      needAdmin(db, grp, user);
      const [old] = db.rows<[string, string, string | null, number, string, number, string]>("SELECT name, mark, lower(hex(photo)), review, posting, own_max, labels FROM grp WHERE id = ?", grp);
      if ([was.name, was.mark, was.photo ?? "", Number(was.review === true), was.posting, was.own_max, JSON.stringify(was.labels)].some((v, i) => v !== (old[i] ?? ""))) throw conflict("changed");
      // A new picture of this person, or the one the group has already
      if (photo && !db.row("SELECT 1 FROM photo AS p WHERE p.id = ?1 AND (p.user = ?2 OR EXISTS (SELECT 1 FROM grp WHERE id = ?3 AND photo = p.id))", photo, user, grp)) throw conflict("photo");
      db.run("UPDATE grp SET name = ?, mark = ?, photo = ?, review = ?, posting = ?, own_max = ?, labels = ? WHERE id = ?", name, mark, photo, Number(body.review === true), posting, own_max, JSON.stringify(labels), grp);
    });
  }),

  /** The site owner closes a group for a while, and opens it again */
  post("/app/stop", (req, body) => {
    const user = userOf(req);
    inOne((db) => {
      needOwner(db, user);
      if (!db.run("UPDATE grp SET stopped = ? WHERE id = ?", body.on === true ? Date.now() : null, id(body.grp))) throw conflict("gone");
    });
  }),
];
