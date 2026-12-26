import {servers} from "./servers.ts";

// Runs in Node: Cloudflare's part of Vite refuses Bun. A test hands its own ports over and waits for the word.
const {log, stop} = await servers(JSON.parse(process.argv[2] ?? "{}"));
let isEnding = false;
const end = () => {
  if (isEnding) return;
  isEnding = true;
  void stop().finally(() => process.exit());
};
process.on("SIGINT", end).on("SIGTERM", end).on("disconnect", end);
console.log("Site http://localhost:5173   Database admin http://127.0.0.1:24001/_/admin/");
const first = (await log()).match(/password: '([^']+)'/);
if (first) console.log(`Admin of the database: admin@localhost, password ${first[1]}`);
process.send?.("ready");
