import {QueryCache, QueryClient, replaceEqualDeep} from "@tanstack/query-core";
import {queryCollectionOptions} from "@tanstack/query-db-collection";
import {createCollection} from "@tanstack/react-db";
import {useCallback, useEffect, useRef, useState, useSyncExternalStore} from "react";

import type {Answers, Ask, Clock, Fee, Times} from "../rules.ts";

import {CONFIG} from "../config.ts";

export type Role = "admin" | "helper" | "member";
export interface MeRow {id: string; line: string; picture: string | null; owner: number}
/** What a page knows about a group, whether the person is in it or looks in as the site owner */
interface Facts {
  grp_name: string;
  mark: string;
  photo: string | null;
  /** 1 when everyone new waits for a yes */
  review: number;
  posting: "staff" | "review" | "free";
  own_max: number;
  labels: string[];
  stopped: number | null;
  /** Events that are not over, and proposals nobody decided about; both count for the limit */
  live: number;
  pending: number;
}
export interface MyGroup extends Facts {id: number; grp: number; name: string; role: Role; no_post: number}
export interface Owned extends Facts {id: number; members: number; admin_name: string; admin_line: string; admin_picture: string | null}
export interface Group extends Facts {
  grp: number;
  /** None for the site owner in a group they never joined */
  mine?: {name: string; role: Role};
  /** What this person may do here; the site owner may do what the admin may */
  runs?: "admin" | "helper";
  canPost: boolean;
}
/** Whoever opens an event is in it, so the site owner has to join first */
export const asMember = (g: MyGroup, isOwner: boolean): Group => ({...g, mine: g, runs: isOwner ? "admin" : g.role === "member" ? undefined : g.role, canPost: isOwner || g.role !== "member" || (g.posting !== "staff" && !g.no_post)});
export const asVisit = (g: Owned): Group => ({...g, grp: g.id, runs: "admin", canPost: false});
export interface Member {id: number; grp: number; user: string; name: string; role: Role; joined: number; line: string; picture: string | null}
export interface Application {id: number; name: string; declined: number | null}
export interface Invite {grp: number; code: string}
interface Somebody {name: string; line: string; picture: string | null}
export interface Asked extends Application {who: string; why: string; sent: number; by: Somebody}
/** Someone with a link of the group who waits for a yes */
export interface Request extends Somebody {id: number; user: string; note: string | null; sent: number; declined: number | null}
export interface Black extends Somebody {id: number; user: string}
/** What everybody with the address sees of an event */
export interface Shown extends Times, Pick<Clock, "start_at" | "end_at" | "canceled"> {
  code: string;
  title: string;
  place: string | null;
  map: string | null;
  meet: string | null;
  max: number;
  wait_max: number;
  min: number | null;
  fee: Fee;
  amount: number | null;
  fee_note: string | null;
  text: string | null;
  fields: [label: string, value: string][];
  /** Heads, friends included */
  joined: number;
  waiting: number;
  photos: string[];
}
export interface EventRow extends Shown, Clock {
  id: number;
  grp: number;
  /** Null when the host was taken out of the group: then helpers and the admin look after it */
  host: string | null;
  host_name: string | null;
  host_line: string | null;
  host_picture: string | null;
  mates: number | null;
  asks: Ask[];
  /** 1 while it waits for a yes, or got a no */
  proposed: number;
  declined: number | null;
  created: number;
}
export interface Friend {id: number; name: string}
/** One sign-up: a person and the friends they bring */
export interface Party extends Somebody {id: number; event: number; user: string; waits: number; since: number; seat: number; friends: Friend[]; /** On the waitlist, 1 for the next one */ place: number}
/** What was filled in for one head, and the mark set for it */
export interface Filled {id: number; event: number; user: string; answers: Answers; label: string | null}
export interface Notice {id: number; event: number; at: number; text: string; name: string}
export interface Log {id: number; event: number; at: number; who: string; what: string}
export interface Trust {id: number; user: string; trusted: number; no_post: number}
/** Someone brought before; an empty name is this person */
export interface OldFriend {id: number; name: string; answers: Answers; used: number}

/** Something said no: the server, or the phone. The message is a short name for the reason. */
export class Refused extends Error {}

/** Some browsers inside other apps have no clipboard at all */
export const copyText = (text: string) => Promise.resolve(navigator.clipboard?.writeText(text) ?? Promise.reject(new Error("no clipboard"))).catch((e: unknown) => {
  console.error(e);
  throw new Refused("copy");
});

