import assert from "node:assert/strict";
import {before, test} from "node:test";

import {as, eventsOf, form, friends, lists, makeGroup, open, SITE, TRAIL, why} from "./site.ts";

type Person = Awaited<ReturnType<typeof as>>;
let grp: number;
const p = {} as Record<"boss" | "ann" | "bob" | "cat" | "dan", Person>;
const signUp = (who: Person, event: number, with_: string[] = [], more: object = {}) => why(who.send("signup", {event, answers: {}, friends: friends(...with_), ...more}));
const wait = (who: Person, event: number, with_: string[] = []) => signUp(who, event, with_, {waits: true});
const out = (who: Person, event: number) => why(who.send("withdraw", {event}));
const partyOf = async (event: number, name: string) => (await lists(p.boss, event)).all.find((x) => x.name === name);
/** The same sign-up with other friends: the ones named stay, the rest goes */
async function change(who: Person, event: number, name: string, stay: string[], add: string[] = []) {
  const old: {id: number; name: string}[] = JSON.parse((await partyOf(event, name)).friends);

  return why(who.send("change", {event, answers: {}, friends: [...old.filter((f) => stay.includes(f.name)).map((f) => ({...f, answers: {}})), ...friends(...add)]}));
}

before(async () => {
  const made = await makeGroup("t-Boss2", "報名測試");
  grp = made.grp;
  p.boss = await as("t-Boss2");
  await p.boss.send("rename", {grp, name: "Boss"});
  for (const [key, name] of [["ann", "Ann"], ["bob", "Bob"], ["cat", "Cat"], ["dan", "Dan"]] as const) {
    p[key] = await as(`t-${name}2`);
    assert.equal((await p[key].send("join", {code: made.code, name})).status, 200);
  }
});

test("friends take places too, and nobody waits without having been told", async () => {
  const {id} = await open(p.boss, grp, {max: 4, wait_max: 3}, 48);
  assert.equal(await signUp(p.ann, id, ["小雨"]), "ok");
  assert.equal(await signUp(p.ann, id), "already");
  assert.equal(await signUp(p.bob, id, ["阿宏"]), "taken", "one place left for two");
  assert.equal(await wait(p.bob, id, ["阿宏"]), "ok");
  assert.equal(await signUp(p.cat, id), "taken", "the free place is kept for who waits");
  assert.equal(await wait(p.cat, id, ["一", "二"]), "nowait", "the waitlist counts heads");
  assert.equal(await signUp(p.dan, id, ["一", "二", "三"]), "big", "the host is always in, so four never fit");
  assert.equal(await wait(p.cat, id), "ok");
  const now = await lists(p.dan, id);
  assert.deepEqual([now.in, now.waiting], [["Boss", "Ann+小雨"], ["Bob+阿宏", "Cat"]]);
  assert.deepEqual(now.all.filter((x) => x.waits).map((x) => x.place), [1, 2]);
  const [e] = (await eventsOf(p.dan, grp)).filter((x) => x.id === id);
  assert.deepEqual([e.joined, e.waiting], [3, 3]);
});

test("a place that gets free goes to the next one, who is never split or passed", async () => {
  const {id} = await open(p.boss, grp, {max: 4}, 48);
  await signUp(p.ann, id, ["小雨", "阿土"]);
  await wait(p.bob, id, ["阿宏", "胖虎"]);
  await wait(p.cat, id);
  assert.equal(await change(p.ann, id, "Ann", ["小雨"]), "ok");
  assert.deepEqual((await lists(p.boss, id)).in, ["Boss", "Ann+小雨"], "Bob needs three, and Cat does not pass");
  assert.equal(await change(p.bob, id, "Bob", ["阿宏", "胖虎"], ["小夫"]), "taken", "nobody adds friends while waiting");
  assert.equal(await change(p.bob, id, "Bob", ["阿宏"]), "ok");
  assert.deepEqual((await lists(p.boss, id)).waiting, ["Bob+阿宏", "Cat"]);
  assert.equal(await change(p.ann, id, "Ann", []), "ok");
  assert.deepEqual(await lists(p.boss, id).then((l) => [l.in, l.waiting]), [["Boss", "Ann", "Bob+阿宏"], ["Cat"]]);
  assert.equal(await out(p.bob, id), "ok");
  assert.deepEqual(await lists(p.boss, id).then((l) => [l.in, l.waiting]), [["Boss", "Ann", "Cat"], []]);
});

