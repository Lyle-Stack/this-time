import assert from "node:assert/strict";
import {before, test} from "node:test";

import {DAY} from "../days.ts";
import type {Name} from "../dev/people.ts";

import {as, eventsOf, form, friends, get, JPEG, lists, makeGroup, open, put, SITE, TRAIL, wasEvent, why} from "./site.ts";

type Person = Awaited<ReturnType<typeof as>>;
let grp: number;
let code: string;
let [boss, ann, bob]: Person[] = [];
const other = {} as {grp: number; code: string; boss: Person};
const join = async (who: Name, at = code) => {
  const person = await as(who);
  assert.equal((await person.send("join", {code: at, name: who.slice(2)})).status, 200);

  return person;
};

before(async () => {
  ({grp, code} = await makeGroup("t-Boss", "活動測試"));
  Object.assign(other, await makeGroup("t-Else", "別的團"));
  [boss, other.boss] = [await as("t-Boss"), await as("t-Else")];
  [ann, bob] = [await join("t-Ann"), await join("t-Bob")];
});

test("a helper opens an event, comes along, and everybody in the group sees it", async () => {
  const e = await open(boss, grp, {title: " 週日羽球團 ", max: 8, asks: [{label: "飲料", type: "tags", required: true, tags: ["不用", "水"]}], fields: [["用球", "RSL 4 號"]]}, 48, 50);
  assert.deepEqual([e.title, e.joined, e.waiting, e.host_name, e.canceled], ["週日羽球團", 1, 0, "Boss", null]);
  assert.match(e.code, /^[2-9a-z]{12}$/);
  assert.equal((await eventsOf(ann, grp)).length, 1);
  assert.deepEqual((await lists(ann, e.id)).in, ["Boss"]);
  assert.equal((await ann.list("my_groups"))[0].live, 1);
});

test("a plain member, another group and nobody cannot open one", async () => {
  assert.equal(await why(ann.send("open", {grp, ...form()})), "staff");
  assert.equal(await why(other.boss.send("open", {grp, ...form()})), "member");
  assert.equal(await why((await as(undefined)).send("open", {grp, ...form()})), "login");
});

test("what makes no sense is refused", async () => {
  const day = form().day;
  for (const bad of [
    {title: " "}, {title: "字".repeat(41)}, {day: day + 1}, {day: null}, {last_day: day}, {hour: 24, minute: 0}, {hour: 20, minute: 0, end_hour: 19, end_minute: 0}, {hour: 20, minute: null}, {max: 0}, {max: 301}, {max: 2.5}, {min: 5}, {wait_max: -1},
    {fee: "gold"}, {fee: "each", amount: null}, {leave_hours: 169}, {confirm_hours: -1}, {map: "https://example.com"}, {place: "字".repeat(61)}, {weeks: 0}, {photos: ["x"]}, {photos: ["0".repeat(32)]},
    {asks: [{label: "x", type: "tags", tags: ["一個"]}]}, {asks: [{label: "x", type: "number", from: 5, to: 5}]}, {asks: [{label: "x", type: "text"}, {label: "x", type: "text"}]}, {asks: Array.from({length: 6}, (_, i) => ({label: `${i}`, type: "text"}))}, {fields: [["x", ""]]},
  ]) assert.match(await why(boss.send("open", {grp, ...form(bad)})), /^(text|map|photo)$/, JSON.stringify(bad));
  assert.equal(await why(boss.send("open", {grp, ...form({day: day - 11 * DAY})})), "past");
  assert.equal((await eventsOf(boss, grp)).length, 1);
});

