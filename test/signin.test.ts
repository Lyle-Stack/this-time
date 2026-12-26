import assert from "node:assert/strict";
import {test} from "node:test";

import {SECRET} from "../dev/secret.ts";

import {get, jar, signIn, SITE, TRAIL} from "./site.ts";

const status = async (cookie: string) => {
  const res = await get(`${SITE}/api/auth/v1/status`, {headers: {cookie}});
  const token = res.ok ? ((await res.json()) as {auth_token: string | null}).auth_token : null;

  return token ? (JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()) as {sub: string}) : undefined;
};

test("LINE's token becomes a session, for the same person every time", async () => {
  const first = await signIn("jay");
  assert.equal(first.status, 200);
  assert.equal(((await first.json()) as {name: string}).name, "Jay Chen");
  assert.ok(first.headers.getSetCookie().every((c) => c.includes("HttpOnly") && c.includes("SameSite")));
  const [jay, again, min] = [await status(jar(first)), await status(jar(await signIn("jay"))), await status(jar(await signIn("min")))];
  assert.ok(jay && min);
  assert.equal(again?.sub, jay.sub);
  assert.notEqual(min.sub, jay.sub);
});

test("the session goes on after the short key ran out, until signing out", async () => {
  const cookie = jar(await signIn("jay"));
  await new Promise((r) => setTimeout(r, 3500));
  assert.ok(await status(cookie));
  assert.ok((await get(`${SITE}/api/auth/v1/logout`, {headers: {cookie}})).status < 400);
  assert.equal(await status(cookie), undefined);
});

test("refuses what LINE does not vouch for", async () => {
  assert.equal((await signIn("nobody")).status, 401);
  assert.equal((await signIn(7)).status, 400);
  assert.equal((await signIn("jay", "https://example.com")).status, 403);
  assert.equal((await signIn("down")).status, 502);
});

test("the site passes on nothing else of Trailbase", async () => {
  for (const path of ["/api/auth/v1/login", "/api/auth/v1/register", "/api/auth/v1/oauth/oidc0/login", "/api/auth/v1/status/../login", "/api/_admin/user", "/api/healthcheck"]) {
    assert.equal((await get(SITE + path, {method: "POST"})).status, 404, path);
  }
});

test("Trailbase itself lets nobody in without the Worker", async () => {
  assert.ok((await get(`${TRAIL}/_/admin/`)).status >= 400);
  assert.ok((await get(`${TRAIL}/api/_admin/config`)).status >= 400);
  const register = await get(`${TRAIL}/api/auth/v1/register`, {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({username: "someone", password: "long-enough-1A", password_repeat: "long-enough-1A"})});
  assert.ok(register.status >= 400, `register ${register.status}`);

  const start = await get(`${TRAIL}/api/auth/v1/oauth/oidc0/login?redirect_uri=/`);
  const state = new URL(start.headers.get("location")!).searchParams.get("state")!;
  const forged = await get(`${TRAIL}/api/auth/v1/oauth/oidc0/callback?code=made.up&state=${state}`, {headers: {cookie: jar(start)}});
  assert.ok(forged.status >= 400);
  assert.ok(!jar(forged).includes("auth_token=ey"));
});

test("only Trailbase can ask who a code belongs to", async () => {
  const ask = (secret: string) => get(`${SITE}/line/token`, {method: "POST", headers: {authorization: `Basic ${btoa(`trailbase:${secret}`)}`}, body: new URLSearchParams({code: "made.up", code_verifier: "x"})});
  assert.equal((await ask("wrong")).status, 401);
  assert.equal((await ask("undefined")).status, 401);
  assert.equal((await ask(SECRET)).status, 400);
  assert.equal((await get(`${SITE}/line/user`, {headers: {authorization: "Bearer made.up"}})).status, 401);
});
