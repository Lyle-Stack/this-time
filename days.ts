import {CONFIG} from "./config.ts";

export const DAY = 864e5;
const OFFSET = CONFIG.hoursFromUtc * 36e5;
const dayOf = (at: number) => Math.floor((at + OFFSET) / DAY);
const startOf = (day: number) => day * DAY - OFFSET;
/** The first moment of the day this lies in */
export const dayStart = (at: number) => startOf(dayOf(at));
/** 2026-12-27, the way calendars write a day, and back */
export const isoOf = (at: number) => new Date(at + OFFSET).toISOString().slice(0, 10);
export const atOf = (iso: string) => Date.parse(`${iso}T00:00:00Z`) - OFFSET;

/** The morning a declined request is gone and the person can ask again */
export const goneAt = (declined: number) => startOf(dayOf(declined) + CONFIG.keepDeclinedDays);
/** Whatever was declined before this moment is gone now */
export const goneBefore = (now: number) => startOf(dayOf(now) - CONFIG.keepDeclinedDays + 1);

const WEEK = "日一二三四五六";
/** 12/24 (四), with the year when it is another one */
export function dayText(at: number, now = Date.now()) {
  const [d, near] = [new Date(at + OFFSET), new Date(now + OFFSET)];
  const year = d.getUTCFullYear();

  return `${year === near.getUTCFullYear() ? "" : `${year}/`}${d.getUTCMonth() + 1}/${d.getUTCDate()} (${WEEK[d.getUTCDay()]})`;
}
/** 12/24 (四) 20:12 */
export const timeText = (at: number) => `${dayText(at)} ${clockText(at)}`;
/** 20:12 */
export const clockText = (at: number) => new Date(at + OFFSET).toISOString().slice(11, 16);
