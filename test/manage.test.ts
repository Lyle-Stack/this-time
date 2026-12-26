import assert from "node:assert/strict";
import {before, test} from "node:test";

import {as, eventsOf, form, friends, get, JPEG, lists, makeGroup, open, put, SITE, TRAIL, why} from "./site.ts";

type Person = Awaited<ReturnType<typeof as>>;
const NAMES = ["Boss", "Hal", "Ann", "Bob", "Cat", "Dan", "Eve", "Out"] as const;
const p = {} as Record<(typeof NAMES)[number], Person>;
let grp: number;
let code: string;
let owner: Person;
const memberOf = async (name: string) => (await owner.list(`members?filter[grp]=${grp}&limit=200`)).find((m) => m.name === name);
const act = async (who: Person, path: string, name: string, more: object = {}) => why(who.send(path, {grp, member: (await memberOf(name)).id, ...more}));
const SET = {name: "管理測試", mark: "sparkles", photo: null, review: false, posting: "staff", own_max: 3, labels: [] as string[]};
const set = (more: object, who = p.Boss) => why(who.send("settings", {grp, ...SET, ...more}));
const join = async (who: Person, name: string, more: object = {}, link = code) => {
  const {data} = await who.send("join", {code: link, name, ...more});

  return data.error ?? data.state;
};
const signUp = (who: Person, event: number, with_: string[] = [], more: object = {}) => why(who.send("signup", {event, answers: {}, friends: friends(...with_), ...more}));
const codeOf = async (who: Person, title: string) => (await eventsOf(who, grp)).find((e) => e.title === title);

before(async () => {
  for (const name of NAMES) p[name] = await as(`t-${name}3`);
  owner = await as("owner");
  ({grp, code} = await makeGroup("t-Boss3", "管理測試"));
  await p.Boss.send("rename", {grp, name: "Boss"});
  for (const name of ["Hal", "Ann", "Bob", "Cat", "Dan"] as const) assert.equal(await join(p[name], name), "in");
  assert.equal(await act(p.Boss, "helper", "Hal", {on: true}), "ok");
});

test("only the admin names helpers, sets up the group and hands it over", async () => {
  for (const [who, no] of [[p.Hal, "staff"], [p.Ann, "staff"], [p.Out, "member"]] as const) {
    assert.equal(await act(who, "helper", "Bob", {on: true}), no);
    assert.equal(await set({name: "偷改"}, who), no);
    assert.equal(await act(who, "handover", "Ann"), "staff");
    assert.equal(await act(who, "handover", "Ann", {replace: true}), "owner");
    assert.equal(await why(who.send("stop", {grp, on: true})), "owner");
  }
  assert.equal(await act(p.Boss, "handover", "Ann", {replace: true}), "owner", "that one is for the site owner");
});

test("a helper does nothing with the admin, another helper or themself", async () => {
  await act(p.Boss, "helper", "Cat", {on: true});
  for (const [path, more] of [["expel", {}], ["expel", {black: true}], ["nopost", {on: true}], ["helper", {on: false}]] as const) {
    for (const name of ["Boss", "Cat", "Hal"]) assert.equal(await act(p.Hal, path, name, more), "staff", `${path} ${name}`);
    assert.equal(await act(p.Ann, path, "Bob", more), "staff", `a member: ${path}`);
    assert.equal(await act(p.Out, path, "Bob", more), "member", `a stranger: ${path}`);
  }
  assert.equal(await act(p.Boss, "expel", "Boss"), "staff");
  assert.equal(await act(p.Boss, "helper", "Cat", {on: false}), "ok");
  assert.equal((await memberOf("Cat")).role, "member");
});

