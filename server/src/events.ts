import {StatusCode} from "trailbase-wasm/http";
import {readFileSync} from "trailbase-wasm/fs";

import {CONFIG, LIFF_ID} from "../../config.ts";
import {DAY, dayStart, goneBefore} from "../../days.ts";
import {daysText, feeText, hasStarted, hoursText, mapLink, spanOf, type Ask, type Fee, type Times} from "../../rules.ts";

import {inOne, look, type Db} from "./db.ts";
import {COUNTS, eventFor, fill, heads, nameIn, needLive, needRun, newCode, note, standing} from "./event.ts";
import {file, get, id, list, maybe, No, parts, post, text, userOf, whole} from "./http.ts";
import {joining} from "./members.ts";

const conflict = (why: string) => new No(StatusCode.CONFLICT, why);
const bad = (why = "text") => new No(StatusCode.BAD_REQUEST, why);

/** What a host fills in, in the order of the table */
const COLUMNS = ["title", "day", "last_day", "hour", "minute", "end_hour", "end_minute", "place", "map", "meet", "max", "wait_max", "min", "fee", "amount", "fee_note", "text", "mates", "leave_hours", "confirm_hours", "asks", "fields"] as const;
type Form = Times & {title: string; place: string | null; map: string | null; meet: string | null; max: number; wait_max: number; min: number | null; fee: Fee; amount: number | null; fee_note: string | null; text: string | null; mates: number | null; leave_hours: number; confirm_hours: number; asks: string; fields: string};

const noRepeat = (names: string[]) => {if (new Set(names).size !== names.length) throw bad();};

function askOf(value: unknown): Ask {
  const a = parts(value);
  const base = {label: text(a.label, 12), required: a.required === true};
  if (a.type === "text") return {...base, type: "text"};
  if (a.type === "number") {
    const from = whole(a.from, 0, 998);

    return {...base, type: "number", from, to: whole(a.to, from + 1, 999)};
  }
  const tags = list(a.tags, 10).map((t) => text(t, 20));
  noRepeat(tags);
  if (a.type !== "tags" || tags.length < 2) throw bad();

  return {...base, type: "tags", tags};
}

const optional = (value: unknown, min: number, max: number) => (value === undefined || value === null ? null : whole(value, min, max));

/** Checks everything a page sent. The page says what is wrong in its own words before it sends anything. */
function formOf(body: Record<string, unknown>): Form {
  const day = whole(body.day, 0, 4e12);
  const last_day = optional(body.last_day, day + DAY, day + 366 * DAY);
  if (dayStart(day) !== day || (last_day !== null && dayStart(last_day) !== last_day)) throw bad();
  const hour = optional(body.hour, 0, 23);
  const end_hour = hour === null ? null : optional(body.end_hour, 0, 23);
  const times = {day, last_day, hour, minute: hour === null ? null : whole(body.minute, 0, 59), end_hour, end_minute: end_hour === null ? null : whole(body.end_minute, 0, 59)};
  const {start, end} = spanOf(times);
  if (end <= start) throw bad();
  const max = whole(body.max, 1, 300);
  const fee = body.fee as Fee;
  if (!["free", "each", "split", "later"].includes(fee)) throw bad();
  const place = maybe(body.place, 60);
  const link = place === null ? null : maybe(body.map, 300);
  const map = link === null ? null : mapLink(link);
  if (map === undefined) throw bad("map");
  const asks = list(body.asks, CONFIG.maxFields).map(askOf);
  const fields = list(body.fields, CONFIG.maxFields).map((f) => list(f, 2)).map(([label, value]) => [text(label, 12), text(value, 100)]);
  noRepeat(asks.map((a) => a.label));
  noRepeat(fields.map(([label]) => label));

  return {
    ...times, title: text(body.title, 40), place, map, meet: maybe(body.meet, 60),
    max, wait_max: whole(body.wait_max, 0, 100), min: optional(body.min, 1, max),
    fee, amount: fee === "each" ? whole(body.amount, 1, 999_999) : null, fee_note: fee === "each" || fee === "split" ? maybe(body.fee_note, 50) : null,
    text: maybe(body.text, 500), mates: optional(body.mates, 0, 100),
    leave_hours: whole(body.leave_hours, 0, CONFIG.maxHours), confirm_hours: whole(body.confirm_hours, 0, CONFIG.maxHours),
    asks: JSON.stringify(asks), fields: JSON.stringify(fields),
  };
}

