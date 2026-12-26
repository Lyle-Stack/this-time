import type {Ask, Fee, Times} from "../rules.ts";
import type {EventRow} from "./data.ts";

import {useState, useSyncExternalStore} from "react";

import {CONFIG} from "../config.ts";
import {DAY, dayStart} from "../days.ts";
import {mapLink, spanOf} from "../rules.ts";

import {photoUrl} from "./parts.tsx";

export interface Photo {
  key: number;
  src: string;
  /** Known once it is on the server */
  id?: string;
  state?: "busy" | "bad" | "failed";
}
/** What the form holds while someone fills it in; nothing is filled in for them that they could forget to change */
export interface Draft {
  photos: Photo[];
  title: string;
  day: number | null;
  lastDay: number | null;
  noTime: boolean;
  /** Hour and minute, "" until chosen */
  from: [string, string];
  to: [string, string];
  noPlace: boolean;
  place: string;
  map: string;
  meet: string;
  /** 我也參加: whoever opens it is its host. Off only for helpers and the admin. */
  comes: boolean;
  max: number | null;
  waitMax: number;
  min: number | null;
  fee?: Fee;
  amount: string;
  feeNote: string;
  text: string;
  mates: number | null;
  leaveHours: number;
  confirmHours: number;
  asks: Ask[];
  fields: [label: string, value: string][];
  /** How many weeks in a row; 1 is just this one */
  weeks: number;
}

export const EMPTY: Draft = {
  photos: [], title: "", day: null, lastDay: null, noTime: false, from: ["", ""], to: ["", ""], noPlace: false, place: "", map: "", meet: "",
  comes: true, max: null, waitMax: CONFIG.waitPlaces, min: null, amount: "", feeNote: "", text: "", mates: null, leaveHours: CONFIG.leaveHours, confirmHours: CONFIG.confirmHours, asks: [], fields: [], weeks: 1,
};

let nextKey = 0;
export const newKey = () => nextKey++;
export const weekDays = (d: Draft) => (d.day === null ? [] : Array.from({length: d.weeks}, (_, i) => d.day! + i * 7 * DAY));

/** An event as the form shows it: to change it, or to open the next one in the same place a week later, but never in the past */
export function draftOf(e: EventRow, again = false): Draft {
  let shift = 0;
  while (again && (!shift || e.day + shift < dayStart(Date.now()))) shift += 7 * DAY;
  const two = (h: number | null, m: number | null): [string, string] => (h === null ? ["", ""] : [String(h).padStart(2, "0"), String(m ?? 0).padStart(2, "0")]);

  return {
    photos: e.photos.map((id) => ({key: newKey(), id, src: photoUrl(id)})), title: e.title, day: e.day + shift, lastDay: e.last_day && e.last_day + shift, noTime: e.hour === null, from: two(e.hour, e.minute), to: two(e.end_hour, e.end_minute),
    noPlace: e.place === null, place: e.place ?? "", map: e.map ?? "", meet: e.meet ?? "", comes: e.host !== null, max: e.max, waitMax: e.wait_max, min: e.min,
    fee: e.fee, amount: e.amount ? String(e.amount) : "", feeNote: e.fee_note ?? "", text: e.text ?? "", mates: e.mates, leaveHours: e.leave_hours, confirmHours: e.confirm_hours, asks: e.asks, fields: e.fields, weeks: 1,
  };
}

const timesOf = (d: Draft): Times => {
  const [h, m] = d.noTime ? ["", ""] : d.from;
  const [eh, em] = d.noTime ? ["", ""] : d.to;

  return {day: d.day!, last_day: d.lastDay, hour: h ? Number(h) : null, minute: h ? Number(m) : null, end_hour: eh ? Number(eh) : null, end_minute: eh ? Number(em) : null};
};

/** The form as the server takes it */
export const bodyOf = (d: Draft) => ({
  ...timesOf(d), title: d.title, place: d.noPlace ? null : d.place, map: d.noPlace ? null : d.map, meet: d.meet, comes: d.comes, max: d.max, wait_max: d.waitMax, min: d.min, fee: d.fee, amount: d.amount ? Number(d.amount) : null, fee_note: d.feeNote,
  text: d.text, mates: d.mates, leave_hours: d.leaveHours, confirm_hours: d.confirmHours, asks: d.asks, fields: d.fields, photos: d.photos.map((p) => p.id), weeks: d.weeks,
});

export type Wrong = Partial<Record<"photos" | "title" | "day" | "from" | "to" | "place" | "map" | "max" | "waitMax" | "min" | "fee" | "amount" | "weeks", string>>;

