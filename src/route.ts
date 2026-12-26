import {useSyncExternalStore} from "react";

/** Something of ours lies behind this page, so going back stays inside the app */
const isInside = () => !!(history.state as {isInside?: boolean} | null)?.isInside;

const listen = (heard: () => void) => {
  addEventListener("popstate", heard);

  return () => removeEventListener("popstate", heard);
};

export const usePath = () => useSyncExternalStore(listen, () => location.pathname);

let left: string | undefined;
/** What the page before left for this one, read once: a word that only those two know */
export function told() {
  const said = left;
  left = undefined;

  return said;
}

export function go(to: string, said?: string) {
  left = said;
  history.pushState({isInside: true}, "", to);
  dispatchEvent(new PopStateEvent("popstate"));
  scrollTo(0, 0);
}

/** The page that is open now does not stay in the history */
export function goInstead(to: string, said?: string) {
  left = said;
  history.replaceState({isInside: isInside()}, "", to);
  dispatchEvent(new PopStateEvent("popstate"));
  scrollTo(0, 0);
}

export function goBack(to: string, said?: string) {
  if (!isInside()) return goInstead(to, said);
  left = said;
  history.back();
}

/** Asked before something is sent: a page that was left meanwhile leads nowhere any more */
export function staying() {
  const at = location.pathname;

  return () => location.pathname === at;
}

export type Page = {at: "root"} | {at: "owner"} | {at: "join"; code: string} | {at: "group"; grp: number} | {at: "manage" | "new" | "ended"; grp: number} | {at: "event" | "edit" | "again"; grp: number; code: string};
export function pageOf(path: string): Page {
  const [, code] = path.match(/^\/j\/([^/]+)\/?$/) ?? [];
  if (code) return {at: "join", code};
  const [, grp, sub] = path.match(/^\/g\/(\d+)(?:\/(manage|new|ended))?\/?$/) ?? [];
  if (grp) return {at: (sub ?? "group") as "group" | "manage" | "new" | "ended", grp: Number(grp)};
  const [, of, event, act] = path.match(/^\/g\/(\d+)\/e\/([^/]+)(?:\/(edit|again))?\/?$/) ?? [];
  if (of) return {at: (act ?? "event") as "event" | "edit" | "again", grp: Number(of), code: event};

  return {at: /^\/owner\/?$/.test(path) ? "owner" : "root"};
}
