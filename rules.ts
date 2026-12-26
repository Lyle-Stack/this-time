import {CONFIG} from "./config.ts";
import {DAY, dayText} from "./days.ts";

/** What the page shows and the server decides, worked out in one place. Every function takes the time, so a test can move the clock. */

/** What the host asks everyone who joins, also for each friend */
export type Ask = {label: string; required: boolean} & ({type: "text"} | {type: "number"; from: number; to: number} | {type: "tags"; tags: string[]});
/** Question to answer; an old answer stays when its question is gone, and nobody sees it */
export type Answers = Record<string, string>;
export type Fee = "free" | "each" | "split" | "later";
export const ANSWER_MAX = 20;

/** Days as their first moment; hours are null while 時間未定 */
export interface Times {day: number; last_day: number | null; hour: number | null; minute: number | null; end_hour: number | null; end_minute: number | null}

const HOUR = 36e5;
const at = (day: number, hour: number, minute: number | null) => day + hour * HOUR + (minute ?? 0) * 6e4;
/** Without a time an event takes whole days; without an end it lasts until its last day is over */
export function spanOf(t: Times) {
  const last = t.last_day ?? t.day;

  return {start: t.hour === null ? t.day : at(t.day, t.hour, t.minute), end: t.end_hour === null ? last + DAY - 1 : at(last, t.end_hour, t.end_minute)};
}

const pad = (n: number | null) => String(n ?? 0).padStart(2, "0");
/** 12/31 (四) – 2027/1/2 (六) */
export const daysText = (t: Pick<Times, "day" | "last_day">, now?: number) => (t.last_day === null ? dayText(t.day, now) : `${dayText(t.day, now)} – ${dayText(t.last_day, t.day)}`);
/** 19:30–21:30 */
export const hoursText = (t: Times) => (t.hour === null ? "時間未定" : `${pad(t.hour)}:${pad(t.minute)}${t.end_hour === null ? "" : `–${pad(t.end_hour)}:${pad(t.end_minute)}`}`);

export interface Clock {start_at: number; end_at: number; canceled: number | null; leave_hours: number; confirm_hours: number}
export const isOver = (e: Pick<Clock, "end_at" | "canceled">, now: number) => e.canceled !== null || e.end_at <= now;
/** Before the start it can be called off, after it only be ended */
export const hasStarted = (e: Pick<Clock, "start_at">, now: number) => e.start_at <= now;
/** Later than this only whoever runs the event takes someone out */
export const canLeave = (e: Pick<Clock, "start_at" | "leave_hours">, now: number) => now < e.start_at - e.leave_hours * HOUR;
/** Later than this someone has to say yes before a free place is given away */
export const fillsItself = (e: Pick<Clock, "start_at" | "confirm_hours">, now: number) => now < e.start_at - e.confirm_hours * HOUR;

/** Places for someone who comes new: a free one is kept for the people already waiting */
export const freeFor = (e: {max: number; joined: number; waiting: number}) => (e.waiting ? 0 : Math.max(0, e.max - e.joined));

/** How many parties at the front of the waitlist fit in. Nobody is split up, and nobody passes the one in front. */
export function movingUp(free: number, sizes: number[]) {
  let n = 0;
  while (n < sizes.length && sizes[n] <= free) free -= sizes[n++];

  return n;
}

/** The answer when this question takes it, "" for none, undefined when it does not fit */
export function fit(ask: Ask, value: unknown): string | undefined {
  const answer = typeof value === "string" ? value.trim() : "";
  if (!answer) return "";
  if (ask.type === "tags") return ask.tags.includes(answer) ? answer : undefined;
  if (ask.type === "number") return /^\d{1,3}$/.test(answer) && Number(answer) >= ask.from && Number(answer) <= ask.to ? answer : undefined;

  return [...answer].length <= ANSWER_MAX ? answer : undefined;
}

export const feeText = (e: {fee: Fee; amount: number | null}) => (e.fee === "each" ? `每人 ${String(e.amount ?? 0).replace(/\B(?=(\d{3})+$)/g, ",")} 元` : {free: "免費", split: "當天平分", later: "費用未定"}[e.fee]);

/** The marks that can be set: who came to a free event, or how someone paid. `own` are the ones the group added. */
export const marksFor = (fee: Fee, own: string[]): string[] => (fee === "free" ? ["已到"] : ["已付款", ...CONFIG.payLabels, ...own]);

/** Only Google Maps, as everybody in the group will open it. Its share button copies the name of the place along, so the link is looked for in the text. The server has no URL(), so this reads the letters: the name of the site has to end right there, and no dots may lead back out of /maps. */
const MAP = /^https:\/\/(maps\.app\.goo\.gl|maps\.google\.com(\.tw)?(?=\/maps([/?#]|$)|\/?(\?|$))|(www\.)?(google\.com(\.tw)?|goo\.gl)\/maps)(?=[/?#]|$)(?!.*[/\\](\.|%2e){1,2}([/\\?#]|$))/i;
export const mapLink = (text: string) => text.match(/https:\/\/[^\s]+/gi)?.find((part) => MAP.test(part));