/** What still has to be put right, in the words the person reads. `old` is the event that is being changed. */
export function check(d: Draft, now: number, live: number, old?: EventRow): Wrong {
  const w: Wrong = {};
  const isHalf = ([h, m]: [string, string]) => !h !== !m;
  const free = CONFIG.maxLive - live;

  if (d.photos.some((p) => p.state === "failed")) w.photos = "有照片沒傳成功，請移除再加一次";
  if (d.photos.some((p) => p.state === "bad")) w.photos = "請移除讀不出來的照片";
  if (d.photos.some((p) => p.state === "busy")) w.photos = "照片還在處理，請等一下";
  if (!d.title.trim()) w.title = "請填活動名稱";
  if (d.day === null) w.day = "請選日期";
  else if (d.day < dayStart(now) && d.day !== old?.day) w.day = "這天已經過了";
  if (!d.noTime) {
    if (!d.from[0] || !d.from[1]) w.from = "請選開始時間，或打開「時間未定」";
    if (isHalf(d.to)) w.to = "結束時間的時和分都要選";
    else if (d.to[0] && !w.from && !d.lastDay && d.to.join() <= d.from.join()) w.to = "結束要在開始之後。跨過半夜的話，日期請選兩天";
  }
  if (!w.day && !w.from && !w.to) {
    const {start, end} = spanOf(timesOf(d));
    if (end <= now) w[d.to[0] && !d.noTime ? "to" : "day"] = "這個時間已經過了";
    else if (!old && !d.noTime && start <= now) w.from = "這個時間已經過了";
  }
  if (!d.noPlace && !d.place.trim()) w.place = d.map ? "只有連結看不出是哪裡，請填地點名稱" : "請填地點名稱，或打開「地點未定」";
  if (!d.noPlace && d.map.trim() && !mapLink(d.map)) w.map = "這不是 Google 地圖的分享連結";
  if (!d.max) w.max = "請填人數上限";
  else if (old && d.max < old.joined) w.max = `已經有 ${old.joined} 人報名，不能少於 ${old.joined}`;
  if (old && d.waitMax < old.waiting) w.waitMax = `已經有 ${old.waiting} 人候補，不能少於 ${old.waiting}`;
  if (d.min && d.max && d.min > d.max) w.min = "不能比人數上限多";
  if (!d.fee) w.fee = "請選一種費用";
  if (d.fee === "each" && !(Number(d.amount) > 0)) w.amount = "請填金額";
  if (!old && d.weeks > free) w.weeks = free > 0 ? `這個團體只能再開 ${free} 個活動，請減少到 ${free} 場` : `這個團體已經有 ${CONFIG.maxLive} 個活動，不能再開`;

  return w;
}

interface Kept {
  first: Draft;
  now: Draft;
  /** The event as it was when the changes began; the server refuses them when somebody else changed it since */
  was?: EventRow;
  /** One for each form, so that sending it twice opens one event */
  id: string;
  /** Sent or given up; the page may still show it until it is gone */
  isDropped?: boolean;
}
/** Outside the page, so going back by accident loses nothing, and a picture that is still on its way finds its form */
const kept = new Map<string, Kept>();
const reading = new Set<() => void>();
const listen = (heard: () => void) => {
  reading.add(heard);

  return () => void reading.delete(heard);
};
/** Pictures shown from this phone take up memory until they are let go */
export const letGo = (...photos: Photo[]) => {for (const {src} of photos) if (src.startsWith("blob:")) URL.revokeObjectURL(src);};

/** `start` is the event that the form begins with, `isNew` when it opens another one like it */
export function useDraft(key: string, start?: EventRow, isNew = false) {
  const make = (e?: EventRow) => (e ? draftOf(e, isNew) : EMPTY);
  useState(() => {
    const old = kept.get(key);
    if (old && !old.isDropped && old.first !== old.now) return;
    const first = make(start);
    kept.set(key, {first, now: first, was: start, id: crypto.randomUUID()});
  });
  const {first, now, was, id} = useSyncExternalStore(listen, () => kept.get(key)!);
  const put = (to: Kept) => {
    kept.set(key, to);
    for (const heard of reading) heard();
  };

  return {
    draft: now, was, id,
    isChanged: first !== now,
    set: (patch: Partial<Draft> | ((d: Draft) => Partial<Draft>)) => {
      const old = kept.get(key)!;
      if (old.isDropped) return;
      put({...old, now: {...old.now, ...(typeof patch === "function" ? patch(old.now) : patch)}});
    },
    /** Somebody else changed the event: theirs everywhere, except where this person changed something */
    renew: (newest: EventRow) => {
      const old = kept.get(key)!;
      const theirs = make(newest);
      const own = Object.fromEntries((Object.keys(EMPTY) as (keyof Draft)[]).concat("fee").filter((k) => old.now[k] !== old.first[k]).map((k) => [k, old.now[k]]));
      put({...old, first: theirs, now: {...theirs, ...own}, was: newest});
    },
    drop: () => {
      const old = kept.get(key)!;
      kept.set(key, {...old, isDropped: true});
      setTimeout(() => letGo(...old.now.photos), 1000);
    },
  };
}