const WORDS: Record<string, string> = {
  link: "這個連結不能用了，請向管理員要新的。",
  event: "找不到這個活動，可能已經刪除了。",
  over: "這個活動已經結束或取消了。",
  already: "你已經報名了。",
  notin: "這筆報名已經變動了，請再看一次。",
  taken: "位子不夠了，請看最新的人數。",
  nowait: "候補的名額不夠了。",
  mates: "帶的朋友超過主揪設定的人數了。",
  big: "人數比這個活動能容納的還多。",
  answers: "有必填的欄位還沒填好。主揪可能剛改過，請再檢查一次。",
  late: "退出期限已經過了，請找主揪。",
  hosting: "你還是主揪，要先換主揪或取消活動。",
  turn: "還沒輪到這一位，前面有人可以先補上。",
  heads: "人數不能少於已經報名或候補的人數。",
  past: "時間已經過了，請選之後的時間。",
  live: `這個團體已經有 ${CONFIG.maxLive} 個還沒結束的活動，不能再開。`,
  each: "每個人同時能有的活動已經到上限了。",
  declined: "這個提案已經被婉拒了，可以另外開新的。",
  stopped: "這個團體暫時停用了，請聯繫管理員。",
  photo: "照片要重新加一次。",
  map: "地圖連結要從 Google 地圖按「分享」複製。",
  started: "活動已經開始，不能取消，但可以結束。",
  early: "活動還沒開始，不能結束，但可以取消。",
  full: "團體的數量已經滿了，現在不能開新的。",
  twice: "你已經有一個申請了。",
  gone: "已經有人處理過了，請看最新的內容。",
  text: "內容沒有填好，請再檢查一次。",
  staff: "你現在不能做這件事。",
  owner: "你現在不能做這件事。",
  blocked: "無法加入，請聯繫管理人員。",
  member: "你已經不在這個團體了。",
  admin: "管理員不能退出。",
  changed: "有人剛剛也改過。你改的還在，其他已經換成最新的，請看一次再儲存。",
  rewritten: "有人剛剛也改過這則公告。要用你寫的，請再按一次儲存。",
  larger: "人數上限比候補裡最大的一組還少，那一組會永遠排不到。",
  marked: "已經有人標記收款或簽到了，不能在免費和收費之間切換。",
  movedup: "你剛剛遞補進來了，現在已經報名。還是要退出的話，請再按一次。",
  login: "登入過期了，請再登入一次。",
  copy: "複製不了，請長按文字自己選。",
  uncopied: "複製不了，公告還沒發出去。再按一次就只發布，不複製。",
  share: "沒有傳出去。可以改用複製，再貼到 LINE。",
};
export const wordsFor = (e: unknown) => (e instanceof Refused && WORDS[e.message]) || "沒有成功，請檢查網路再試一次。";

/** Longer than a picture takes with a weak signal. Without an end the page would stay busy for ever. */
const PATIENCE = 30_000;
/** Phones from before 2024 cannot put two signals together: they wait as long as the network does */
const until = (signal?: AbortSignal | null) => ("any" in AbortSignal ? AbortSignal.any([AbortSignal.timeout(PATIENCE), ...(signal ? [signal] : [])]) : signal);

export async function ask<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {...init, signal: until(init?.signal)});
  if (res.ok) return (await res.json()) as T;
  const {error = ""} = (await res.json().catch(() => ({}))) as {error?: string};
  // The database answers a list with a plain 403 when nobody is signed in
  throw res.status < 500 ? new Refused(res.status === 401 || (res.status === 403 && path.startsWith("/api/")) ? "login" : error) : new Error(`${path} answered ${res.status}`);
}