export const bytesOf = (hex: unknown) => {
  if (typeof hex !== "string" || !/^[0-9a-f]{32}$/.test(hex)) throw bad("photo");

  return Uint8Array.from(hex.match(/../g)!, (b) => parseInt(b, 16));
};

/** The pictures of an event: new ones of this person, or ones that this group shows already */
function photosOf(db: Db, value: unknown, grp: number, user: Uint8Array) {
  const ids = list(value, CONFIG.photosPerEvent).map(bytesOf);
  for (const photo of ids) {
    if (!db.row("SELECT 1 FROM photo AS p WHERE p.id = ?1 AND (p.user = ?2 OR EXISTS (SELECT 1 FROM event_photo AS x JOIN event AS e ON e.id = x.event WHERE x.photo = p.id AND e.grp = ?3))", photo, user, grp)) throw conflict("photo");
  }

  return ids;
}
const picturesOf = (db: Db, event: number) => db.rows<[string]>("SELECT lower(hex(photo)) FROM event_photo WHERE event = ? ORDER BY nr", event).map(([hex]) => hex);
function hang(db: Db, event: number, photos: Uint8Array[]) {
  db.run("DELETE FROM event_photo WHERE event = ?", event);
  photos.forEach((photo, nr) => db.run("INSERT INTO event_photo (event, photo, nr) VALUES (?, ?, ?) ON CONFLICT DO NOTHING", event, photo, nr));
}

/** What changed, one line each, for the activity log */
function changes(old: Form, now: Form) {
  const said: string[] = [];
  const from = (what: string, a: string | number | null, b: string | number | null, none = "未定") => {if (a !== b) said.push(`把${what}從「${a ?? none}」改成「${b ?? none}」`);};
  const when = (f: Form) => `${daysText(f)} ${hoursText(f)}`;
  from("名稱", old.title, now.title);
  from("時間", when(old), when(now));
  from("地點", old.place, now.place);
  from("集合地點", old.meet, now.meet, "沒有");
  from("人數上限", old.max, now.max);
  from("候補名額", old.wait_max, now.wait_max);
  from("成團人數", old.min, now.min, "不設");
  from("費用", feeText(old), feeText(now));
  from("每人最多帶的朋友", old.mates, now.mates, "不限");
  from("退出期限", `${old.leave_hours} 小時`, `${now.leave_hours} 小時`);
  from("遞補確認", `${old.confirm_hours} 小時`, `${now.confirm_hours} 小時`);
  for (const [key, what] of [["map", "地圖連結"], ["fee_note", "費用備註"], ["text", "說明"], ["asks", "報名時要填的"], ["fields", "其他資料"]] as const) if (old[key] !== now[key]) said.push(`改了${what}`);

  return said;
}

/** What anybody with the address sees: no names, not even of the host */
const PUBLIC = ["code", "title", "day", "last_day", "hour", "minute", "end_hour", "end_minute", "start_at", "end_at", "canceled", "place", "map", "meet", "max", "wait_max", "min", "fee", "amount", "fee_note", "text", "fields", "joined", "waiting", "photos"] as const;
type Shown = Times & {code: string; title: string; start_at: number; end_at: number; place: string | null; meet: string | null};
function shown(db: Db, code = "") {
  const row = db.row<(string | number | null)[]>(`SELECT g.id, g.name, g.mark, lower(hex(g.photo)), g.review, g.stopped, ${PUBLIC.map((c) => `e.${c}`).join(", ")} FROM group_event AS e JOIN grp AS g ON g.id = e.grp WHERE e.code = ? AND e.proposed = 0`, code);
  if (!row) throw new No(StatusCode.NOT_FOUND, "event");
  const [grp, name, mark, photo, review, stopped, ...rest] = row;
  if (stopped) throw new No(StatusCode.FORBIDDEN, "stopped");

  return {group: {grp: Number(grp), name, mark, photo: photo || null, review}, event: Object.fromEntries(PUBLIC.map((c, i) => [c, rest[i]])) as unknown as Shown};
}

