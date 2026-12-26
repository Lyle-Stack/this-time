import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {join} from "node:path";

import {afterAll, beforeAll} from "bun:test";

import {API, PORT} from "./site.ts";

/** One database, site and pretend LINE for all test files; bunfig.toml loads this first */
let site: ReturnType<typeof spawn>;

beforeAll(async () => {
  const options = {name: "this-time-test", port: PORT, api: API, line: 24110, seconds: 2, isTest: true};
  site = spawn("node", ["dev/start.ts", JSON.stringify(options)], {cwd: join(import.meta.dirname, ".."), stdio: ["ignore", "ignore", "inherit", "ipc"], serialization: "json"});
  const [word] = await Promise.race([once(site, "message"), once(site, "exit")]);
  assert.equal(word, "ready");
}, 60_000);
afterAll(async () => {
  if (site.exitCode !== null) return;
  site.disconnect();
  await once(site, "exit");
}, 60_000);
