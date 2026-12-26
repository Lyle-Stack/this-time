import {cloudflare} from "@cloudflare/vite-plugin";
import babel from "@rolldown/plugin-babel";
import tailwind from "@tailwindcss/vite";
import react, {reactCompilerPreset} from "@vitejs/plugin-react";
import compiler from "babel-plugin-react-compiler";
import {defineConfig} from "vite";

import {LIFF_ID} from "./config.ts";

// React does not turn its compiler on by itself. Given as a function: as a path, Babel loads the preset in two ways at once and Node 24 stops the build.
const memo = {...reactCompilerPreset(), preset: () => ({plugins: [compiler]})};

export default defineConfig(({command}) => {
  if (command === "build" && !LIFF_ID) throw new Error("Fill in LIFF_ID in config.ts first");

  // Not import.meta.env.DEV: that also turns on in a build when NODE_ENV says so
  return {define: {PRETEND: command === "serve"}, plugins: [react(), babel({presets: [memo]}), tailwind(), cloudflare({inspectorPort: false})], server: {port: 5173, strictPort: true, host: "127.0.0.1", allowedHosts: ["host.docker.internal"]}};
});
