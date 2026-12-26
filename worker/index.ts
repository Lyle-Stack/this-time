import type {Env} from "./env.ts";

import {line} from "./line.ts";

/** The parts of Trailbase a page may reach; signing in goes through /line/session only */
const OPEN = /^\/(api\/(records\/|auth\/v1\/(status|logout)$)|app\/|img\/)/;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/line/")) return line(request, url, env);
    if (OPEN.test(url.pathname)) {
      // Another site could make this browser send something, but it cannot fake where that came from
      if (request.method !== "GET" && request.headers.get("origin") !== url.origin) return Response.json({error: "origin"}, {status: 403});
      return fetch(new Request(env.API_ORIGIN + url.pathname + url.search, request), {redirect: "manual"}).catch((e: Error) => {
        console.error(url.pathname, e.message);

        return Response.json({error: "busy"}, {status: 502});
      });
    }

    return Response.json({error: "not found"}, {status: 404});
  },
};
