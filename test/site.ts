import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";

import {clockText, dayStart} from "../days.ts";
import type {Name} from "../dev/people.ts";

export const [PORT, API] = [25273, 24100];
export const SITE = `http://localhost:${PORT}`;
/** The database itself, past the site */
export const TRAIL = `http://127.0.0.1:${API}`;

export const get = (url: string, init: RequestInit = {}) => fetch(url, {redirect: "manual", signal: AbortSignal.timeout(8000), ...init});
export const signIn = (idToken: unknown, origin = SITE) => get(`${SITE}/line/session`, {method: "POST", headers: {origin, "content-type": "application/json"}, body: JSON.stringify({idToken})});
export const jar = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

export const wasEvent = (e: any) => e && {...e, asks: JSON.parse(e.asks), fields: JSON.parse(e.fields), photos: JSON.parse(e.photos)};
export const wasGroup = (g: any) => g && {name: g.grp_name, mark: g.mark, photo: g.photo, review: !!g.review, posting: g.posting, own_max: g.own_max, labels: JSON.parse(g.labels)};
/** The short name of a no, or "ok"; a page that broke is neither */
export const why = async (answer: Promise<{status: number; data: any}>) => {
  const {status, data} = await answer;

  return (data?.error as string) ?? (status === 200 ? "ok" : String(status));
};

/** One person at the site, or at the database itself */
export async function as(who: Name | undefined, base = SITE) {
  const cookie = who ? jar(await signIn(who)) : "";
  const read = async (path: string) => {
    const res = await get(base + path, {headers: {cookie}});

    return {status: res.status, data: (await res.json().catch(() => undefined)) as any};
  };

  /** [] when the answer is a no; anything else that went wrong is no empty list */
  const list = async (api: string): Promise<any[]> => {
    const {status, data} = await read(`/api/records/v1/${api}`);
    assert.ok(status === 200 || status === 401 || status === 403, `${api} answered ${status}`);

    return data?.records ?? [];
  };

  return {
    cookie,
    base,
    read,
    list,
    /** Adds what every page sends along: a key for what it opens, and what it had before it changed something */
    send: async (path: string, body: Record<string, unknown>, origin = SITE) => {
      const more: Record<string, unknown> = {};
      if (path === "open") more.key = crypto.randomUUID();
      if (path === "edit") more.was = wasEvent((await list(`events?filter[id]=${body.event}`))[0]);
      if (path === "settings") more.was = wasGroup((await list("my_groups?limit=200")).find((g) => g.grp === body.grp) ?? (await list("owned?limit=200")).find((g) => g.id === body.grp));
      const res = await get(`${base}/app/${path}`, {method: "POST", headers: {cookie, origin, "content-type": "application/json"}, body: JSON.stringify({...more, ...body})});

      return {status: res.status, data: (await res.json().catch(() => undefined)) as any};
    },
  };
}

/** Asks for a group and gives the yes */
export async function makeGroup(who: Name, name: string) {
  assert.equal((await (await as(who)).send("apply", {name, who: "羽球團", why: "打球"})).status, 200);
  const owner = await as("owner");
  const {records} = (await owner.read("/app/owner/applications")).data;
  const {status, data} = await owner.send("decide", {id: records.find((a: any) => a.name === name).id, yes: true});
  assert.equal(status, 200);
  const [{code}] = (await (await as(who)).list("invites")).filter((i) => i.grp === data.grp);

  return {grp: data.grp as number, code: code as string};
}

