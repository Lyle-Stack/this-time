import {StatusCode} from "trailbase-wasm/http";

import {fillsItself, isOver, movingUp, type Ask, type Clock, type Fee} from "../../rules.ts";

import type {Db} from "./db.ts";
import {No} from "./http.ts";

/** Letters and numbers that nobody mixes up when reading them aloud */
const LETTERS = "23456789abcdefghjkmnpqrstuvwxyz";
/** Long enough that nobody finds a group or an event by trying */
export const newCode = () => Array.from({length: 12}, () => LETTERS[Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * LETTERS.length)]).join("");

/** An event that is not over, as isOver() in rules.ts says it, and that everybody in the group sees */
export const LIVE = "e.proposed = 0 AND e.canceled IS NULL AND e.end_at > unixepoch('subsec') * 1000";
/** The same with the ones still waiting for a yes: what the limits count */
export const COUNTS = "e.declined IS NULL AND e.canceled IS NULL AND e.end_at > unixepoch('subsec') * 1000";

export interface Standing {
  /** None for the site owner in a group they never joined */
  role?: "admin" | "helper" | "member";
  isStaff: boolean;
  /** The site owner may do what the admin of any group may */
  isAdmin: boolean;
}
/** What this person may do in a group, nothing for a stranger. Nobody does anything in one that is stopped. */
function look(db: Db, grp: number, user: Uint8Array): Standing | undefined {
  const [role, owner, stopped] = db.row<["admin" | "helper" | "member" | null, number, number | null]>(
    "SELECT m.role, p.owner, g.stopped FROM person AS p JOIN grp AS g ON g.id = ?1 LEFT JOIN member AS m ON m.grp = g.id AND m.user = p.id WHERE p.id = ?2", grp, user,
  ) ?? [null, 0, null];
  if (!role && !owner) return;
  if (stopped) throw new No(StatusCode.FORBIDDEN, "stopped");

  return {role: role ?? undefined, isStaff: !!owner || role !== "member", isAdmin: !!owner || role === "admin"};
}
export function standing(db: Db, grp: number, user: Uint8Array) {
  const found = look(db, grp, user);
  if (!found) throw new No(StatusCode.FORBIDDEN, "member");

  return found;
}

export function needStaff(db: Db, grp: number, user: Uint8Array) {
  const found = standing(db, grp, user);
  if (!found.isStaff) throw new No(StatusCode.FORBIDDEN, "staff");

  return found;
}
export function needAdmin(db: Db, grp: number, user: Uint8Array) {
  if (!standing(db, grp, user).isAdmin) throw new No(StatusCode.FORBIDDEN, "staff");
}

export function needOwner(db: Db, user: Uint8Array) {
  if (!db.row("SELECT 1 FROM person WHERE id = ? AND owner = 1", user)) throw new No(StatusCode.FORBIDDEN, "owner");
}

/** What people are called in this group; who has left it keeps the LINE name, and the site owner is no member */
export const nameIn = (db: Db, grp: number, user: Uint8Array) =>
  db.row<[string]>("SELECT coalesce(m.name, CASE WHEN p.owner THEN '站長' ELSE p.line END) FROM person AS p LEFT JOIN member AS m ON m.user = p.id AND m.grp = ? WHERE p.id = ?", grp, user)![0];

export interface Event extends Clock {id: number; grp: number; title: string; max: number; wait_max: number; mates: number | null; fee: Fee; asks: Ask[]; host: Uint8Array | null}

/** An event of a group this person may look into. `runs`: the host, a helper or the admin. One that waits for a yes is there for `proposal` only, and for those who may know about it. */
export function eventFor(db: Db, key: number, user: Uint8Array, proposal = false) {
  const row = db.row<[number, string, number, number, number | null, number, number, number, number, number | null, Fee, string, Uint8Array | null, number, number | null]>(
    "SELECT grp, title, start_at, end_at, canceled, leave_hours, confirm_hours, max, wait_max, mates, fee, asks, host, proposed, declined FROM event WHERE id = ?", key,
  );
  if (!row) throw new No(StatusCode.NOT_FOUND, "event");
  const [grp, title, start_at, end_at, canceled, leave_hours, confirm_hours, max, wait_max, mates, fee, asks, host, proposed, declined] = row;
  const found = look(db, grp, user);
  if (!found) throw new No(StatusCode.NOT_FOUND, "event");
  const {role, isStaff} = found;
  if (proposed && !(proposal && (isStaff || isSame(host, user)))) throw new No(StatusCode.NOT_FOUND, "event");
  const e: Event = {id: key, grp, title, start_at, end_at, canceled, leave_hours, confirm_hours, max, wait_max, mates, fee, asks: JSON.parse(asks) as Ask[], host};
  const isHost = isSame(host, user);

  return {e, role, isHelper: isStaff, isHost, runs: isHost || isStaff, isProposed: !!proposed, declined};
}

export const isSame = (a: Uint8Array | null, b: Uint8Array) => a !== null && a.length === b.length && a.every((x, i) => x === b[i]);

export function needRun(found: {runs: boolean}) {
  if (!found.runs) throw new No(StatusCode.FORBIDDEN, "staff");
}
export function needLive(e: Event) {
  if (isOver(e, Date.now())) throw new No(StatusCode.CONFLICT, "over");
}

export function heads(db: Db, event: number) {
  const count = (waits: number) => db.row<[number]>("SELECT count(*) FROM party AS p JOIN seat AS s ON s.party = p.id WHERE p.event = ? AND p.waits = ?", event, waits)![0];

  return {joined: count(0), waiting: count(1)};
}

/** For whoever runs the event; the words are ready to read */
export const note = (db: Db, event: number, who: string, what: string) => db.run("INSERT INTO log (event, at, who, what) VALUES (?, ?, ?, ?)", event, Date.now(), who, what);

/** Off the waitlist, to the end of the list of who comes */
export const letIn = (db: Db, party: number) => db.run("UPDATE party SET waits = 0, since = ? WHERE id = ?", Date.now(), party);

/** Gives free places to the front of the waitlist. Runs after every change that can free one. */
export function fill(db: Db, key: number) {
  const [max, start_at, end_at, canceled, confirm_hours] = db.row<[number, number, number, number | null, number]>("SELECT max, start_at, end_at, canceled, confirm_hours FROM event WHERE id = ?", key)!;
  const now = Date.now();
  if (isOver({end_at, canceled}, now) || !fillsItself({start_at, confirm_hours}, now)) return;
  const queue = db.rows<[number, string, number]>(
    `SELECT p.id, coalesce(m.name, w.line), (SELECT count(*) FROM seat WHERE party = p.id)
     FROM party AS p JOIN event AS e ON e.id = p.event JOIN person AS w ON w.id = p.user LEFT JOIN member AS m ON m.grp = e.grp AND m.user = p.user
     WHERE p.event = ? AND p.waits = 1 ORDER BY p.since, p.id`, key,
  );
  if (!queue.length) return;
  for (const [party, name] of queue.slice(0, movingUp(max - heads(db, key).joined, queue.map(([, , size]) => size)))) {
    letIn(db, party);
    note(db, key, name, "從候補遞補進來");
  }
}
