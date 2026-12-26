import assert from "node:assert/strict";
import {test} from "node:test";

import {SECRET} from "../dev/secret.ts";
import {write} from "../worker/ticket.ts";

import {as, get, makeGroup, SITE, TRAIL} from "./site.ts";

let a: {grp: number; code: string};
let b: {grp: number; code: string};

test("a yes of the site owner makes the group, its admin and its link", async () => {
  a = await makeGroup("min", "週三桌球團");
  b = await makeGroup("mei", "登山團");
  const min = await as("min");
  assert.deepEqual((await min.list("my_groups")).map((g) => [g.grp, g.grp_name, g.role]), [[a.grp, "週三桌球團", "admin"]]);
  assert.equal((await min.list("my_application")).length, 0);
  assert.match(a.code, /^[2-9a-z]{12}$/);
  assert.notEqual(a.code, b.code);
});

test("a link shows the group, and joining needs a login", async () => {
  const nobody = await as(undefined);
  assert.deepEqual(await nobody.read(`/app/invite/${a.code}`), {status: 200, data: {grp: a.grp, name: "週三桌球團", mark: "sparkles", photo: null, review: 0}});
  assert.equal((await nobody.read("/app/invite/wrong")).status, 404);
  assert.equal((await nobody.send("join", {code: a.code, name: "小明"})).status, 401);
  assert.equal((await (await as("jay")).send("join", {code: "wrong", name: "小明"})).status, 404);
});

test("joining twice changes nothing, and everybody in the group sees who is in it", async () => {
  const jay = await as("jay");
  assert.deepEqual(await jay.send("join", {code: a.code, name: " 阿傑 "}), {status: 200, data: {grp: a.grp, state: "in"}});
  assert.equal((await jay.send("join", {code: a.code, name: "別的名字"})).status, 200);
  assert.deepEqual((await jay.list("members?order=id")).map((m) => [m.name, m.line, m.role]), [["Ming Wang Taipei", "Ming Wang Taipei", "admin"], ["阿傑", "Jay Chen", "member"]]);
});

for (const [where, base] of [["the site", SITE], ["the database itself", TRAIL]]) {
  test(`one group sees nothing of another: ${where}`, async () => {
    const [jay, mei, nobody, owner] = [await as("jay", base), await as("mei", base), await as(undefined, base), await as("owner", base)];
    assert.ok((await mei.list("members")).every((m) => m.grp === b.grp));
    assert.equal((await mei.list(`members?filter[grp][$eq]=${a.grp}`)).length, 0);
    assert.deepEqual((await mei.list("my_groups")).map((g) => g.grp), [b.grp]);
    assert.equal((await jay.list("invites")).length, 0, "a plain member cannot read the link");
    assert.equal((await mei.list("invites")).length, 1);
    assert.equal((await owner.list("my_groups")).length, 0, "the site owner is in no group");
    assert.deepEqual([(await owner.list(`members?filter[grp]=${a.grp}`)).length, (await owner.list("owned")).length > 1], [2, true], "and may look into every one");
    for (const who of [jay, mei, nobody]) assert.equal((await who.list("owned")).length, 0);
    for (const api of ["me", "my_groups", "owned", "members", "invites", "requests", "blacks", "my_application"]) assert.equal((await nobody.list(api)).length, 0, api);
    for (const api of ["person", "grp", "member", "invite", "application", "request", "black", "may", "_user"]) assert.ok((await mei.read(`/api/records/v1/${api}`)).status >= 400, api);
  });

  test(`nobody writes past the endpoints: ${where}`, async () => {
    const jay = await as("jay", base);
    const [me] = (await jay.list("members")).filter((m) => m.name === "阿傑");
    const headers = {cookie: jay.cookie, origin: SITE, "content-type": "application/json"};
    for (const [method, path, body] of [
      ["PATCH", `members/${me.id}`, {role: "admin"}], ["PATCH", `me/${me.user}`, {owner: 1, line: "假名"}], ["PATCH", `my_groups/${me.id}`, {role: "admin"}],
      ["POST", "members", {grp: b.grp, user: me.user, name: "x", role: "admin", joined: 1}], ["DELETE", `members/${me.id}`, {}], ["PATCH", `invites/${a.grp}`, {code: "mine"}],
    ] as const) assert.ok((await get(`${base}/api/records/v1/${path}`, {method, headers, body: JSON.stringify(body)})).status >= 400, `${method} ${path}`);
    assert.equal((await jay.list("members")).find((m) => m.id === me.id).role, "member");
  });

  test(`only the site owner decides: ${where}`, async () => {
    const [mei, min] = [await as("mei", base), await as("min", base)];
    assert.equal((await mei.read("/app/owner/applications")).status, 403);
    assert.equal((await min.send("decide", {id: 1, yes: true})).status, 403);
    assert.equal((await min.send("invite", {grp: b.grp})).status, 403, "the admin of one group cannot reset the link of another");
    assert.equal((await (await as("jay", base)).send("invite", {grp: a.grp})).status, 403);
  });

  test(`nobody writes their own LINE name: ${where}`, async () => {
    const jay = await as("jay", base);
    const user = (await jay.list("me"))[0].id;
    const mei = (await (await as("mei")).list("me"))[0].id;
    const forged = {user, sub: "U00000000000000000000000000owner0", name: "站長"};
    for (const note of ["", "a.b", await write("person", forged, "wrong"), await write("access", forged, SECRET), await write("person", {...forged, user: mei}, SECRET), await write("person", forged, SECRET, -1)]) {
      assert.equal((await jay.send("person", {note})).status, 403);
    }
    assert.deepEqual((await jay.list("me")).map((m) => [m.line, m.owner]), [["Jay Chen", 0]]);
  });
}

