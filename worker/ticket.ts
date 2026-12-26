/** Small signed notes with a short life, so the Worker has to remember nothing between two requests */
const text = new TextEncoder();
const key = (secret: string) => crypto.subtle.importKey("raw", text.encode(secret), {name: "HMAC", hash: "SHA-256"}, false, ["sign", "verify"]);
const pack = (bytes: ArrayBuffer | Uint8Array<ArrayBuffer>) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unpack = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** What a note is for is signed too, so one kind never passes for the other */
export type Kind = "code" | "access" | "person";

export async function write(kind: Kind, data: object, secret: string, seconds = 60) {
  const body = pack(text.encode(JSON.stringify({...data, kind, until: Date.now() + seconds * 1000})));

  return `${body}.${pack(await crypto.subtle.sign("HMAC", await key(secret), text.encode(body)))}`;
}

export async function read<T>(kind: Kind, note: string, secret: string): Promise<T | undefined> {
  try {
    const [body, mark] = note.split(".");
    if (!(await crypto.subtle.verify("HMAC", await key(secret), unpack(mark), text.encode(body)))) return undefined;
    const data = JSON.parse(new TextDecoder().decode(unpack(body)));

    return data.kind === kind && data.until > Date.now() ? data : undefined;
  } catch {
    return undefined;
  }
}

/** Compares without telling by the time it takes how much was right */
export async function same(a: string, b: string) {
  const k = await crypto.subtle.generateKey({name: "HMAC", hash: "SHA-256"}, false, ["sign", "verify"]);

  return crypto.subtle.verify("HMAC", k, await crypto.subtle.sign("HMAC", k, text.encode(a)), text.encode(b));
}

export const challengeOf = async (verifier: string) => pack(await crypto.subtle.digest("SHA-256", text.encode(verifier)));
