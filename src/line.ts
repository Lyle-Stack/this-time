import {LIFF_ID} from "../config.ts";

/** True under `bun dev` only, see vite.config.ts */
declare const PRETEND: boolean;

/** What LINE's own picker sends: a text, or a card drawn by LINE */
export type Message = {type: "text"; text: string} | {type: "flex"; altText: string; contents: object};

export interface Line {
  /** Undefined while not signed in to LINE */
  who?: {sub: string; name?: string; picture?: string};
  idToken?: string;
  login: () => void;
  logout: () => void;
  /** The address to hand to others: opens a page of ours inside LINE */
  linkTo: (path: string) => string;
  /** Lets this person pick friends and chats to send something to; true when LINE says that it was sent. The text goes where LINE takes no messages. */
  share: (text: string, messages?: Message[]) => Promise<boolean>;
  /** In the phone's own browser or app: LINE's browser shows no map and keeps no calendar */
  openOutside: (url: string) => void;
}

/** Takes what LINE added on the way back out of the address */
function tidyAddress() {
  const url = new URL(location.href);
  if (!url.searchParams.has("liffClientId") && !url.searchParams.has("liffOAuth2Error")) return;
  for (const key of ["code", "state", "error", "error_description", "liffOAuth2Error", "liffClientId", "liffRedirectUri"]) url.searchParams.delete(key);
  history.replaceState(null, "", url);
}

/** The first address can hold keys from LINE, so nothing may change it or send it anywhere before init() is done */
export async function openLine(): Promise<Line> {
  // LINE only knows the real address, so on this computer the people are always made up
  if (PRETEND) return (await import("../dev/pretend.ts")).pretend();
  const {default: liff} = await import("@line/liff");
  // Who presses cancel at LINE comes back with a refusal: init() would not start, and again at every reload
  if (new URLSearchParams(location.search).has("liffOAuth2Error")) tidyAddress();
  await liff.init({liffId: LIFF_ID});
  tidyAddress();
  const t = liff.isLoggedIn() ? liff.getDecodedIDToken() : null;

  return {
    who: t?.sub ? {sub: t.sub, name: t.name, picture: t.picture} : undefined,
    idToken: liff.getIDToken() ?? undefined,
    login: () => {
      // An old key would only be handed out again
      if (liff.isLoggedIn()) liff.logout();
      // In LINE's own browser init() signs in, and login() is not allowed
      if (liff.isInClient()) return location.reload();
      liff.login({redirectUri: location.href});
    },
    logout: () => liff.logout(),
    linkTo: (path) => `https://liff.line.me/${LIFF_ID}${path}`,
    share: async (text, messages = [{type: "text", text}]) => {
      // Has to be switched on for the LIFF app; LINE's own share page always works, but says nothing back
      if (liff.isApiAvailable("shareTargetPicker")) return (await liff.shareTargetPicker(messages as Parameters<typeof liff.shareTargetPicker>[0]))?.status === "success";
      liff.openWindow({url: `https://line.me/R/share?text=${encodeURIComponent(text)}`, external: false});

      return false;
    },
    openOutside: (url) => liff.openWindow({url, external: true}),
  };
}