test("weekly events come all together or not at all, at most 30 that are not over", async () => {
  assert.equal(await why(boss.send("open", {grp, ...form(), weeks: 30})), "live");
  const {data} = await boss.send("open", {grp, ...form({title: "每週"}), weeks: 29});
  assert.equal(data.codes.length, 29);
  const week = (await eventsOf(boss, grp)).filter((e) => e.title === "每週");
  assert.deepEqual([...new Set(week.slice(1).map((e, i) => e.day - week[i].day))], [7 * DAY]);
  assert.equal(await why(boss.send("open", {grp, ...form()})), "live");
  for (const e of week) assert.equal(await why(boss.send("cancel", {event: e.id})), "ok");
  const {link, fee, asks} = {link: "https://maps.app.goo.gl/8f3k2?g_st=il", fee: "each", asks: [{label: "話", type: "text"}, {label: "程度", type: "number", from: 1, to: 10, required: true}]};
  const again = await open(boss, grp, {title: "又有空了", map: `體育館 ${link}`, fee, amount: 1200, fee_note: "含場地", meet: "出口", text: "一\n二", min: 2, mates: 0, asks});
  assert.deepEqual([again.map, again.amount, again.fee_note, again.meet, again.text, again.min, again.mates], [link, 1200, "含場地", "出口", "一\n二", 2, 0]);
  assert.equal(await why(boss.send("edit", {event: again.id, ...form({title: "又有空了", fee, amount: 1500})})), "ok");
  assert.match((await boss.list(`logs?filter[event]=${again.id}`)).map((l) => l.what).join(), /每人 1,200 元」改成「每人 1,500 元/);
});

test("only whoever runs it changes, cancels or ends an event", async () => {
  const e = await open(boss, grp, {title: "舊名字"}, 48);
  const change = form({title: "新名字", max: 6}, 72);
  for (const who of [ann, other.boss]) for (const [path, body] of [["edit", change], ["cancel", {}], ["end", {}], ["notice", {text: "x"}]] as const) assert.match(await why(who.send(path, {event: e.id, ...body})), /^(staff|event)$/, path);
  assert.equal(await why(boss.send("edit", {event: e.id, ...change})), "ok");
  const now = (await eventsOf(ann, grp)).find((x) => x.id === e.id);
  assert.deepEqual([now.title, now.max, now.code], ["新名字", 6, e.code]);
  assert.ok(now.start_at > e.start_at);
  assert.deepEqual((await boss.list(`logs?filter[event]=${e.id}&order=id`)).map((l) => l.what.split("從")[0]), ["開團", "把名稱", "把時間", "把人數上限"]);
  assert.equal(await why(boss.send("end", {event: e.id})), "early");
  assert.equal(await why(boss.send("cancel", {event: e.id, why: "場地被收回"})), "ok");
  assert.equal(await why(boss.send("cancel", {event: e.id})), "over");
  assert.equal(await why(boss.send("edit", {event: e.id, ...change})), "over");
  assert.equal(await why(ann.send("signup", {event: e.id, answers: {}, friends: []})), "over");
});

test("an event that has started is ended, not called off", async () => {
  const e = await open(boss, grp, {}, 0, 2);
  assert.equal(await why(boss.send("cancel", {event: e.id})), "started");
  assert.equal(await why(ann.send("signup", {event: e.id, answers: {}, friends: []})), "ok", "people may still come");
  assert.equal(await why(boss.send("end", {event: e.id})), "ok");
  assert.equal(await why(bob.send("signup", {event: e.id, answers: {}, friends: []})), "over");
  assert.ok((await eventsOf(ann, grp)).find((x) => x.id === e.id).end_at <= Date.now());
});

test("there is always room for who is in already", async () => {
  const e = await open(boss, grp, {max: 3}, 48);
  await ann.send("signup", {event: e.id, answers: {}, friends: friends("小雨")});
  await bob.send("signup", {event: e.id, answers: {}, friends: [], waits: true});
  assert.equal(await why(boss.send("edit", {event: e.id, ...form({max: 2}, 48)})), "heads");
  assert.equal(await why(boss.send("edit", {event: e.id, ...form({max: 3, wait_max: 0}, 48)})), "heads");
  assert.equal(await why(boss.send("edit", {event: e.id, ...form({max: 4, wait_max: 0}, 48)})), "heads", "counted before anybody moves up");
  assert.equal(await why(boss.send("edit", {event: e.id, ...form({max: 4}, 48)})), "ok");
  assert.deepEqual((await lists(ann, e.id)).in, ["Boss", "Ann+小雨", "Bob"], "more places let people in");
});

for (const [where, base] of [["the site", SITE], ["the database itself", TRAIL]]) {
  test(`one group sees no event of another: ${where}`, async () => {
    const [e] = await eventsOf(boss, grp);
    const [out, nobody] = [await as("t-Else", base), await as(undefined, base)];
    for (const who of [out, nobody]) {
      for (const api of ["events", "parties", "answers", "notices", "logs", "trusts"]) assert.equal((await who.list(`${api}?limit=200`)).filter((r) => r.grp === grp).length, 0, api);
      assert.ok((await who.read(`/api/records/v1/events/${e.id}`)).status >= 400);
      for (const api of ["event", "party", "seat", "mark", "notice", "log", "friend", "photo", "event_photo"]) assert.ok((await who.read(`/api/records/v1/${api}`)).status >= 400, api);
    }
  });
}