test("settings are checked", async () => {
  for (const bad of [{name: ""}, {name: "字".repeat(21)}, {mark: "../x"}, {posting: "all"}, {own_max: 0}, {own_max: 31}, {labels: ["現金"]}, {labels: ["已付款"]}, {labels: ["已到"]}, {labels: ["街口", "街口"]}, {labels: ["字".repeat(11)]}, {labels: ["1", "2", "3", "4", "5", "6"]}]) assert.equal(await set(bad), "text", JSON.stringify(bad));
  assert.equal(await set({photo: "0".repeat(32)}), "photo");
  const theirs = (await put(p.Ann, JPEG)).id;
  assert.equal(await set({photo: theirs}), "photo", "a picture of somebody else");
  const photo = (await put(p.Boss, JPEG)).id;
  assert.equal(await set({photo, labels: ["街口支付"], name: "新名字"}), "ok");
  assert.equal(await set({photo, labels: ["街口支付"]}, owner), "ok", "the site owner keeps the picture that is there");
  const [mine] = (await p.Ann.list("my_groups")).filter((g) => g.grp === grp);
  assert.deepEqual([mine.photo, mine.labels, mine.grp_name], [photo, '["街口支付"]', "管理測試"]);
  assert.deepEqual((await (await as(undefined)).read(`/app/invite/${code}`)).data, {grp, name: "管理測試", mark: "sparkles", photo, review: 0});
});

test("a kind of payment of the group can be marked, and one that was taken away cannot", async () => {
  await set({labels: ["街口支付"]});
  const {id} = await open(p.Boss, grp, {fee: "each", amount: 100}, 48);
  const mark = async (label: string) => why(p.Boss.send("mark", {event: id, seats: [(await lists(p.Boss, id)).all[0].seat], label}));
  assert.equal(await mark("街口支付"), "ok");
  assert.equal(await mark("別的"), "text");
  await set({});
  assert.equal(await mark("街口支付"), "text");
  assert.equal((await p.Boss.list(`answers?filter[event]=${id}`))[0].label, "街口支付", "what was marked stays");
});

test("with review on every link leads to asking first", async () => {
  await set({review: true});
  const e = await open(p.Boss, grp, {}, 48);
  assert.equal(await join(p.Eve, "Eve", {note: "我是小美的同事"}), "waiting");
  assert.equal(await join(p.Eve, "Eva", {}, e.code), "waiting", "the link of an event is no way around");
  assert.equal((await p.Eve.read(`/app/invite/${code}`)).data.state, "waiting");
  assert.equal((await p.Eve.read(`/app/event/${e.code}`)).data.group.state, "waiting");
  assert.equal((await p.Eve.list("members")).length, 0);
  assert.equal(await signUp(p.Eve, e.id), "event");
  const [asked] = await p.Hal.list(`requests?filter[grp]=${grp}`);
  assert.deepEqual([asked.name, asked.line, asked.note, asked.declined], ["Eve", "Eve3", "我是小美的同事", null]);
  for (const who of [p.Ann, p.Out, p.Eve]) assert.equal((await who.list("requests")).length, 0);
  assert.equal(await why(p.Ann.send("admit", {id: asked.id, yes: true})), "staff");

  assert.equal(await why(p.Hal.send("admit", {id: asked.id, yes: false})), "ok");
  assert.equal(await join(p.Eve, "Eve"), "declined");
  await set({});
  assert.equal(await join(p.Eve, "Eve"), "declined", "also when the group stops asking");
  assert.equal(await join(p.Out, "Out"), "in", "and anybody else comes straight in");
  assert.equal(await why(p.Hal.send("admit", {id: asked.id, yes: true})), "ok");
  assert.equal(await why(p.Hal.send("admit", {id: asked.id, yes: true})), "gone");
  assert.equal((await p.Eve.read(`/app/invite/${code}`)).data.state, "in");
  assert.equal(await act(p.Hal, "expel", "Out"), "ok");
});

test("who is taken out leaves the running events, and nobody is forced to host", async () => {
  await set({posting: "free"});
  const a = await open(p.Boss, grp, {max: 3}, 48);
  const b = await open(p.Dan, grp, {title: "Dan 開的"}, 72);
  await signUp(p.Dan, a.id, ["小雨"]);
  assert.equal(await signUp(p.Bob, a.id, [], {waits: true}), "ok");
  await signUp(p.Bob, b.id);
  // Too late to leave by oneself, but not to be taken out
  const c = await open(p.Boss, grp, {title: "快開始"}, 1);
  await signUp(p.Dan, c.id);
  assert.equal(await act(p.Hal, "expel", "Dan"), "ok");
  assert.deepEqual((await lists(p.Boss, a.id)).in, ["Boss", "Bob"], "the waitlist moves up");
  assert.deepEqual((await lists(p.Boss, c.id)).in, ["Boss"]);
  const left = await codeOf(p.Boss, "Dan 開的");
  assert.deepEqual([left.host, left.joined, left.canceled], [null, 1, null]);
  assert.equal((await p.Dan.list("events")).length, 0);
  assert.ok((await p.Boss.list(`logs?filter[event]=${a.id}`)).some((l) => l.who === "Hal" && l.what === "把「Dan」移出團體"));
  assert.equal(await why(p.Hal.send("host", {event: b.id, party: (await lists(p.Hal, b.id)).all[0].id})), "ok");
  assert.equal(await join(p.Dan, "Dan"), "in", "the link still works for them");
});