test("near the start someone has to say yes, and leaving needs the host", async () => {
  const {id} = await open(p.boss, grp, {max: 2}, 2);
  await signUp(p.ann, id);
  await wait(p.bob, id);
  await wait(p.cat, id);
  assert.equal(await out(p.ann, id), "late");
  assert.equal(await change(p.ann, id, "Ann", []), "late");
  assert.equal(await why(p.ann.send("leave", {grp})), "late", "not by leaving the group either");
  assert.equal(await why(p.ann.send("remove", {event: id, party: (await partyOf(id, "Ann")).id})), "staff");
  assert.equal(await why(p.boss.send("remove", {event: id, party: (await partyOf(id, "Ann")).id})), "ok");
  assert.deepEqual((await lists(p.boss, id)).in, ["Boss"], "nobody moves up alone");
  assert.equal(await why(p.boss.send("letin", {event: id, party: (await partyOf(id, "Cat")).id})), "turn", "Bob fits, so it is his");
  assert.equal(await out(p.cat, id), "ok", "the waitlist can be left at any time");
  assert.equal(await why(p.bob.send("letin", {event: id, party: (await partyOf(id, "Bob")).id})), "staff");
  assert.equal(await why(p.boss.send("letin", {event: id, party: (await partyOf(id, "Bob")).id})), "ok");
  assert.deepEqual((await lists(p.boss, id)).in, ["Boss", "Bob"]);
});

test("a helper may let a smaller group pass, a host may not", async () => {
  const {id} = await open(p.boss, grp, {max: 3}, 48);
  await signUp(p.ann, id);
  await wait(p.bob, id, ["阿宏"]);
  await wait(p.cat, id);
  await wait(p.dan, id);
  assert.equal(await why(p.boss.send("host", {event: id, party: (await partyOf(id, "Ann")).id})), "ok");
  assert.equal(await why(p.ann.send("letin", {event: id, party: (await partyOf(id, "Cat")).id})), "turn");
  assert.equal(await why(p.boss.send("letin", {event: id, party: (await partyOf(id, "Bob")).id})), "taken");
  assert.equal(await why(p.boss.send("letin", {event: id, party: (await partyOf(id, "Cat")).id})), "ok");
  assert.deepEqual(await lists(p.boss, id).then((l) => [l.in, l.waiting]), [["Boss", "Ann", "Cat"], ["Bob+阿宏", "Dan"]]);
});

test("the host stays, until a helper chooses another one", async () => {
  const {id} = await open(p.boss, grp, {max: 4}, 48);
  await signUp(p.ann, id);
  const ann = (await partyOf(id, "Ann")).id;
  assert.equal(await out(p.boss, id), "hosting");
  assert.equal(await why(p.ann.send("host", {event: id, party: ann})), "staff");
  assert.equal(await why(p.boss.send("host", {event: id, party: ann})), "ok");
  assert.equal(await why(p.ann.send("host", {event: id, party: (await partyOf(id, "Boss")).id})), "staff", "a host cannot hand it on");
  assert.equal(await why(p.ann.send("leave", {grp})), "hosting");
  assert.equal(await why(p.ann.send("open", {grp, ...form()})), "staff", "a host is no helper");
  const [before] = (await eventsOf(p.ann, grp)).filter((e) => e.id === id);
  assert.equal(await why(p.ann.send("edit", {event: id, ...form({title: "我改的", max: 4, asks: [{label: "x", type: "text"}]}, 48)})), "ok");
  const [e] = (await eventsOf(p.ann, grp)).filter((x) => x.id === id);
  assert.deepEqual([e.title, e.host_name, e.asks], ["我改的", "Ann", before.asks], "questions belong to helpers");
  assert.equal(await out(p.boss, id), "ok", "the old host is one of many now");
});

test("two people cannot both get the last place", async () => {
  const {id} = await open(p.boss, grp, {max: 2}, 48);
  const answers = await Promise.all([p.ann, p.bob, p.cat, p.dan].map((who) => signUp(who, id)));
  assert.deepEqual(answers.sort(), ["ok", "taken", "taken", "taken"]);
  assert.equal((await lists(p.boss, id)).in.length, 2);
});