/** Everything this person may see. Lists load when a page needs them, and again when the app comes back to the front. */
export function createData(onSignedOut: () => void) {
  let isOut = false;
  // Several lists hear it at the same time
  const check = (e: unknown) => {
    if (isOut || !(e instanceof Refused && e.message === "login")) return;
    isOut = true;
    onSignedOut();
  };
  const client = new QueryClient({
    queryCache: new QueryCache({onError: check}),
    // Without a network a page should say so, not wait for one
    defaultOptions: {queries: {networkMode: "always", retry: (n, e) => n < 2 && !(e instanceof Refused), retryDelay: 600}},
  });
  /** `json` names the columns that hold a list; `isWatched` looks again by itself while a page shows it */
  const list = <T extends object>(path: string, getKey: (row: T) => string | number, {order = "order=id", json = [], isWatched, onUpdate}: {order?: string; json?: (keyof T)[]; isWatched?: boolean; onUpdate?: (rows: T[]) => Promise<unknown>} = {}) =>
    createCollection(queryCollectionOptions({
      queryKey: [path],
      queryClient: client,
      startSync: false,
      getKey,
      refetchInterval: isWatched ? CONFIG.lookAgain : false,
      onUpdate: onUpdate && (async ({transaction, collection}) => {
        try {
          await onUpdate(transaction.mutations.map((m) => m.modified as T));
        } catch (e) {
          check(e);
          throw e;
        } finally {
          await collection.utils.refetch();
        }
      }),
      queryFn: async ({signal}) => {
        if (path.startsWith("/app/")) return (await ask<{records: T[]}>(path, {signal})).records;
        const all: T[] = [];
        for (;;) {
          const {records} = await ask<{records: T[]}>(`/api/records/v1/${path}${path.includes("?") ? "&" : "?"}${order}&limit=${PART}&offset=${all.length}`, {signal});
          all.push(...records.map((r) => ({...r, ...Object.fromEntries(json.map((key) => [key, JSON.parse(r[key] as string)]))})));
          if (records.length < PART) return all;
        }
      },
    }));
  /** One list for each group or event, made when it is first needed */
  const each = <T,>(make: (key: number) => T) => {
    const made = new Map<number, T>();

    return (key: number) => made.get(key) ?? made.set(key, make(key)).get(key)!;
  };
  const send = <T,>(path: string, body: object) => ask<T>(`/app/${path}`, {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify(body)});

  const eventsOf = each((grp) => list<EventRow>(`events?filter[grp]=${grp}`, (r) => r.id, {json: ["asks", "fields", "photos"], isWatched: true}));
  const partiesOf = each((event) => list<Party>(`parties?filter[event]=${event}`, (r) => r.id, {json: ["friends"], isWatched: true}));
  const answersOf = each((event) => list<Filled>(`answers?filter[event]=${event}`, (r) => r.id, {
    json: ["answers"],
    isWatched: true,
    // The mark shows at once, and goes back when the server says no
    onUpdate: (rows) => send("mark", {event, seats: rows.map((r) => r.id), label: rows[0].label}),
  }));
  const noticesOf = each((event) => list<Notice>(`notices?filter[event]=${event}`, (r) => r.id, {isWatched: true}));
  const logsOf = each((event) => list<Log>(`logs?filter[event]=${event}`, (r) => r.id));
  const mineIn = new Map<string, ReturnType<typeof partiesOf>>();
  /** The sign-ups of one person in one group */
  const mineOf = (grp: number, user: string) => {
    const key = `parties?filter[grp]=${grp}&filter[user]=${encodeURIComponent(user)}`;

    return mineIn.get(key) ?? mineIn.set(key, list<Party>(key, (r) => r.id, {json: ["friends"], isWatched: true})).get(key)!;
  };

  const groups = list<MyGroup>("my_groups", (r) => r.id, {json: ["labels"], isWatched: true});
  /** All groups of the site, for its owner */
  const owned = list<Owned>("owned", (r) => r.id, {json: ["labels"], isWatched: true});

  return {
    eventsOf, partiesOf, answersOf, noticesOf, logsOf, mineOf,
    trustsOf: each((grp) => list<Trust>(`trusts?filter[grp]=${grp}`, (r) => r.id, {isWatched: true})),
    requestsOf: each((grp) => list<Request>(`requests?filter[grp]=${grp}`, (r) => r.id, {isWatched: true})),
    blacksOf: each((grp) => list<Black>(`blacks?filter[grp]=${grp}`, (r) => r.id)),
    friendsOf: each((grp) => list<OldFriend>(`my_friends?filter[grp]=${grp}`, (r) => r.id, {json: ["answers"]})),
    /** Every list that one event shows up in, or is counted in */
    about: (e: {id: number; grp: number}, user: string) => [groups, owned, eventsOf(e.grp), mineOf(e.grp, user), partiesOf(e.id), answersOf(e.id), noticesOf(e.id), logsOf(e.id)],
    me: list<MeRow>("me", (r) => r.id),
    groups,
    owned,
    applications: list<Application>("my_application", (r) => r.id, {isWatched: true}),
    membersOf: each((grp) => list<Member>(`members?filter[grp]=${grp}`, (r) => r.id)),
    inviteOf: each((grp) => list<Invite>(`invites?filter[grp]=${grp}`, (r) => r.grp, {order: "order=grp"})),
    asked: list<Asked>("/app/owner/applications", (r) => r.id, {isWatched: true}),
    /** Changes something, then loads the lists it touches; also after a no, because then this page was out of date */
    send: async <T,>(path: string, body: object, ...touched: {subscriberCount: number; utils: {refetch: () => Promise<unknown>}}[]) => {
      // A list that no page shows now loads when one does
      const refresh = async () => {
        await Promise.all(touched.filter((c) => c.subscriberCount > 0).map((c) => c.utils.refetch()));
        // An event that was just ended is over now, not at the next look at the clock
        tick();
      };
      try {
        const answer = await send<T>(path, body);
        await refresh();

        return answer;
      } catch (e) {
        check(e);
        if (e instanceof Refused) await refresh();
        // The answer got lost, but what was asked for may be done
        else void refresh();
        throw e;
      }
    },
  };
}
/** As many as the server gives at once */
const PART = 1000;
export type Data = ReturnType<typeof createData>;