/** A line of such a file holds at most 75 bytes; the rest goes on after a space */
function fold(line: string) {
  let [done, now, size] = ["", "", 0];
  for (const c of line) {
    const more = new TextEncoder().encode(c).length;
    if (size + more > 74) [done, now, size] = [`${done}${now}\r\n `, "", 0];
    now += c;
    size += more;
  }

  return done + now;
}

/** One event as a file that every calendar reads */
function calendarFile(e: Shown, grp: unknown) {
  const stamp = (at: number) => new Date(at).toISOString().replace(/[-:]|\.\d+/g, "");
  const date = (at: number) => new Date(at + CONFIG.hoursFromUtc * 36e5).toISOString().slice(0, 10).replaceAll("-", "");
  const plain = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
  const last = e.last_day ?? e.day;
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//this-time//ZH", "BEGIN:VEVENT", `UID:${e.code}@this-time`, `DTSTAMP:${stamp(Date.now())}`,
    ...(e.hour === null ? [`DTSTART;VALUE=DATE:${date(e.day)}`, `DTEND;VALUE=DATE:${date(last + DAY)}`] : [`DTSTART:${stamp(e.start_at)}`, ...(e.end_hour !== null || e.last_day !== null ? [`DTEND:${stamp(Math.ceil(e.end_at / 1000) * 1000)}`] : [])]),
    `SUMMARY:${plain(e.title)}`, ...(e.place ? [`LOCATION:${plain(e.place)}`] : []),
    `DESCRIPTION:${plain([...(e.meet ? [`集合地點：${e.meet}`] : []), `https://liff.line.me/${LIFF_ID}/g/${grp}/e/${e.code}`].join("\n"))}`,
    "END:VEVENT", "END:VCALENDAR", "",
  ];

  return lines.map(fold).join("\r\n");
}

/** Gone are the ones declined some days ago, and the ones nobody decided about before they would have ended */
const tidyProposals = (db: Db, now = Date.now()) => db.run("DELETE FROM event WHERE proposed = 1 AND (declined < ? OR (declined IS NULL AND end_at < ?))", goneBefore(now), now);

/** Whenever an event came to its end, or was called off before */
const DONE = "min(coalesce(e.canceled, e.end_at), e.end_at)";
export function tidyEvents(db: Db, now = Date.now()) {
  db.run(`DELETE FROM event AS e WHERE ${DONE} < ?`, now - CONFIG.keepEndedDays * DAY);
  tidyProposals(db, now);
  db.run("DELETE FROM opened WHERE at < ?", now - DAY);
  // Also what was put here and never used
  db.run(`DELETE FROM photo AS p WHERE p.made < ? AND NOT EXISTS (SELECT 1 FROM event_photo AS x JOIN event AS e ON e.id = x.event WHERE x.photo = p.id AND ${DONE} >= ?) AND NOT EXISTS (SELECT 1 FROM grp WHERE photo = p.id)`, now - DAY, now - CONFIG.keepPhotoDays * DAY);
}

/** Room for so many more events in the group, and with `user` for that person too */
function needRoom(db: Db, grp: number, more: number, user?: Uint8Array) {
  if (db.row<[number]>(`SELECT count(*) FROM event AS e WHERE e.grp = ? AND ${COUNTS}`, grp)![0] + more > CONFIG.maxLive) throw conflict("live");
  if (user && db.row<[number]>(`SELECT count(*) >= (SELECT own_max FROM grp WHERE id = ?1) FROM event AS e WHERE e.grp = ?1 AND e.host = ?2 AND ${COUNTS}`, grp, user)![0]) throw conflict("each");
}