test("what the event asks has to be answered, for friends too", async () => {
  const asks = [{label: "飲料", type: "tags", required: true, tags: ["不用", "水"]}, {label: "想說的話", type: "text", required: false}];
  const {id} = await open(p.boss, grp, {max: 8, asks}, 48);
  const send = (answers: object, friend: object) => why(p.ann.send("signup", {event: id, answers, friends: [{name: "小雨", answers: friend}]}));
  assert.equal(await send({}, {飲料: "水"}), "answers");
  assert.equal(await send({飲料: "水"}, {}), "answers");
  assert.equal(await send({飲料: "咖啡"}, {飲料: "水"}), "answers");
  assert.equal(await send({飲料: "水", 別的: "x"}, {飲料: "不用", 想說的話: "會晚到"}), "ok");
  const kept = (await p.ann.list("my_friends?order=id")).filter((f) => f.grp === grp && ["", "小雨"].includes(f.name) && f.answers !== "{}");
  assert.deepEqual(kept.map((f) => [f.name, JSON.parse(f.answers)]), [["", {飲料: "水"}], ["小雨", {飲料: "不用", 想說的話: "會晚到"}]]);
  assert.equal((await p.bob.list("my_friends")).some((f) => f.name === "小雨"), false, "only for whoever brought them");
  assert.equal(await why(p.ann.send("forget", {grp, names: ["小雨"]})), "ok");
  assert.equal((await p.ann.list("my_friends")).some((f) => f.name === "小雨"), false);
});

test("at most so many friends as the host allows", async () => {
  const {id} = await open(p.boss, grp, {max: 8, mates: 1}, 48);
  assert.equal(await signUp(p.ann, id, ["一", "二"]), "mates");
  assert.equal(await signUp(p.ann, id, ["一"]), "ok");
  assert.equal(await change(p.ann, id, "Ann", ["一"], ["二"]), "mates");
  assert.equal(await change(p.ann, id, "Ann", [], ["二"]), "ok", "another one instead is fine");
});

test("nobody changes the friends of somebody else", async () => {
  const {id} = await open(p.boss, grp, {max: 8}, 48);
  await signUp(p.ann, id, ["小雨"]);
  await signUp(p.bob, id);
  const [seat] = JSON.parse((await partyOf(id, "Ann")).friends);
  assert.equal(await why(p.bob.send("change", {event: id, answers: {}, friends: [{...seat, name: "偷走", answers: {}}]})), "notin");
  assert.equal(await why(p.cat.send("change", {event: id, answers: {}, friends: []})), "notin");
  assert.equal((await lists(p.boss, id)).in[1], "Ann+小雨");
});

for (const [where, base] of [["the site", SITE], ["the database itself", TRAIL]]) {
  test(`answers, marks, notices and the log only reach the right people: ${where}`, async () => {
    const asks = [{label: "話", type: "text", required: false}];
    const {id} = await open(p.boss, grp, {max: 3, fee: "each", amount: 200, asks}, 48);
    await p.ann.send("signup", {event: id, answers: {話: "Ann 的"}, friends: []});
    await p.bob.send("signup", {event: id, answers: {話: "Bob 的"}, friends: []});
    await p.cat.send("signup", {event: id, answers: {話: "Cat 的"}, friends: [], waits: true});
    await p.boss.send("host", {event: id, party: (await partyOf(id, "Bob")).id});
    const seat = async (name: string) => (await partyOf(id, name)).seat;
    assert.equal(await why(p.ann.send("mark", {event: id, seats: [await seat("Ann")], label: "現金"})), "staff");
    assert.equal(await why(p.bob.send("mark", {event: id, seats: [await seat("Ann")], label: "刷卡"})), "text");
    assert.equal(await why(p.bob.send("mark", {event: id, seats: [await seat("Cat")], label: "現金"})), "gone", "not while waiting");
    assert.equal(await why(p.bob.send("mark", {event: id, seats: [await seat("Ann")], label: "現金"})), "ok");
    assert.equal(await why(p.bob.send("notice", {event: id, text: "走側門"})), "ok");

    const [boss, ann, bob, cat, dan] = await Promise.all(["Boss2", "Ann2", "Bob2", "Cat2", "Dan2"].map((n) => as(`t-${n}`, base)));
    const see = async (who: Person) => {
      const [answers, notices, logs, trusts] = await Promise.all(["answers", "notices", "logs"].map((api) => who.list(`${api}?filter[event]=${id}`)).concat(who.list(`trusts?filter[grp]=${grp}`)));

      return [answers.map((a) => JSON.parse(a.answers).話 ?? "").sort().join(), answers.filter((a) => a.label).length, notices.length, logs.length > 0, trusts.length > 0];
    };
    assert.deepEqual(await see(boss), [",Ann 的,Bob 的,Cat 的", 1, 1, true, true]);
    assert.deepEqual(await see(bob), [",Ann 的,Bob 的,Cat 的", 1, 1, true, false], "a host never sees who is new");
    assert.deepEqual(await see(ann), ["Ann 的", 1, 1, false, false], "who paid sees the own mark");
    assert.deepEqual(await see(cat), ["Cat 的", 0, 0, false, false], "no notices while waiting");
    assert.deepEqual(await see(dan), ["", 0, 0, false, false]);
  });
}