/** One change at a time, with words for what went wrong */
export function useWork() {
  const [isBusy, setBusy] = useState(false);
  /** At once, not at the next drawing: a fast second press must not send again */
  const isOn = useRef(false);
  const [error, setError] = useState<string>();
  const run = async (work: () => Promise<void>, onNo?: (why: string) => boolean) => {
    if (isOn.current) return;
    isOn.current = true;
    setBusy(true);
    setError(undefined);
    // Not try and finally: the React Compiler leaves out a hook that has it
    const wrong = await work().then(() => undefined, (e: unknown) => {
      console.error(e);

      return e instanceof Refused && onNo?.(e.message) ? undefined : wordsFor(e);
    });
    isOn.current = false;
    setError(wrong);
    setBusy(false);
  };

  return {isBusy, error, run, clear: () => setError(undefined)};
}

/** What a link leads to, asked again when the app comes back to the front: someone may have said yes by then */
export function useLink<T extends object>(path: string) {
  const [found, setFound] = useState<T | "loading" | "gone" | "stopped" | "failed">("loading");
  const looks = useRef(0);
  const look = useCallback(() => {
    const nr = ++looks.current;

    // Only the last one asked may speak: an older answer can come later
    return ask<T>(path).then((it) => {if (nr === looks.current) setFound(() => it);}, (e: unknown) => {
      console.error(e);
      if (nr !== looks.current) return;
      const at = e instanceof Refused ? (e.message === "stopped" ? "stopped" : "gone") : "failed";
      // Without a network the page stays as it was
      setFound((old) => (at === "failed" && old !== "loading" ? old : at));
    });
  }, [path]);
  useEffect(() => {
    const again = () => {if (!document.hidden) void look();};
    void look();
    document.addEventListener("visibilitychange", again);

    return () => document.removeEventListener("visibilitychange", again);
  }, [look]);

  return {found, look};
}

/** How far someone is on the way into a group; nothing for whoever has not tried */
export interface Entry {grp: number; name: string; mark: string; photo: string | null; review: number; state?: "in" | "waiting" | "declined" | "blocked"; declined?: number}

/** Pages about others start with what is known and look again right away. A list that could not be loaded is tried anew the next time. */
export function useFresh(...lists: {status: string; isReady: () => boolean; cleanup: () => Promise<void>; utils: {isFetching: boolean; refetch: () => Promise<unknown>}}[]) {
  useEffect(() => {
    for (const c of lists) if (c.isReady() && !c.utils.isFetching) void c.utils.refetch();

    return () => {for (const c of lists) if (c.status === "error") void c.cleanup();};
  }, []);
}

/** Rows made anew out of other rows, but each one that says the same as before stays the very same object. Lists from the database do that by themselves; whatever a page makes with map does not, and would draw everything below it again. */
export function useKept<T>(rows: T[], keyOf: (row: T) => number): T[] {
  const [kept, keep] = useState(rows);
  const before = new Map(kept.map((r) => [keyOf(r), r]));
  const next = rows.map((r) => replaceEqualDeep(before.get(keyOf(r)), r));
  if (next.length === kept.length && next.every((r, i) => r === kept[i])) return kept;
  keep(next);

  return next;
}

let time = Date.now();
const watching = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
const tick = () => {
  time = Date.now();
  for (const heard of watching) heard();
};
const watchTime = (heard: () => void) => {
  watching.add(heard);
  if (watching.size === 1) {
    time = Date.now();
    timer = setInterval(tick, 30_000);
  }

  return () => {
    watching.delete(heard);
    if (watching.size === 0) clearInterval(timer);
  };
};
/** The time, looked at twice a minute: what can still be done changes with it. One clock for all, and the only way to the time while drawing: the React Compiler would keep what Date.now() said first. */
export const useNow = () => useAt((now) => now);
/** Something the time decides, like whether an event is over: only when that changes is anything drawn again */
export const useAt = <T,>(look: (now: number) => T) => useSyncExternalStore(watchTime, () => look(time));
