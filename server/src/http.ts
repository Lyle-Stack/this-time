import {HttpHandler, HttpResponse, StatusCode, type HttpRequest} from "trailbase-wasm/http";
import {urlSafeBase64Decode} from "trailbase-wasm";

/** A no that the page understands: it shows its own words for the short name */
export class No extends Error {
  readonly status: StatusCode;
  constructor(status: StatusCode, why: string) {
    super(why);
    this.status = status;
  }
}

const json = (data: object, status = StatusCode.OK) => HttpResponse.status(status, JSON.stringify(data)).setHeader("content-type", "application/json").setHeader("cache-control", "no-store");

/** Something else than data, for whoever knows its address; the browser never guesses what it is */
export const file = (type: string, bytes: string | Uint8Array, cache: string) => HttpResponse.ok(bytes).setHeader("content-type", type).setHeader("cache-control", cache).setHeader("x-content-type-options", "nosniff");

type Work = (req: HttpRequest, body: Record<string, unknown>) => object | void | Promise<object | void>;
const answer = (work: Work) => async (req: HttpRequest) => {
  try {
    let body: unknown;
    try {
      body = req.method() === "post" ? req.json() : {};
    } catch {
      throw new No(StatusCode.BAD_REQUEST, "body");
    }

    const result = await work(req, (body ?? {}) as Record<string, unknown>);

    return result instanceof HttpResponse ? result : json(result ?? {});
  } catch (e) {
    if (e instanceof No) return json({error: e.message}, e.status);
    console.error(req.path(), e instanceof Error ? e.message : JSON.stringify(e));

    return json({error: "broken"}, StatusCode.INTERNAL_SERVER_ERROR);
  }
};

export const get = (path: string, work: Work) => HttpHandler.get(path, answer(work));
export const post = (path: string, work: Work) => HttpHandler.post(path, answer(work));

/** Who is asking, as the database knows them */
export function userOf(req: HttpRequest) {
  const user = req.user();
  if (!user) throw new No(StatusCode.UNAUTHORIZED, "login");

  return urlSafeBase64Decode(user.id);
}

/** A text of 1 to max characters, without the spaces around it */
export function text(value: unknown, max: number) {
  const t = typeof value === "string" ? value.trim() : "";
  if (!t || [...t].length > max) throw new No(StatusCode.BAD_REQUEST, "text");

  return t;
}

/** The same, but it may be left out */
export const maybe = (value: unknown, max: number) => (value === undefined || value === null || value === "" ? null : text(value, max));

/** A whole number from min to max */
export function whole(value: unknown, min: number, max: number) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min || value > max) throw new No(StatusCode.BAD_REQUEST, "text");

  return value;
}

export function list(value: unknown, max: number): unknown[] {
  if (!Array.isArray(value) || value.length > max) throw new No(StatusCode.BAD_REQUEST, "text");

  return value;
}

/** For looking inside what a page sent; anything that is no object counts as empty */
export const parts = (value: unknown) => (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;

export function id(value: unknown) {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) throw new No(StatusCode.BAD_REQUEST, "id");

  return value;
}
