import assert from "node:assert/strict";
import {test} from "node:test";

import {CONFIG} from "../config.ts";
import {dayText, goneAt, goneBefore, timeText} from "../days.ts";

const at = (text: string) => Date.parse(`${text}+08:00`);

test("a no is gone in the morning of the day that the page names, whatever the hour it was said", () => {
  assert.equal(CONFIG.keepDeclinedDays, 7);
  for (const declined of [at("2026-12-24T00:00"), at("2026-12-24T07:59"), at("2026-12-24T21:05"), at("2026-12-24T23:59")]) {
    assert.equal(goneAt(declined), at("2026-12-31T00:00"));
    assert.ok(!(declined < goneBefore(at("2026-12-30T23:59"))));
    assert.ok(declined < goneBefore(at("2026-12-31T00:00")));
  }
});

test("days are written as people here say them", () => {
  const now = at("2026-12-26T01:00");
  assert.equal(dayText(at("2026-12-24T00:30"), now), "12/24 (四)");
  assert.equal(dayText(at("2027-01-02T12:00"), now), "2027/1/2 (六)");
  assert.match(timeText(at("2026-12-25T03:27")), /12\/25 \(五\) 03:27$/);
});