test("the black list keeps someone out, and only helpers know", async () => {
  assert.equal(await act(p.Hal, "expel", "Dan", {black: true}), "ok");
  assert.equal(await join(p.Dan, "Dan"), "blocked");
  const e = await open(p.Boss, grp, {}, 48);
  assert.equal(await join(p.Dan, "Dan", {}, e.code), "blocked");
  assert.equal((await p.Dan.read(`/app/invite/${code}`)).data.state, "blocked");
  const [row] = await p.Hal.list(`blacks?filter[grp]=${grp}`);
  assert.deepEqual([row.name, row.line], ["Dan", "Dan3"]);
  for (const who of [p.Ann, p.Dan]) assert.equal((await who.list("blacks")).length, 0);
  assert.equal(await why(p.Ann.send("unblack", {grp, id: row.id})), "staff");
  assert.equal(await why(p.Hal.send("unblack", {grp, id: row.id})), "ok");
  assert.equal(await memberOf("Dan"), undefined, "they come back by themselves");
  assert.equal(await join(p.Dan, "Dan"), "in");
});

test("who may open events is up to the group", async () => {
  const post = (who: Person, more: Record<string, unknown> = {}, hours = 48) => why(who.send("open", {grp, ...form(more, hours)}));
  await set({});
  assert.equal(await post(p.Cat), "staff");
  await set({posting: "free", own_max: 2});
  assert.equal(await act(p.Hal, "nopost", "Cat", {on: true}), "ok");
  assert.equal((await p.Cat.list("my_groups"))[0].no_post, 1);
  assert.equal((await p.Ann.list("trusts")).length, 0, "nobody else hears of it");
  assert.equal(await post(p.Cat), "staff");
  assert.equal(await why(p.Cat.send("leave", {grp})), "ok");
  assert.equal(await join(p.Cat, "Cat"), "in");
  assert.equal(await post(p.Cat), "staff", "leaving and coming back changes nothing");
  assert.equal(await act(p.Hal, "nopost", "Cat", {on: false}), "ok");
  assert.equal(await post(p.Cat, {weeks: 2}), "staff", "a series is for helpers");
  assert.equal(await post(p.Cat, {title: "Cat 一", asks: [{label: "話", type: "text", required: true}], fields: [["a", "b"]]}), "ok");
  const one = await codeOf(p.Ann, "Cat 一");
  assert.deepEqual([one.proposed, one.asks, one.fields], [0, "[]", "[]"], "and so are extra fields");
  const mine = (await lists(p.Cat, one.id)).all.find((x) => x.name === "Cat");
  const isNew = async () => (await p.Hal.list(`trusts?filter[grp]=${grp}`)).find((t) => t.user === mine.user).trusted === 0;
  assert.ok(await isNew());
  assert.equal(await why(p.Cat.send("mark", {event: one.id, seats: [mine.seat], label: "已到"})), "ok");
  assert.ok(await isNew(), "a host cannot vouch for themselves");
  assert.equal(await post(p.Cat, {title: "Cat 二"}), "ok");
  assert.equal(await post(p.Cat), "each");
  await p.Cat.send("cancel", {event: one.id});
  assert.equal(await post(p.Cat, {title: "Cat 三"}), "ok", "a canceled one does not count");
  assert.equal(await post(owner), "member", "the site owner joins first");
});

