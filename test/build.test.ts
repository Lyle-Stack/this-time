import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync, readdirSync} from "node:fs";
import {join} from "node:path";
import {test} from "node:test";

import {CHANNEL_ID, LIFF_ID} from "../config.ts";
import {API} from "../site.ts";

const root = join(import.meta.dirname, "..");

test("a build asks the real LINE and holds none of the pretend one", {timeout: 60_000}, () => {
  execFileSync("bun", ["run", "vite", "build", "--logLevel", "error"], {cwd: root, stdio: "pipe"});
  const out = join(root, ".cloudflare/output/v1");
  const read = (f: string) => readFileSync(join(out, f), "utf8");
  const text = readdirSync(out, {recursive: true, encoding: "utf8"}).filter((f) => /\.(js|json|html)$/.test(f)).map(read).join("\n");
  for (const fake of ["pretend-line", "假的 LINE", "Ming Wang", "only-for-this-computer", "127.0.0.1:24"]) assert.ok(!text.includes(fake), fake);
  assert.ok(text.includes(LIFF_ID));
  // One is in React itself; each component the React Compiler took on has more
  assert.ok(text.split("memo_cache_sentinel").length > 100, "built without the React Compiler");
  assert.ok(read("workers/default/assets/_headers").includes("immutable"));
  assert.ok(read("workers/default/bundle/index.js").includes(CHANNEL_ID));
  const {env} = JSON.parse(read("workers/default/worker.config.json")) as {env: Record<string, {value?: string}>};
  assert.deepEqual([env.API_ORIGIN.value, env.LINE_API.value, env.BRIDGE_SECRET.value], [API, "https://api.line.me", undefined]);
});
