import assert from "node:assert/strict";
import {test} from "node:test";

import {read, same, write} from "../worker/ticket.ts";

test("a note is good for its own purpose, secret and time only", async () => {
  const note = await write("code", {sub: "小明"}, "one");
  assert.equal((await read<{sub: string}>("code", note, "one"))?.sub, "小明");
  assert.equal(await read("access", note, "one"), undefined);
  assert.equal(await read("code", note, "two"), undefined);
  assert.equal(await read("code", await write("code", {}, "one", -1), "one"), undefined);
  assert.equal(await read("code", `${btoa(JSON.stringify({sub: "x", kind: "code", until: 1e15}))}.${note.split(".")[1]}`, "one"), undefined);
  for (const bad of ["", ".", "a.b.c", "小明.小明"]) assert.equal(await read("code", bad, "one"), undefined);
});

test("compares two texts", async () => {
  assert.equal(await same("a", "a"), true);
  assert.equal(await same("a", "b"), false);
  assert.equal(await same("", "b"), false);
});