for (const [where, base] of [["the site", SITE], ["the database itself", TRAIL]]) {
  test(`only the proposer and helpers know of a proposal: ${where}`, async () => {
    await set({posting: "review", own_max: 30});
    const title = `提案 ${where}`;
    const [ann, bob, hal, boss] = await Promise.all(["Ann3", "Bob3", "Hal3", "owner"].map((n) => as(n === "owner" ? "owner" : `t-${n}`, base)));
    assert.equal(await why(ann.send("open", {grp, ...form({title, max: 5}, 48)})), "ok");
    const e = await codeOf(ann, title);
    assert.deepEqual([e.proposed, e.declined], [1, null]);
    for (const [who, sees] of [[ann, true], [hal, true], [boss, true], [bob, false], [await as("t-Out3", base), false], [await as(undefined, base), false]] as const) {
      assert.equal(!!(await codeOf(who, title)), sees);
      assert.equal((await who.list(`parties?filter[event]=${e.id}`)).length > 0, sees);
    }
    // As if it were not there
    assert.equal((await bob.read(`/app/event/${e.code}`)).status, 404);
    assert.equal((await bob.read(`/app/event/${e.code}/ics`)).status, 404);
    assert.equal(await join(await as("t-Out3", base), "Out", {}, e.code), "link");
    for (const [path, more] of [["signup", {answers: {}, friends: []}], ["edit", form({}, 48)], ["review", {yes: true}], ["unpropose", {}], ["cancel", {}], ["notice", {text: "x"}], ["mark", {seats: [], label: "已到"}]] as const) {
      assert.equal(await why(bob.send(path, {event: e.id, ...more})), "event", path);
    }
    for (const path of ["signup", "cancel", "end", "notice", "letin", "host"]) assert.equal(await why(ann.send(path, {event: e.id, answers: {}, friends: [], text: "x", party: 1})), "event", `the proposer: ${path}`);
    assert.equal(await why(ann.send("review", {event: e.id, yes: true})), "staff");
    assert.equal(await why(hal.send("unpropose", {event: e.id})), "staff");
    assert.equal(await why(ann.send("edit", {event: e.id, ...form({title, max: 6}, 50)})), "ok");
    assert.equal((await codeOf(hal, title)).proposed, 1);
    assert.equal(await why(hal.send("review", {event: e.id, yes: true})), "ok");
    assert.equal(await why(hal.send("review", {event: e.id, yes: false})), "gone");
    assert.equal(await signUp(bob, e.id), "ok");
    assert.equal(await why(ann.send("edit", {event: e.id, ...form({title, max: 7}, 50)})), "ok");
    assert.equal((await codeOf(bob, title)).max, 7, "a change later needs no yes");
  });
}

test("a no can become a yes while there is room", async () => {
  await set({posting: "review", own_max: 1});
  for (const name of ["Eve"] as const) if (!(await memberOf(name))) await join(p[name], name);
  const propose = async (title: string) => why(p.Eve.send("open", {grp, ...form({title}, 48)}));
  assert.equal(await propose("第一個"), "ok");
  assert.equal(await propose("第二個"), "each", "one that waits counts");
  const one = await codeOf(p.Eve, "第一個");
  const say = (id: number, yes: boolean) => why(p.Hal.send("review", {event: id, yes}));
  assert.equal(await say(one.id, false), "ok");
  assert.ok((await codeOf(p.Eve, "第一個")).declined > 0);
  assert.equal(await why(p.Eve.send("edit", {event: one.id, ...form({}, 48)})), "declined");
  assert.equal(await propose("第二個"), "ok", "a declined one does not");
  assert.equal(await say(one.id, true), "each");
  assert.equal(await why(p.Eve.send("unpropose", {event: (await codeOf(p.Eve, "第二個")).id})), "ok");
  assert.equal(await say(one.id, true), "ok");
  assert.equal((await codeOf(p.Bob, "第一個")).proposed, 0);
  // What is still waiting goes with the person
  await set({posting: "review"});
  await propose("第三個");
  assert.equal(await why(p.Eve.send("leave", {grp})), "hosting");
  await p.Hal.send("host", {event: one.id, party: (await signUp(p.Bob, one.id), await lists(p.Hal, one.id)).all.find((x) => x.name === "Bob").id});
  assert.equal(await why(p.Eve.send("leave", {grp})), "ok");
  assert.equal(await codeOf(p.Hal, "第三個"), undefined);
});

