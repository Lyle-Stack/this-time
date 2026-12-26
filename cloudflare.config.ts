import {bindings, defineConfig} from "cf/config";

import {API, SITE} from "./site.ts";

/** The Worker that serves the site. The DEV_ values come from dev/servers.ts. */
export default defineConfig({
  worker: {
    name: "this-time",
    compatibilityDate: "2026-12-01",
    entrypoint: "worker/index.ts",
    domains: [new URL(SITE).hostname],
    workersDev: false,
    previewUrls: false,
    observability: {enabled: true},
    assets: {notFoundHandling: "single-page-application", runWorkerFirst: ["/api/*", "/app/*", "/img/*", "/line/*"]},
    env: {
      API_ORIGIN: bindings.text(process.env.DEV_API_ORIGIN ?? API),
      LINE_API: bindings.text(process.env.DEV_LINE_API ?? "https://api.line.me"),
      /** Set on Cloudflare, with the same value as in Coolify */
      BRIDGE_SECRET: bindings.secret(),
    },
  },
});
