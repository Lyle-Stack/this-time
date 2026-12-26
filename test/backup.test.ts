import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {test} from "node:test";

/** Inside the container of the test database, next to a pretend R2 */
const inside = (command: string, secret = "secret") => {
  const env = {R2_BUCKET: "b", R2_ENDPOINT: "http://127.0.0.1:9999", R2_KEY_ID: "key", R2_SECRET: secret};
  const {status, stdout, stderr} = spawnSync("docker", ["exec", ...Object.entries(env).flatMap(([k, v]) => ["-e", `${k}=${v}`]), "this-time-test-trail-1", "sh", "-c", command], {encoding: "utf8"});

  return {status, text: stdout + stderr};
};

test("the backup holds the databases and the pictures, no keys, and says so when it fails", {timeout: 60_000}, () => {
  inside("mkdir -p /tmp/r2/b; rclone serve s3 --auth-key key,secret --addr 127.0.0.1:9999 /tmp/r2 >/dev/null 2>&1 & sleep 1");
  const done = inside("sh /app/own/backup.sh");
  assert.equal(done.status, 0, done.text);
  const files = inside("tar tzf /tmp/r2/b/this-time-*.tar.gz").text;
  for (const name of ["main.db", "session.db", "own/uploads/"]) assert.ok(files.includes(name), files);
  assert.ok(!/secret|keys/.test(files), files);

  // Trailbase names its copies after the second
  assert.notEqual(inside("sleep 1; sh /app/own/backup.sh", "wrong").status, 0);
  inside("rm -r /tmp/r2");
});