/** As large as a picture gets */
export const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]), Buffer.from(Array.from({length: 200_000}, (_, i) => (i * 7) % 251))]);
/** Puts a picture in the way the page does */
export async function put(who: Awaited<ReturnType<typeof as>>, bytes: Buffer, more: Record<string, string> = {}) {
  const form = new FormData();
  form.set("user", (await who.list("me"))[0]?.id ?? "");
  form.set("file", new Blob([new Uint8Array(bytes)], {type: "image/jpeg"}), "a.jpg");
  for (const [k, v] of Object.entries(more)) form.set(k, v);
  const res = await get(`${who.base}/api/records/v1/photos`, {method: "POST", headers: {cookie: who.cookie, origin: SITE}, body: form});
  const {ids} = ((await res.json().catch(() => null)) ?? {}) as {ids?: string[]};

  return {status: res.status, id: ids ? Buffer.from(ids[0], "base64url").toString("hex") : ""};
}

const HOUR = 36e5;
/** A form as the page sends it. `from` and `to` are hours from now; without them the event has no time and is in ten days. */
export function form(more: Record<string, unknown> = {}, from?: number, to?: number) {
  const time = (hours: number) => {
    const at = Date.now() + hours * HOUR;
    const [hour, minute] = clockText(at).split(":").map(Number);

    return {day: dayStart(at), hour, minute};
  };
  const [a, b] = [time(from ?? 240), to === undefined ? undefined : time(to)];

  return {
    title: "週日羽球團", day: a.day, last_day: b && b.day > a.day ? b.day : null, hour: from === undefined ? null : a.hour, minute: from === undefined ? null : a.minute, end_hour: b?.hour ?? null, end_minute: b?.minute ?? null,
    place: "河岸國中體育館", map: null, meet: null, max: 4, wait_max: 4, min: null, fee: "free", amount: null, fee_note: null, text: null, mates: null, leave_hours: 3, confirm_hours: 3, asks: [], fields: [], photos: [], ...more,
  };
}

type Person = Awaited<ReturnType<typeof as>>;
export const eventsOf = (who: Person, grp: number) => who.list(`events?filter[grp]=${grp}&order=id&limit=200`);
/** Opens one event and gives its row */
export async function open(who: Person, grp: number, ...f: Parameters<typeof form>) {
  const {status, data} = await who.send("open", {grp, ...form(...f)});
  assert.equal(status, 200, data?.error);

  return (await eventsOf(who, grp)).find((e) => e.code === data.codes[0]);
}
/** Who comes and who waits, in order, each with their friends */
export async function lists(who: Person, event: number) {
  const all = (await who.list(`parties?filter[event]=${event}&limit=200`)).sort((a, b) => a.since - b.since || a.id - b.id);
  const names = (waits: number) => all.filter((p) => p.waits === waits).map((p) => [p.name, ...JSON.parse(p.friends).map((f: {name: string}) => f.name)].join("+"));

  return {in: names(0), waiting: names(1), all};
}
export const friends = (...names: string[]) => names.map((name) => ({name, answers: {}}));

/** The admin page of the database, for what no page of this app can bring about: time that has passed, and the hourly job */
export async function boss() {
  const at = `http://127.0.0.1:${API + 1}/api`;
  // Written once, to the error output, when the database is made
  const log = spawnSync("docker", ["logs", "this-time-test-trail-1"], {encoding: "utf8"});
  const password = /password: '([^']+)'/.exec(log.stdout + log.stderr)![1];
  const key = await (await get(`${at}/auth/v1/login`, {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({email: "admin@localhost", password})})).json() as {auth_token: string; csrf_token: string};
  const call = async (path: string, body?: object) => {
    const res = await get(`${at}/_admin/${path}`, {method: body ? "POST" : "GET", headers: {authorization: `Bearer ${key.auth_token}`, "csrf-token": key.csrf_token, "content-type": "application/json"}, body: body && JSON.stringify(body)});
    const said = await res.text();
    assert.ok(res.ok, `${path} ${res.status} ${said}`);

    return said ? JSON.parse(said) : undefined;
  };

  return {
    sql: async (query: string) => (await call("query", {query})).rows as unknown[][],
    tidy: async () => call("job/run", {id: (await call("jobs")).jobs.find((j: {name: string}) => /tidy/.test(j.name)).id}),
  };
}