test("the link of an event shows it without any name, and leads into the group", async () => {
  const e = await open(boss, grp, {title: "看得到", place: "河岸"}, 48, 50);
  const {status, data} = await (await as(undefined)).read(`/app/event/${e.code}`);
  assert.equal(status, 200);
  assert.deepEqual([data.group.name, data.event.title, data.event.joined, data.event.place], ["活動測試", "看得到", 1, "河岸"]);
  assert.doesNotMatch(JSON.stringify(data), /Boss|host/);
  assert.equal((await ann.read("/app/event/wrong")).status, 404);

  const eve = await as("t-Eve");
  assert.deepEqual((await eve.send("join", {code: e.code, name: "Eve"})).data, {grp, state: "in"});
  await boss.send("cancel", {event: e.id});
  assert.equal(await why((await as("t-Late")).send("join", {code: e.code, name: "Late"})), "link", "not once it is over");
});

test("a calendar takes the file of an event", async () => {
  const e = await open(boss, grp, {title: "年末, 最後; 一次的週日羽球團加上聚餐和交換禮物結束後一起去吃宵夜"}, 48, 50);
  const res = await get(`${SITE}/app/event/${e.code}/ics`);
  const text = await res.text();
  assert.match(res.headers.get("content-type")!, /^text\/calendar/);
  assert.ok(text.split("\r\n").every((line) => Buffer.byteLength(line) <= 75));
  const plain = text.replaceAll("\r\n ", "");
  assert.match(plain, /SUMMARY:年末\\, 最後\\; 一次的/);
  assert.match(plain, new RegExp(`DTSTART:${new Date(e.start_at).toISOString().replace(/[-:]|\.\d+/g, "")}\r\n`));
  const whole = await open(boss, grp, {}, undefined);
  assert.match(await (await get(`${SITE}/app/event/${whole.code}/ics`)).text(), /DTSTART;VALUE=DATE:\d{8}\r\nDTEND;VALUE=DATE:\d{8}\r\n/);
});

test("an event shows its own pictures, and the next one shows them too", async () => {
  const [one, two, strange] = [(await put(boss, JPEG)).id, (await put(boss, JPEG)).id, (await put(other.boss, JPEG)).id];
  assert.equal(await why(boss.send("open", {grp, ...form({photos: [strange]})})), "photo");
  const e = await open(boss, grp, {photos: [one, two]}, 48);
  assert.deepEqual(JSON.parse(e.photos), [one, two]);
  assert.equal(await why(boss.send("edit", {event: e.id, ...form({photos: [two, one]}, 48)})), "ok");
  assert.deepEqual(JSON.parse((await eventsOf(ann, grp)).find((x) => x.id === e.id).photos), [two, one]);
  const next = await open(boss, grp, {photos: [two]}, 72);
  assert.deepEqual(JSON.parse(next.photos), [two]);
});

test("nobody saves over an event they have not seen", async () => {
  const e = await open(boss, grp, {title: "兩個人改"}, 48);
  assert.equal(await why(boss.send("edit", {event: e.id, ...form({title: "兩個人改", place: "新地點"}, 72)})), "ok");
  assert.equal(await why(boss.send("edit", {event: e.id, ...form({title: "兩個人改", text: "只加這句"}, 48), was: wasEvent(e)})), "changed");
  const now = (await eventsOf(boss, grp)).find((x) => x.id === e.id);
  assert.deepEqual([now.place, now.text, now.start_at > e.start_at], ["新地點", null, true]);
  await boss.send("notice", {event: e.id, text: "一"});
  const [n] = await boss.list(`notices?filter[event]=${e.id}`);
  assert.equal(await why(boss.send("notice", {event: e.id, id: n.id, text: "二", was: "一"})), "ok");
  assert.equal(await why(boss.send("notice", {event: e.id, id: n.id, text: "三", was: "一"})), "changed");
  assert.equal((await boss.list(`notices?filter[event]=${e.id}`))[0].text, "二");
});

