import {existsSync, readFileSync, writeFileSync} from "node:fs";
import {join} from "node:path";

import {createServer} from "vite";

import {lineServer} from "./line-server.ts";
import {SECRET} from "./secret.ts";
import {trail} from "./trail.ts";

/** Everything on this computer: the database in Docker, the site, and a pretend LINE */
// Windows hands out ports from 1024 up to any program that asks, so ours lie above those
export async function servers({name = "this-time", port = 5173, api = 24000, line = 24010, seconds, isTest = false}: {name?: string; port?: number; api?: number; line?: number; seconds?: number; isTest?: boolean} = {}) {
  const [file, vars] = [join(import.meta.dirname, "../.dev.vars"), `BRIDGE_SECRET=${SECRET}\n`];
  // Writing it again would restart another site that is running
  if (!existsSync(file) || readFileSync(file, "utf8") !== vars) writeFileSync(file, vars);
  process.env.DEV_API_ORIGIN = `http://127.0.0.1:${api}`;
  process.env.DEV_LINE_API = `http://127.0.0.1:${line}`;
  const db = trail({name, api, port, seconds});
  if (isTest) await db.wipe();
  await db.start();
  const pretend = lineServer(line);
  const site = await createServer({server: {port}, cacheDir: `node_modules/.vite/${name}`});
  await site.listen();

  return {
    log: db.log,
    stop: async () => {
      pretend.close();
      await site.close();
      await (isTest ? db.wipe() : db.stop());
    },
  };
}
