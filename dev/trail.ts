import {execFile} from "node:child_process";
import {join} from "node:path";
import {promisify} from "node:util";

import {PEOPLE} from "./people.ts";
import {SECRET} from "./secret.ts";

const run = promisify(execFile);

/** The database in Docker, from the same compose.yml as on the server. Every name has its own data. */
export function trail({name, api, port, seconds = 3600}: {name: string; api: number; port: number; seconds?: number}) {
  const env = {
    ...process.env,
    IMAGE: `${name}-trail`,
    BRIDGE_SECRET: SECRET,
    SITE_OWNERS: PEOPLE.owner.sub,
    API_PORT: `${api}`,
    ADMIN_PORT: `${api + 1}`,
    SITE: `http://localhost:${port}`,
    SITE_FROM_INSIDE: `http://host.docker.internal:${port}`,
    KEY_SECONDS: `${seconds}`,
  };
  const compose = async (...args: string[]) => {
    const {stdout} = await run("docker", ["compose", "-p", name, "-f", "compose.yml", "-f", "dev/compose.yml", ...args], {cwd: join(import.meta.dirname, ".."), env});

    return stdout;
  };

  return {
    start: async () => {
      await run("docker", ["info"]).catch(() => {throw new Error("Docker is not running. Open Docker Desktop first.");});
      await compose("up", "-d", "--build");
      for (let i = 0; i < 100; i++) {
        if (await fetch(`http://127.0.0.1:${api}/api/healthcheck`).then((r) => r.ok, () => false)) return;
        await new Promise((r) => setTimeout(r, 200));
      }
      throw new Error(`Trailbase does not answer:\n${await compose("logs", "--tail", "30")}`);
    },
    stop: () => compose("stop", "-t", "3"),
    /** Throws the data away as well */
    wipe: () => compose("down", "-v", "-t", "3"),
    log: () => compose("logs"),
  };
}