test("opening again after a lost answer opens nothing twice", async () => {
  const key = crypto.randomUUID();
  const first = await boss.send("open", {grp, ...form({title: "只有一次"}), weeks: 2, key});
  const again = await boss.send("open", {grp, ...form({title: "只有一次"}), weeks: 2, key});
  assert.equal(first.data.codes.length, 2);
  assert.deepEqual(again.data.codes, first.data.codes);
  assert.equal((await eventsOf(boss, grp)).filter((e) => e.title === "只有一次").length, 2);
});

test("a free event does not turn into a paid one once somebody was marked", async () => {
  const e = await open(boss, grp, {title: "免費的"}, 48);
  const [{seat}] = (await lists(boss, e.id)).all;
  const paid = {event: e.id, ...form({title: "免費的", fee: "each", amount: 200}, 48)};
  await boss.send("mark", {event: e.id, seats: [seat], label: "已到"});
  assert.equal(await why(boss.send("edit", paid)), "marked");
  assert.equal(await why(boss.send("edit", {event: e.id, ...form({title: "免費的", max: 5}, 48)})), "ok", "anything else can change");
  await boss.send("mark", {event: e.id, seats: [seat], label: null});
  assert.equal(await why(boss.send("edit", paid)), "ok");
});

test("nobody is left on the waitlist who can never fit in", async () => {
  const e = await open(boss, grp, {max: 6, wait_max: 8}, 48);
  await ann.send("signup", {event: e.id, answers: {}, friends: friends("一", "二")});
  assert.equal(await why(bob.send("signup", {event: e.id, answers: {}, friends: friends("a", "b", "c", "d"), waits: true})), "ok");
  assert.equal(await why(boss.send("edit", {event: e.id, ...form({max: 5, wait_max: 8}, 48)})), "larger");
  assert.equal(await why(boss.send("edit", {event: e.id, ...form({max: 7, wait_max: 8}, 48)})), "ok");
});

test("near the start more places wait for a yes, and fill by themselves when the hour moves away", async () => {
  const e = await open(boss, grp, {max: 2}, 2);
  assert.equal(await why(ann.send("signup", {event: e.id, answers: {}, friends: []})), "ok");
  assert.equal(await why(bob.send("signup", {event: e.id, answers: {}, friends: [], waits: true})), "ok");
  assert.equal(await why(boss.send("edit", {event: e.id, ...form({max: 3}, 2)})), "ok");
  assert.deepEqual((await lists(boss, e.id)).waiting, ["Bob"]);
  assert.equal(await why(boss.send("edit", {event: e.id, ...form({max: 3}, 30)})), "ok");
  assert.deepEqual((await lists(boss, e.id)).in, ["Boss", "Ann", "Bob"]);
  assert.equal(await why(bob.send("withdraw", {event: e.id, waits: true})), "movedup", "the page still said that Bob waits");
  assert.equal(await why(bob.send("withdraw", {event: e.id})), "ok");
});

test("without places on the waitlist nobody waits", async () => {
  const e = await open(boss, grp, {max: 1, wait_max: 0}, 48);
  assert.equal(await why(ann.send("signup", {event: e.id, answers: {}, friends: [], waits: true})), "big");
  const f = await open(boss, grp, {max: 2, wait_max: 0}, 48);
  await bob.send("signup", {event: f.id, answers: {}, friends: []});
  assert.equal(await why(ann.send("signup", {event: f.id, answers: {}, friends: [], waits: true})), "nowait");
});

test("a helper opens an event for others: nobody is in it, and one who signed up can become its host", async () => {
  const e = await open(boss, grp, {title: "幫大家開的", max: 2, comes: false}, 60, 62);
  assert.deepEqual([e.joined, e.host, e.host_name], [0, null, null]);
  assert.equal(await why(ann.send("open", {grp, ...form({comes: false}, 60, 62)})), "staff");

  // Nobody holds a place, so two fit
  assert.equal(await why(ann.send("signup", {event: e.id, answers: {}, friends: [{name: "小美", answers: {}}], waits: false})), "ok");
  const party = (await boss.list(`parties?filter[event]=${e.id}`))[0];
  assert.equal(await why(boss.send("host", {event: e.id, party: party.id})), "ok");
  assert.equal(await why(ann.send("withdraw", {event: e.id})), "hosting");
  assert.equal(await why(boss.send("cancel", {event: e.id, why: "測試"})), "ok");
});
