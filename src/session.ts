import type {Line} from "./line.ts";

/** Whose session the cookies hold; LINE may have changed to somebody else since */
const KEY = "signed-in";

const isAlive = async (sub: string) => {
  if (localStorage.getItem(KEY) !== sub) return false;
  const res = await fetch("/api/auth/v1/status");

  return res.ok && !!((await res.json()) as {auth_token: string | null}).auth_token;
};

/** False means that LINE has to be asked again */
export async function signIn({who, idToken}: Line): Promise<boolean> {
  if (!who || !idToken) return false;
  if (await isAlive(who.sub)) return true;
  const res = await fetch("/line/session", {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({idToken})});
  if (res.status === 401) return false;
  if (!res.ok) throw new Error(`Sign-in answered ${res.status}`);
  localStorage.setItem(KEY, ((await res.json()) as {sub: string}).sub);

  return true;
}

/** The cookies no longer count, so the next sign-in has to start from LINE */
export const forget = () => localStorage.removeItem(KEY);

export async function signOut(line: Line) {
  const res = await fetch("/api/auth/v1/logout");
  if (!res.ok) throw new Error(`Sign-out answered ${res.status}`);
  forget();
  line.logout();
}