test("a mark says that someone is no stranger, and can be taken away", async () => {
  const {id} = await open(p.boss, grp, {max: 3}, 48);
  await signUp(p.dan, id, ["小雨"]);
  const dan = await partyOf(id, "Dan");
  const seats = [dan.seat, JSON.parse(dan.friends)[0].id];
  const isTrusted = async () => (await p.boss.list(`trusts?filter[grp]=${grp}`)).find((t) => t.user === dan.user).trusted;
  assert.equal(await isTrusted(), 0);
  assert.equal(await why(p.boss.send("mark", {event: id, seats, label: "已到"})), "ok");
  const marks = async () => (await p.boss.list(`answers?filter[event]=${id}`)).filter((a) => a.label).length;
  assert.equal(await marks(), 2);
  assert.equal(await why(p.boss.send("mark", {event: id, seats: [seats[1]], label: null})), "ok");
  assert.deepEqual([await marks(), await isTrusted()], [1, 1]);
  const cat = (await p.boss.list("members")).find((m) => m.name === "Cat");
  const boss = (await lists(p.boss, id)).all.find((x) => x.name === "Boss").user;
  assert.equal((await p.boss.list(`trusts?filter[grp]=${grp}`)).find((t) => t.user === boss).trusted, 1, "who runs the group is not new to it");
  // A host marks themselves as paid, which vouches for nobody
  const own = await open(p.boss, grp, {max: 5}, 48);
  await signUp(p.ann, own.id);
  await p.boss.send("host", {event: own.id, party: (await partyOf(own.id, "Ann")).id});
  const ann = await partyOf(own.id, "Ann");
  await p.boss.send("trust", {grp, member: (await p.boss.list("members")).find((m) => m.name === "Ann" && m.grp === grp).id, on: false});
  assert.equal(await why(p.ann.send("mark", {event: own.id, seats: [ann.seat], label: "已到"})), "ok");
  assert.equal((await p.boss.list(`trusts?filter[grp]=${grp}`)).find((t) => t.user === ann.user).trusted, 0);
  assert.equal(await why(p.ann.send("trust", {grp, member: cat.id, on: true})), "staff");
  assert.equal(await why(p.boss.send("trust", {grp, member: cat.id, on: true})), "ok");
});

test("notices are changed and removed by whoever runs the event", async () => {
  const {id} = await open(p.boss, grp, {}, 48);
  const other = await open(p.boss, grp, {}, 72);
  await p.boss.send("notice", {event: id, text: "走側門"});
  const all = () => p.boss.list(`notices?filter[event]=${id}`);
  const [n] = await all();
  assert.equal(await why(p.boss.send("notice", {event: other.id, id: n.id, text: "x"})), "gone", "only through its own event");
  assert.equal(await why(p.ann.send("unnotice", {event: id, id: n.id})), "staff");
  assert.equal(await why(p.boss.send("notice", {event: id, id: n.id, was: "走側門", text: "走正門"})), "ok");
  assert.deepEqual((await all()).map((x) => [x.text, x.name]), [["走正門", "Boss"]]);
  assert.equal(await why(p.boss.send("unnotice", {event: id, id: n.id})), "ok");
  assert.equal((await all()).length, 0);
});

test("who leaves the group leaves its events, and the next one moves up", async () => {
  const {id} = await open(p.boss, grp, {max: 3, leave_hours: 0}, 48);
  await signUp(p.cat, id, ["小藍"]);
  await wait(p.dan, id);
  assert.equal(await why(p.cat.send("leave", {grp})), "ok");
  assert.deepEqual((await lists(p.boss, id)).in, ["Boss", "Dan"]);
  assert.equal((await p.cat.list("events")).length, 0);
});