test("the site owner does everything in a group without being in it", async () => {
  const e = await open(p.Boss, grp, {title: "站長幫忙", max: 5}, 48);
  await signUp(p.Ann, e.id);
  assert.equal(await signUp(owner, e.id), "member");
  assert.equal(await why(owner.send("rename", {grp, name: "x"})), "member");
  assert.equal(await why(owner.send("edit", {event: e.id, ...form({title: "站長改的", max: 5}, 48)})), "ok");
  assert.equal(await why(owner.send("notice", {event: e.id, text: "走側門"})), "ok");
  assert.equal(await why(owner.send("host", {event: e.id, party: (await lists(owner, e.id)).all.find((x) => x.name === "Ann").id})), "ok");
  assert.equal(await act(owner, "helper", "Bob", {on: true}), "ok");
  assert.equal(await act(owner, "helper", "Bob", {on: false}), "ok");
  assert.deepEqual((await p.Ann.list(`notices?filter[event]=${e.id}`)).map((n) => n.name), ["站長"]);
  const log = await p.Boss.list(`logs?filter[event]=${e.id}`);
  assert.ok(log.length > 3 && log.filter((l) => l.who === "站長").length >= 3);
  assert.doesNotMatch(JSON.stringify(log), /阿德/, "their own name is nobody's business");
  assert.equal((await owner.list(`members?filter[grp]=${grp}`)).some((m) => m.name === "站長阿德"), false);
});

test("the admin hands the group over and becomes a helper; the site owner puts another one in", async () => {
  const roles = async () => (await owner.list(`members?filter[grp]=${grp}`)).filter((m) => m.role !== "member").map((m) => `${m.name} ${m.role}`).sort();
  assert.equal(await act(p.Boss, "handover", "Boss"), "gone");
  assert.equal(await act(p.Boss, "handover", "Hal"), "ok");
  assert.deepEqual(await roles(), ["Boss helper", "Hal admin"]);
  assert.equal(await set({}), "staff");
  assert.equal(await act(owner, "handover", "Boss", {replace: true, from: "Boss"}), "gone", "the page still showed the old one");
  assert.equal(await act(owner, "handover", "Boss", {replace: true, from: "Hal"}), "ok");
  assert.deepEqual(await roles(), ["Boss admin"]);
  const hal = await memberOf("Hal");
  assert.equal((await p.Boss.list(`trusts?filter[grp]=${grp}`)).find((t) => t.id === hal.id).trusted, 1, "whoever ran the group is not new to it");
});

test("a stopped group shows nothing to anybody, and comes back as it was", async () => {
  await act(p.Boss, "helper", "Hal", {on: true});
  await set({});
  await join(p.Eve, "Eve");
  assert.equal(await act(p.Boss, "expel", "Eve", {black: true}), "ok");
  await set({review: true});
  await join(p.Out, "Out");
  const e = await open(p.Boss, grp, {title: "停用前"}, 48);
  const before = (await eventsOf(p.Ann, grp)).length;
  // Something is there to be hidden
  for (const api of ["requests", "blacks", "trusts", "invites"]) assert.ok((await p.Hal.list(`${api}?limit=200`)).some((r) => r.grp === grp), api);
  assert.equal(await why(owner.send("stop", {grp, on: true})), "ok");
  const APIS = ["members", "invites", "requests", "blacks", "events", "parties", "answers", "notices", "logs", "trusts"];
  for (const base of [SITE, TRAIL]) {
    for (const name of ["Boss3", "Hal3", "Ann3", "owner"]) {
      const who = await as(name === "owner" ? "owner" : `t-${name}`, base);
      for (const api of APIS) assert.equal((await who.list(`${api}?limit=200`)).filter((r) => r.grp === grp).length > 0, name === "owner" && api === "members", `${name} ${api}`);
      if (name !== "owner") assert.ok((await who.list("my_groups")).find((g) => g.grp === grp).stopped > 0);
      for (const [path, more] of [["open", form({}, 48)], ["rename", {name: "x"}], ["leave", {}], ["invite", {}], ["settings", SET]] as const) assert.equal(await why(who.send(path, {grp, ...more})), "stopped", `${name} ${path}`);
      for (const [path, more] of [["signup", {answers: {}, friends: []}], ["cancel", {}], ["review", {yes: true}]] as const) assert.equal(await why(who.send(path, {event: e.id, ...more})), "stopped", `${name} ${path}`);
    }
  }
  const nobody = await as(undefined);
  for (const path of [`invite/${code}`, `event/${e.code}`]) assert.equal((await nobody.read(`/app/${path}`)).data.error, "stopped");
  assert.equal(await join(p.Eve, "Eve"), "stopped");
  assert.equal(await why(owner.send("handover", {grp, member: (await memberOf("Hal")).id, replace: true, from: "Boss"})), "ok", "another admin can be put in meanwhile");
  assert.equal(await why(owner.send("stop", {grp, on: false})), "ok");
  assert.equal((await eventsOf(p.Ann, grp)).length, before);
  assert.equal(await join(p.Out, "Out"), "waiting");
});

