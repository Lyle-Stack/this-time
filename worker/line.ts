import type {Env} from "./env.ts";

import {CHANNEL_ID} from "../config.ts";

import {challengeOf, read, same, write} from "./ticket.ts";

/**
 * Trailbase signs people in by sending the browser to another site and back. LINE does not promise that this works
 * inside its own browser, where LIFF hands out an ID token instead. So this Worker stands in for the other site:
 *
 *   page  -- ID token -->  /line/session  -- is it real? -->  LINE
 *                          /line/session  -- login, callback with a code -->  Trailbase
 *                                            /line/token, /line/user  <-- who is this code? --  Trailbase
 *   page  <-- Trailbase's own session cookies --
 */
const OAUTH = "/api/auth/v1/oauth/oidc0";
const CLIENT = "trailbase";

interface Who {
  sub: string;
  picture?: string;
}

const no = (status: number, error: string) => Response.json({error}, {status, headers: {"cache-control": "no-store"}});

/** Only LINE's own answer counts, never what the page says about itself */
async function askLine(idToken: string, env: Env) {
  const res = await fetch(`${env.LINE_API}/oauth2/v2.1/verify`, {method: "POST", body: new URLSearchParams({id_token: idToken, client_id: CHANNEL_ID})});
  if (res.status >= 500 || res.status === 429) throw new Error(`LINE answered ${res.status}`);
  if (!res.ok) return undefined;
  const t = (await res.json()) as {iss: string; aud: string; sub: string; name?: string; picture?: string};

  return t.iss === "https://access.line.me" && t.aud === CHANNEL_ID && t.sub ? t : undefined;
}

const cookiesOf = (res: Response) => res.headers.getSetCookie();

async function session(request: Request, url: URL, env: Env) {
  if (request.method !== "POST" || request.headers.get("origin") !== url.origin) return no(403, "origin");
  const {idToken} = (await request.json().catch(() => ({}))) as {idToken?: unknown};
  if (typeof idToken !== "string") return no(400, "token");
  const line = await askLine(idToken, env);
  if (!line) return no(401, "expired");

  const start = await fetch(`${env.API_ORIGIN}${OAUTH}/login?redirect_uri=/`, {redirect: "manual"});
  const asked = new URL(start.headers.get("location") ?? "", url).searchParams;
  const [state, challenge] = [asked.get("state"), asked.get("code_challenge")];
  if (!state || !challenge) throw new Error(`Trailbase login answered ${start.status}`);

  const code = await write("code", {sub: line.sub, picture: line.picture, challenge}, env.BRIDGE_SECRET);
  const done = await fetch(`${env.API_ORIGIN}${OAUTH}/callback?${new URLSearchParams({code, state})}`, {
    redirect: "manual",
    headers: {cookie: cookiesOf(start).map((c) => c.split(";")[0]).join("; ")},
  });
  const cookies = cookiesOf(done).filter((c) => /^(auth|refresh)_token=[^;]/.test(c));
  if (cookies.length !== 2) throw new Error(`Trailbase callback answered ${done.status}`);

  // What LINE says about this person goes to the database, signed, so that nobody can write their own
  const [key] = cookies.map((c) => c.split(";")[0]).filter((c) => c.startsWith("auth_token="));
  const {sub: user} = JSON.parse(atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as {sub: string};
  const note = await write("person", {user, sub: line.sub, name: line.name, picture: line.picture}, env.BRIDGE_SECRET);
  const kept = await fetch(`${env.API_ORIGIN}/app/person`, {method: "POST", headers: {cookie: key, "content-type": "application/json"}, body: JSON.stringify({note})});
  if (!kept.ok) throw new Error(`Keeping the person answered ${kept.status}`);

  const answer = Response.json({sub: line.sub, name: line.name, picture: line.picture}, {headers: {"cache-control": "no-store"}});
  for (const c of cookies) answer.headers.append("set-cookie", c);

  return answer;
}

async function token(request: Request, env: Env) {
  const given = request.headers.get("authorization") ?? "";
  if (request.method !== "POST" || !(await same(given, `Basic ${btoa(`${CLIENT}:${env.BRIDGE_SECRET}`)}`))) return no(401, "invalid_client");
  const form = new URLSearchParams(await request.text());
  const who = await read<Who & {challenge: string}>("code", form.get("code") ?? "", env.BRIDGE_SECRET);
  if (!who || who.challenge !== (await challengeOf(form.get("code_verifier") ?? ""))) return no(400, "invalid_grant");

  return Response.json({access_token: await write("access", {sub: who.sub, picture: who.picture}, env.BRIDGE_SECRET), token_type: "Bearer", expires_in: 60}, {headers: {"cache-control": "no-store"}});
}

async function user(request: Request, env: Env) {
  const who = await read<Who>("access", (request.headers.get("authorization") ?? "").replace(/^Bearer /, ""), env.BRIDGE_SECRET);

  return who ? Response.json({sub: who.sub, picture: who.picture}, {headers: {"cache-control": "no-store"}}) : no(401, "invalid_token");
}

export async function line(request: Request, url: URL, env: Env) {
  try {
    if (!env.BRIDGE_SECRET) throw new Error("BRIDGE_SECRET is missing");
    if (url.pathname === "/line/session") return await session(request, url, env);
    if (url.pathname === "/line/token") return await token(request, env);
    if (url.pathname === "/line/user") return await user(request, env);
  } catch (e) {
    console.error(url.pathname, e instanceof Error ? e.message : e);

    return no(502, "busy");
  }

  return no(404, "not found");
}
