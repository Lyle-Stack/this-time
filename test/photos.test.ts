import assert from "node:assert/strict";
import {test} from "node:test";

import {as, get, JPEG, put, SITE, TRAIL} from "./site.ts";

for (const [where, base] of [["the site", SITE], ["the database itself", TRAIL]]) {
  test(`a picture goes in, and whoever knows its address sees it: ${where}`, async () => {
    const jay = await as("jay", base);
    const {status, id} = await put(jay, JPEG);
    assert.equal(status, 200);
    const res = await get(`${base}/img/${id}.jpg`);
    assert.equal(res.status, 200);
    assert.deepEqual([res.headers.get("content-type"), res.headers.get("x-content-type-options")], ["image/jpeg", "nosniff"]);
    assert.ok(Buffer.from(await res.arrayBuffer()).equals(JPEG));
  });

  test(`nobody lists pictures, puts one in for somebody else, or something that is none: ${where}`, async () => {
    const [jay, mei, nobody] = [await as("jay", base), await as("mei", base), await as(undefined, base)];
    assert.ok((await jay.read("/api/records/v1/photos")).status >= 400);
    const [{id: other}] = await mei.list("me");
    assert.ok((await put(jay, JPEG, {user: other})).status >= 400);
    assert.ok((await put(jay, JPEG, {made: "9000000000000"})).status >= 400);
    assert.ok((await put(jay, Buffer.from("<script>alert(1)</script>"))).status >= 400);
    assert.ok((await put(jay, Buffer.concat([JPEG, Buffer.alloc(1_100_000)]))).status >= 400, "too large");
    assert.ok((await put(nobody, JPEG, {user: other})).status >= 400);
    assert.equal((await get(`${base}/img/${"0".repeat(32)}.jpg`)).status, 404);
    assert.ok((await get(`${base}/img/..%2Fsecret`)).status >= 400);
  });
}

test("nobody fills the disk with pictures", async () => {
  const plain = await as("plain");
  const done = await Promise.all(Array.from({length: 24}, () => put(plain, JPEG)));
  assert.equal(done.filter((d) => d.status === 200).length, 20);
});
