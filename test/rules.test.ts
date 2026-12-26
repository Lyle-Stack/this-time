import assert from "node:assert/strict";
import {test} from "node:test";

import {atOf, DAY, dayStart, isoOf} from "../days.ts";
import {canLeave, daysText, fillsItself, fit, freeFor, hasStarted, hoursText, isOver, mapLink, movingUp, spanOf, type Ask} from "../rules.ts";

const at = (text: string) => Date.parse(`${text}+08:00`);
const none = {last_day: null, hour: null, minute: null, end_hour: null, end_minute: null};
const day = atOf("2026-12-27");

test("days are counted by the clock in Taipei", () => {
  assert.equal(day, at("2026-12-27T00:00:00"));
  assert.equal(isoOf(at("2026-12-27T00:00:00")), "2026-12-27");
  assert.equal(isoOf(at("2026-12-26T23:59:59")), "2026-12-26");
  assert.equal(dayStart(at("2026-12-27T07:30:00")), day);
});

test("an event without times takes its whole days", () => {
  assert.deepEqual(spanOf({day, ...none}), {start: day, end: at("2026-12-28T00:00:00") - 1});
  assert.deepEqual(spanOf({day, ...none, last_day: day + 2 * DAY}).end, at("2026-12-30T00:00:00") - 1);
  assert.deepEqual(spanOf({day, ...none, hour: 19, minute: 30}), {start: at("2026-12-27T19:30:00"), end: at("2026-12-28T00:00:00") - 1});
  assert.deepEqual(spanOf({day, last_day: day + DAY, hour: 22, minute: 0, end_hour: 2, end_minute: 5}), {start: at("2026-12-27T22:00:00"), end: at("2026-12-28T02:05:00")});
});

test("what is still possible depends on the hours before the start", () => {
  const e = {start_at: at("2026-12-27T19:30:00"), end_at: at("2026-12-27T21:30:00"), canceled: null, leave_hours: 3, confirm_hours: 0};
  assert.equal(canLeave(e, at("2026-12-27T16:29:59")), true);
  assert.equal(canLeave(e, at("2026-12-27T16:30:00")), false);
  assert.equal(fillsItself(e, at("2026-12-27T19:29:59")), true, "0 hours: by itself until the start");
  assert.equal(fillsItself(e, at("2026-12-27T19:30:00")), false);
  assert.equal(hasStarted(e, e.start_at - 1), false);
  assert.equal(hasStarted(e, e.start_at), true);
  assert.equal(isOver(e, e.end_at - 1), false);
  assert.equal(isOver(e, e.end_at), true);
  assert.equal(isOver({...e, canceled: 1}, e.start_at), true);
});

test("a free place is kept for the people already waiting, and nobody passes the first one", () => {
  assert.equal(freeFor({max: 8, joined: 6, waiting: 0}), 2);
  assert.equal(freeFor({max: 8, joined: 6, waiting: 1}), 0);
  assert.equal(freeFor({max: 8, joined: 9, waiting: 0}), 0);
  assert.equal(movingUp(3, [1, 2, 1]), 2);
  assert.equal(movingUp(1, [2, 1]), 0);
  assert.equal(movingUp(0, [1]), 0);
  assert.equal(movingUp(9, []), 0);
});

test("an answer has to be one that the question takes", () => {
  const [tags, number, text]: Ask[] = [{label: "飲料", required: true, type: "tags", tags: ["不用", "無糖茶"]}, {label: "程度", required: true, type: "number", from: 1, to: 10}, {label: "想說的話", required: false, type: "text"}];
  assert.deepEqual([fit(tags, "無糖茶"), fit(tags, "咖啡"), fit(tags, undefined)], ["無糖茶", undefined, ""]);
  assert.deepEqual([fit(number, "10"), fit(number, "11"), fit(number, "0"), fit(number, "1.5"), fit(number, 3)], ["10", undefined, undefined, undefined, ""]);
  assert.deepEqual([fit(text, " 會晚到 "), fit(text, "字".repeat(21))], ["會晚到", undefined]);
});

test("only a link to Google Maps is a place", () => {
  assert.equal(mapLink("河岸國中體育館\nhttps://maps.app.goo.gl/8f3k2"), "https://maps.app.goo.gl/8f3k2");
  assert.equal(mapLink("https://www.google.com/maps/place/x"), "https://www.google.com/maps/place/x");
  for (const good of ["https://maps.google.com/?q=24.1,120.6", "https://maps.google.com?q=x", "https://maps.google.com/maps?cid=1", "https://maps.google.com.tw/maps/place/x"]) assert.equal(mapLink(good), good);
  for (const bad of ["javascript:alert(1)", "http://maps.app.goo.gl/x", "https://maps.app.goo.gl.example.com/x", "https://www.google.com/url?q=x", "https://maps.google.com/url?q=x", "https://maps.google.com/mapsx", "https://maps.app.goo.gl@example.com/", "https://maps.app.goo.gl:x@example.com/", "https://maps.app.goo.gl\\@example.com", "https://www.google.com/maps/../url?q=x", "https://www.google.com/maps/%2E%2e/url?q=x", "https://www.google.com/mapsx", "體育館"]) assert.equal(mapLink(bad), undefined, bad);
});

test("times are written short", () => {
  assert.equal(daysText({day, last_day: atOf("2027-01-02")}, day), "12/27 (日) – 2027/1/2 (六)");
  assert.equal(hoursText({day, ...none}), "時間未定");
  assert.equal(hoursText({day, ...none, hour: 9, minute: 5, end_hour: 11, end_minute: 0}), "09:05–11:00");
});
