import {StatusCode} from "trailbase-wasm/http";

import {marksFor} from "../../rules.ts";

import {inOne} from "./db.ts";
import {eventFor, fill, heads, isSame, letIn, nameIn, needLive, needRun, note} from "./event.ts";
import {id, list, No, post, text, userOf} from "./http.ts";
import {labelsOf} from "./members.ts";
import {takeOut} from "./signups.ts";

/** What the host, helpers and the admin do for others */
export const hosting = [
  /** Sets or takes away 已付款 or 已到, also after the event. Either says that this person is no stranger. */
  post("/app/mark", (req, body) => {
    const user = userOf(req);
    const seats = list(body.seats, 300).map(id);
    inOne((db) => {
      const found = eventFor(db, id(body.event), user);
      needRun(found);
      const {e} = found;
      const label = body.label === null ? null : text(body.label, 20);
      if (label !== null && !marksFor(e.fee, labelsOf(db, e.grp)).includes(label)) throw new No(StatusCode.BAD_REQUEST, "text");
      for (const seat of seats) {
        const who = db.row<[Uint8Array]>("SELECT p.user FROM seat AS s JOIN party AS p ON p.id = s.party WHERE s.id = ? AND p.event = ? AND p.waits = 0", seat, e.id)?.[0];
        if (!who) throw new No(StatusCode.CONFLICT, "gone");
        if (label === null) db.run("DELETE FROM mark WHERE seat = ?", seat);
        else {
          db.run("INSERT INTO mark (seat, label) VALUES (?1, ?2) ON CONFLICT (seat) DO UPDATE SET label = ?2", seat, label);
          // A host cannot vouch for themselves
          if (!isSame(who, user)) db.run("UPDATE member SET trusted = 1 WHERE grp = ? AND user = ?", e.grp, who);
        }
      }
    });
  }),

  /** Off the waitlist by hand: the first one near the start, or by a helper someone smaller while the first one does not fit */
  post("/app/letin", (req, body) => {
    const user = userOf(req);
    inOne((db) => {
      const found = eventFor(db, id(body.event), user);
      needRun(found);
      const {e, isHelper} = found;
      needLive(e);
      const queue = db.rows<[number, Uint8Array, number]>("SELECT p.id, p.user, (SELECT count(*) FROM seat WHERE party = p.id) FROM party AS p WHERE p.event = ? AND p.waits = 1 ORDER BY p.since, p.id", e.id);
      const at = queue.findIndex(([party]) => party === body.party);
      if (at < 0) throw new No(StatusCode.CONFLICT, "gone");
      const free = e.max - heads(db, e.id).joined;
      const [party, who, size] = queue[at];
      if (size > free) throw new No(StatusCode.CONFLICT, "taken");
      if (at > 0 && (!isHelper || queue[0][2] <= free)) throw new No(StatusCode.FORBIDDEN, "turn");
      letIn(db, party);
      note(db, e.id, nameIn(db, e.grp, user), `讓「${nameIn(db, e.grp, who)}」從候補補上`);
      fill(db, e.id);
    });
  }),

  /** Only this event; the person may sign up again */
  post("/app/remove", (req, body) => {
    const user = userOf(req);
    inOne((db) => {
      const found = eventFor(db, id(body.event), user);
      needRun(found);
      const {e} = found;
      needLive(e);
      const [who, waits] = db.row<[Uint8Array, number]>("SELECT user, waits FROM party WHERE id = ? AND event = ?", id(body.party), e.id) ?? [];
      if (!who) throw new No(StatusCode.CONFLICT, "gone");
      if (isSame(e.host, who)) throw new No(StatusCode.CONFLICT, "hosting");
      takeOut(db, e.id, id(body.party), `把「${nameIn(db, e.grp, who)}」移出${waits ? "候補" : "活動"}`, nameIn(db, e.grp, user));
    });
  }),

  /** 設為主揪, by a helper or the admin only: a host cannot push the work on somebody else */
  post("/app/host", (req, body) => {
    const user = userOf(req);
    inOne((db) => {
      const {e, isHelper} = eventFor(db, id(body.event), user);
      if (!isHelper) throw new No(StatusCode.FORBIDDEN, "staff");
      needLive(e);
      const who = db.row<[Uint8Array]>("SELECT p.user FROM party AS p JOIN member AS m ON m.user = p.user AND m.grp = ? WHERE p.id = ? AND p.event = ? AND p.waits = 0", e.grp, id(body.party), e.id)?.[0];
      if (!who) throw new No(StatusCode.CONFLICT, "gone");
      db.run("UPDATE event SET host = ? WHERE id = ?", who, e.id);
      note(db, e.id, nameIn(db, e.grp, user), `請「${nameIn(db, e.grp, who)}」當主揪`);
    });
  }),

  /** New, or with an id another text for an old one, signed by whoever wrote it. `was` is the text the page had. */
  post("/app/notice", (req, body) => {
    const user = userOf(req);
    const words = text(body.text, 200);
    inOne((db) => {
      const found = eventFor(db, id(body.event), user);
      needRun(found);
      const {e} = found;
      if (body.id === undefined) {
        needLive(e);
        db.run("INSERT INTO notice (event, user, at, text) VALUES (?, ?, ?, ?)", e.id, user, Date.now(), words);
      } else {
        const old = db.row<[string]>("SELECT text FROM notice WHERE id = ? AND event = ?", id(body.id), e.id)?.[0];
        if (old === undefined) throw new No(StatusCode.CONFLICT, "gone");
        if (old !== body.was) throw new No(StatusCode.CONFLICT, "changed");
        db.run("UPDATE notice SET text = ?, user = ? WHERE id = ?", words, user, id(body.id));
      }
      note(db, e.id, nameIn(db, e.grp, user), body.id === undefined ? "發了公告" : "改了公告");
    });
  }),
  post("/app/unnotice", (req, body) => {
    const user = userOf(req);
    inOne((db) => {
      const found = eventFor(db, id(body.event), user);
      needRun(found);
      if (db.run("DELETE FROM notice WHERE id = ? AND event = ?", id(body.id), found.e.id)) note(db, found.e.id, nameIn(db, found.e.grp, user), "刪除了公告");
    });
  }),
];
