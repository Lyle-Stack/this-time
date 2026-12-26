import assert from "node:assert/strict";
import {readdirSync, readFileSync} from "node:fs";
import {test} from "node:test";

import {transformSync} from "@babel/core";

const SRC = new URL("../src/", import.meta.url);

/** What the compiler says about every component and hook of one file */
function compile(name: string) {
  const done: string[] = [];
  const left: string[] = [];
  const logEvent = (_: string | null, e: any) => {
    const at = `${name}:${e.fnLoc?.start.line ?? "?"} ${e.fnName ?? ""}`;
    if (e.kind === "CompileSuccess") done.push(at);
    else if (/Error|Skip/.test(e.kind)) left.push(`${at}: ${e.detail?.reason ?? e.detail?.options?.reason ?? e.reason ?? e.data ?? e.kind}`);
  };
  transformSync(readFileSync(new URL(name, SRC), "utf8"), {babelrc: false, configFile: false, filename: name, parserOpts: {plugins: ["jsx", "typescript"]}, plugins: [["babel-plugin-react-compiler", {environment: {validateNoImpureFunctionsInRender: true}, logger: {logEvent}, panicThreshold: "none"}]]});

  return {done, left};
}

test("the React Compiler leaves no component and no hook out", {timeout: 60_000}, () => {
  const all = readdirSync(SRC).filter((n) => /\.tsx?$/.test(n)).map(compile);
  assert.deepEqual(all.flatMap((f) => f.left), []);
  assert.ok(all.flatMap((f) => f.done).length > 100);
});