test("an id on an old page never means somebody who came later", async () => {
  await set({review: true}, owner);
  const [zed, yan] = [await as("t-Zed3"), await as("t-Yan3")];
  assert.equal(await join(zed, "Zed"), "waiting");
  const old = (await owner.list(`requests?filter[grp]=${grp}`)).find((r) => r.name === "Zed");
  assert.equal(await why(owner.send("admit", {id: old.id, yes: true})), "ok");
  assert.equal(await join(yan, "Yan"), "waiting");
  assert.equal(await why(owner.send("admit", {id: old.id, yes: true})), "gone");
  assert.equal(await join(yan, "Yan"), "waiting", "nobody let this one in");
  const was = await memberOf("Zed");
  assert.equal(await why(zed.send("leave", {grp})), "ok");
  await set({}, owner);
  assert.equal(await why(owner.send("admit", {id: (await owner.list(`requests?filter[grp]=${grp}`)).find((r) => r.name === "Yan").id, yes: true})), "ok");
  assert.equal(await why(owner.send("expel", {grp, member: was.id, black: true})), "gone");
  assert.ok(await memberOf("Yan"));
});

test("an id of another group leads nowhere", async () => {
  const other = await makeGroup("t-Far3", "遠方");
  const far = await as("t-Far3");
  const member = (await memberOf("Yan")).id;
  await act(owner, "expel", "Yan", {black: true});
  await join(await as("t-Zed3"), "Zed");
  const zed = (await memberOf("Zed")).id;
  const black = (await owner.list(`blacks?filter[grp]=${grp}`)).find((b) => b.name === "Yan");
  for (const [path, more] of [["expel", {}], ["helper", {on: true}], ["trust", {on: true}], ["nopost", {on: true}], ["handover", {}]] as const) assert.equal(await why(far.send(path, {grp: other.grp, member: zed, ...more})), "gone", path);
  assert.equal(await why(far.send("unblack", {grp: other.grp, id: black.id})), "gone");
  assert.equal((await memberOf("Zed")).role, "member");
  assert.ok((await owner.list(`blacks?filter[grp]=${grp}`)).some((b) => b.id === black.id));
  assert.ok(member < zed);
});

test("nobody saves over settings they have not seen", async () => {
  const [mine] = (await owner.list("owned?limit=200")).filter((g) => g.id === grp);
  const was = {name: mine.grp_name, mark: mine.mark, photo: mine.photo, review: !!mine.review, posting: mine.posting, own_max: mine.own_max, labels: JSON.parse(mine.labels)};
  assert.equal(await set({review: true}, owner), "ok");
  assert.equal(await set({name: "只改名字", was}, owner), "changed");
  const now = (await owner.list("owned?limit=200")).find((g) => g.id === grp);
  assert.deepEqual([now.review, now.grp_name], [1, "管理測試"]);
});

test("nobody gets off the black list by deleting the account", async () => {
  const yan = await as("t-Yan3", TRAIL);
  const {auth_token} = (await yan.read("/api/auth/v1/status")).data;
  const gone = await get(`${TRAIL}/api/auth/v1/delete`, {method: "DELETE", headers: {authorization: `Bearer ${auth_token}`}});
  assert.ok(gone.status >= 400, String(gone.status));
  assert.equal(await join(await as("t-Yan3"), "Yan"), "blocked");
});
