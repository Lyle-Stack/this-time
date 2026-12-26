import type {Line} from "./line.ts";

/** Whose session the cookies hold; LINE may have changed to somebody else since */
const KEY = "signed-in";

export const isKnown = ({who}: Line) => !!who && localStorage.getItem(KEY) === who.sub;

/** "known" is only what this browser remembers: the first list tells whether the cookies still count, so nothing waits for a question of its own. "out" means that LINE has to be asked again. */
export async function signIn(line: Line): Promise<"known" | "new" | "out"> {
  const {who, idToken} = line;
  if (!who || !idToken) return "out";
  if (isKnown(line)) return "known";
  const res = await fetch("/line/session", {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({idToken})});
  if (res.status === 401) return "out";
  if (!res.ok) throw new Error(`Sign-in answered ${res.status}`);
  localStorage.setItem(KEY, ((await res.json()) as {sub: string}).sub);

  return "new";
}

/** The cookies no longer count, so the next sign-in has to start from LINE */
export const forget = () => localStorage.removeItem(KEY);

export async function signOut(line: Line) {
  const res = await fetch("/api/auth/v1/logout");
  if (!res.ok) throw new Error(`Sign-out answered ${res.status}`);
  forget();
  line.logout();
}