export const events = [
  /** One event, or the same one for some weeks in a row: all of them or none */
  post("/app/open", (req, body) => {
    const user = userOf(req);
    const grp = id(body.grp);
    let form = formOf(body);
    const key = text(body.key, 50);
    const weeks = form.last_day === null ? whole(body.weeks ?? 1, 1, CONFIG.maxLive) : 1;
    if (form.day < dayStart(Date.now()) || spanOf(form).end <= Date.now()) throw conflict("past");

    return inOne((db) => {
      // The answer got lost on the way, and the page asks again
      const done = db.row<[string]>("SELECT codes FROM opened WHERE key = ? AND user = ?", key, user);
      if (done) return {codes: JSON.parse(done[0]) as string[]};
      const {role, isStaff} = standing(db, grp, user);
      if (!role) throw new No(StatusCode.FORBIDDEN, "member");
      const [posting, no_post] = db.row<[string, number]>("SELECT g.posting, m.no_post FROM grp AS g JOIN member AS m ON m.grp = g.id WHERE g.id = ? AND m.user = ?", grp, user)!;
      if (!isStaff) {
        if (posting === "staff" || no_post || weeks > 1) throw new No(StatusCode.FORBIDDEN, "staff");
        // Extra fields belong to helpers and the admin
        form = {...form, asks: "[]", fields: "[]"};
      }
      // Whoever opens an event comes along as its host. Only a helper or the admin can open one for others: it has no host until they choose one.
      const comes = body.comes !== false;
      if (!comes && !isStaff) throw new No(StatusCode.FORBIDDEN, "staff");
      needRoom(db, grp, weeks, isStaff ? undefined : user);
      const isProposed = !isStaff && posting === "review";
      const photos = photosOf(db, body.photos, grp, user);
      const codes = Array.from({length: weeks}, (_, i) => {
        const one = {...form, day: form.day + i * 7 * DAY};
        const {start, end} = spanOf(one);
        const code = newCode();
        const now = Date.now();
        const [event] = db.row<[number]>(
          `INSERT INTO event (grp, code, host, created, proposed, start_at, end_at, ${COLUMNS.join(", ")}) VALUES (?, ?, ?, ?, ?, ?, ?, ${COLUMNS.map(() => "?").join(", ")}) RETURNING id`,
          grp, code, comes ? user : null, now, Number(isProposed), start, end, ...COLUMNS.map((c) => one[c]),
        )!;
        hang(db, event, photos);
        if (comes) {
          const [party] = db.row<[number]>("INSERT INTO party (event, user, waits, since) VALUES (?, ?, 0, ?) RETURNING id", event, user, now)!;
          db.run("INSERT INTO seat (party, answers) VALUES (?, '{}')", party);
        }
        note(db, event, nameIn(db, grp, user), isProposed ? "提案" : "開團");

        return code;
      });
      db.run("INSERT INTO opened (key, user, codes, at) VALUES (?, ?, ?, ?)", key, user, JSON.stringify(codes), Date.now());

      return {codes};
    });
  }),

  /** `was` is the event as the page had it when the typing began: nobody overwrites what somebody else changed since without having seen it */
  post("/app/edit", (req, body) => {
    const user = userOf(req);
    const form = formOf(body);

    return inOne((db) => {
      const found = eventFor(db, id(body.event), user, true);
      needRun(found);
      const {e, isHelper} = found;
      needLive(e);
      if (found.declined) throw conflict("declined");
      const was = parts(body.was);
      const wasForm = formOf(was);
      const row = db.row<(string | number | null)[]>(`SELECT ${COLUMNS.join(", ")} FROM event WHERE id = ?`, e.id)!;
      const old = Object.fromEntries(COLUMNS.map((c, i) => [c, row[i]])) as unknown as Form;
      if (COLUMNS.some((c) => wasForm[c] !== old[c]) || list(was.photos, CONFIG.photosPerEvent).join() !== picturesOf(db, e.id).join()) throw conflict("changed");
      // Extra fields belong to helpers and the admin
      const now = isHelper ? form : {...form, asks: old.asks, fields: old.fields};
      const {start, end} = spanOf(now);
      if (end <= Date.now() || (now.day !== old.day && now.day < dayStart(Date.now()))) throw conflict("past");
      const {joined, waiting} = heads(db, e.id);
      if (now.max < joined || now.wait_max < waiting) throw conflict("heads");
      // Such a party would wait for ever, and everybody behind it too
      const largest = db.row<[number | null]>("SELECT max(n) FROM (SELECT count(*) AS n FROM party AS p JOIN seat AS s ON s.party = p.id WHERE p.event = ? AND p.waits = 1 GROUP BY p.id)", e.id)![0] ?? 0;
      if (largest > now.max - Number(e.host !== null)) throw conflict("larger");
      // 已到 is no way to pay, and 現金 no way to come
      if ((now.fee === "free") !== (old.fee === "free") && db.row("SELECT 1 FROM mark AS k JOIN seat AS s ON s.id = k.seat JOIN party AS p ON p.id = s.party WHERE p.event = ?", e.id)) throw conflict("marked");
      const photos = photosOf(db, body.photos, e.grp, user);
      db.run(`UPDATE event SET start_at = ?, end_at = ?, ${COLUMNS.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`, start, end, ...COLUMNS.map((c) => now[c]), e.id);
      hang(db, e.id, photos);
      const who = nameIn(db, e.grp, user);
      for (const what of changes(old, now)) note(db, e.id, who, what);
      fill(db, e.id);
    });
  }),

  /** Yes or no to what a member proposed; a no can still become a yes for some days, when there is room by then */
  post("/app/review", (req, body) => {
    const user = userOf(req);
    inOne((db) => {
      tidyProposals(db);
      const {e, isHelper, isProposed, declined} = eventFor(db, id(body.event), user, true);
      if (!isHelper) throw new No(StatusCode.FORBIDDEN, "staff");
      if (!isProposed) throw conflict("gone");
      if (body.yes !== true) {
        db.run("UPDATE event SET declined = ? WHERE id = ? AND declined IS NULL", Date.now(), e.id);

        return;
      }
      needLive(e);
      if (declined) {
        const isMember = e.host !== null && !!db.row("SELECT 1 FROM member WHERE grp = ? AND user = ? AND role = 'member'", e.grp, e.host);
        needRoom(db, e.grp, 1, isMember ? e.host! : undefined);
      }
      db.run("UPDATE event SET proposed = 0, declined = NULL WHERE id = ?", e.id);
      note(db, e.id, nameIn(db, e.grp, user), "核准提案");
    });
  }),
  /** 撤回, by the person who proposed it */
  post("/app/unpropose", (req, body) => {
    const user = userOf(req);
    inOne((db) => {
      const {e, isHost, isProposed} = eventFor(db, id(body.event), user, true);
      if (!isProposed) throw conflict("gone");
      if (!isHost) throw new No(StatusCode.FORBIDDEN, "staff");
      db.run("DELETE FROM event WHERE id = ?", e.id);
    });
  }),

  /** Before the start; the reason becomes a notice */
  post("/app/cancel", (req, body) => {
    const user = userOf(req);
    const why = maybe(body.why, 200);
    inOne((db) => {
      const found = eventFor(db, id(body.event), user);
      needRun(found);
      const {e} = found;
      needLive(e);
      const now = Date.now();
      if (hasStarted(e, now)) throw conflict("started");
      db.run("UPDATE event SET canceled = ? WHERE id = ?", now, e.id);
      if (why) db.run("INSERT INTO notice (event, user, at, text) VALUES (?, ?, ?, ?)", e.id, user, now, why);
      note(db, e.id, nameIn(db, e.grp, user), "取消活動");
    });
  }),
  /** After the start: it is over now */
  post("/app/end", (req, body) => {
    const user = userOf(req);
    inOne((db) => {
      const found = eventFor(db, id(body.event), user);
      needRun(found);
      const {e} = found;
      needLive(e);
      const now = Date.now();
      if (!hasStarted(e, now - 1)) throw conflict("early");
      db.run("UPDATE event SET end_at = ? WHERE id = ?", now, e.id);
      note(db, e.id, nameIn(db, e.grp, user), "結束活動");
    });
  }),

  /** What the link of an event shows to someone who is not in the group, or not signed in */
  get("/app/event/{code}", (req) => inOne((db) => {
    const {group, event} = shown(db, req.getPathParam("code") ?? "");

    return {group: {...group, ...(req.user() && joining(db, group.grp, userOf(req)))}, event};
  })),
  get("/app/event/{code}/ics", (req) => {
    const {event, group} = inOne((db) => shown(db, req.getPathParam("code") ?? ""));

    return file("text/calendar; charset=utf-8", calendarFile(event, group.grp), "no-store").setHeader("content-disposition", 'inline; filename="event.ics"');
  }),
  get("/img/{name}", async (req) => {
    const hex = /^([0-9a-f]{32})\.jpg$/.exec(req.getPathParam("name") ?? "")?.[1];
    const stored = hex && (await look<[string]>("SELECT file ->> '$.id' FROM photo WHERE id = ?", bytesOf(hex)))[0]?.[0];
    if (!stored) throw new No(StatusCode.NOT_FOUND, "photo");

    // Not for longer: a picture that was taken away should be gone everywhere soon
    return file("image/jpeg", readFileSync(`/uploads/${stored}`), "public, max-age=86400");
  }),
];
