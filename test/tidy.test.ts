import assert from "node:assert/strict";
import {before, test} from "node:test";

import {CONFIG} from "../config.ts";
import {DAY} from "../days.ts";

import {as, boss, eventsOf, makeGroup, open, why} from "./site.ts";

let at: Awaited<ReturnType<typeof boss>>;
const one = async (sql: string) => (await at.sql(sql))[0]?.[0];
/** The admin page answers with {Integer: 1} or {Text: "x"} */
const plain = (v: unknown) => (v !== null && typeof v === "object" ? Object.values(v)[0] : v);
const count = async (sql: string) => Number(plain(await one(`SELECT count(*) FROM ${sql}`)));
before(async () => {at = await boss();});

test("whoever is taken off the list of site owners stops being one within the hour, and the other way round", async () => {
  const [owner, ann] = [await as("owner"), await as("t-Ann9")];
  const [{id: me}] = await ann.list("me");
  assert.equal(await count("person WHERE owner = 1"), 1);
  // As if the setting had been changed since both signed in
  await at.sql("UPDATE person SET owner = NOT owner WHERE line = 'Ann9' OR owner = 1");
  assert.equal((await ann.read("/app/owner/applications")).status, 200);
  assert.equal((await owner.read("/app/owner/applications")).status, 403);
  await at.tidy();
  assert.equal((await ann.read("/app/owner/applications")).status, 403);
  assert.equal((await owner.read("/app/owner/applications")).status, 200);
  assert.equal((await ann.list("me"))[0].id, me);
});

test("what is over for long enough goes by itself, and nothing else", async () => {
  const {grp} = await makeGroup("t-Boss9", "整理測試");
  const host = await as("t-Boss9");
  for (const title of ["很久以前", "剛過期", "還在"]) await open(host, grp, {title}, 48);
  const old = (title: string, days: number) => at.sql(`UPDATE event SET start_at = start_at - ${days * DAY}, end_at = end_at - ${days * DAY} WHERE title = '${title}' AND grp = ${grp}`);
  await old("很久以前", CONFIG.keepEndedDays + 4);
  await old("剛過期", CONFIG.keepEndedDays);
  await at.sql("UPDATE opened SET at = at - 90000000");
  const {data} = await (await as("t-Asks9")).send("apply", {name: "申請", who: "x", why: "x"});
  assert.ok(!data.error);
  await at.sql(`UPDATE application SET declined = ${Date.now() - (CONFIG.keepDeclinedDays + 2) * DAY} WHERE name = '申請'`);
  await at.tidy();
  assert.deepEqual((await eventsOf(host, grp)).map((e) => e.title).sort(), ["剛過期", "還在"].sort());
  assert.equal(await count("opened"), 0);
  assert.equal(await count("application WHERE name = '申請'"), 0);
  assert.equal(await count("party AS p WHERE NOT EXISTS (SELECT 1 FROM event WHERE id = p.event)"), 0);
  assert.equal(await why(host.send("leave", {grp})), "admin", "the group is as it was");
});