test("a long list comes in parts", async () => {
  const jay = await as("jay");
  const parts = await Promise.all([0, 1, 2].map((n) => jay.list(`members?filter[grp]=${a.grp}&order=id&limit=1&offset=${n}`)));
  assert.deepEqual(parts.map((p) => p.map((m) => m.name)), [["Ming Wang Taipei"], ["阿傑"], []]);
  for (const part of ["me?order=id", "my_groups?order=id", "my_application?order=id", "invites?order=grp"]) assert.equal((await jay.read(`/api/records/v1/${part}&limit=200&offset=0`)).status, 200, part);
});

test("another site cannot act for someone who is signed in", async () => {
  assert.equal((await (await as("jay")).send("leave", {grp: a.grp}, "https://example.com")).status, 403);
});

test("names are checked", async () => {
  const jay = await as("jay");
  for (const name of ["", "   ", "一".repeat(21), 5, null]) assert.equal((await jay.send("rename", {grp: a.grp, name})).status, 400, String(name));
  assert.equal((await jay.send("rename", {grp: b.grp, name: "阿傑"})).status, 403);
  assert.equal((await jay.send("rename", {grp: a.grp, name: "👨‍👩‍👧 阿傑'; DROP TABLE grp"})).status, 400);
  assert.equal((await jay.send("rename", {grp: a.grp, name: "O'阿傑"})).status, 200);
  assert.ok((await jay.list("members")).some((m) => m.name === "O'阿傑"));
});

test("a new link ends the old one", async () => {
  assert.equal((await (await as("min")).send("invite", {grp: a.grp})).status, 200);
  assert.equal((await (await as(undefined)).read(`/app/invite/${a.code}`)).status, 404);
  assert.equal((await (await as("plain")).send("join", {code: a.code, name: "晚來的人"})).status, 404);
  assert.equal((await (await as("jay")).list("members")).length, 2, "whoever is in stays in");
});

test("members leave by themselves, the admin cannot", async () => {
  const jay = await as("jay");
  assert.equal((await jay.send("leave", {grp: a.grp})).status, 200);
  assert.equal((await jay.list("members")).length, 0);
  assert.deepEqual(await (await as("min")).send("leave", {grp: a.grp}), {status: 409, data: {error: "admin"}});
});

test("one application at a time; a no can still become a yes", async () => {
  const ask = {name: "週末咖啡", who: "小明的同事", why: "喝咖啡"};
  const plain = await as("plain");
  assert.equal((await plain.send("apply", {...ask, who: ""})).status, 400);
  assert.equal((await plain.send("apply", ask)).status, 200);
  assert.deepEqual(await plain.send("apply", ask), {status: 409, data: {error: "twice"}});
  const owner = await as("owner");
  const [{id}] = (await owner.read("/app/owner/applications")).data.records;
  assert.equal((await owner.send("decide", {id, yes: false})).status, 200);
  assert.ok((await plain.list("my_application"))[0].declined > 0);
  assert.equal((await owner.send("decide", {id, yes: true})).status, 200);
  assert.deepEqual(await owner.send("decide", {id, yes: true}), {status: 404, data: {error: "gone"}});
  const [group] = await owner.list("owned?order=-id");
  assert.deepEqual([group.grp_name, group.members, group.live, group.admin_line], ["週末咖啡", 1, 0, "住在隔壁巷子的王大明先生和他的家人們 SuperLongName"]);
});

test("reading and writing go on after the short key ran out", async () => {
  const min = await as("min");
  await new Promise((r) => setTimeout(r, 3500));
  assert.equal((await min.read("/api/records/v1/my_groups")).status, 200);
  assert.equal((await min.send("rename", {grp: a.grp, name: "小明"})).status, 200);
});
