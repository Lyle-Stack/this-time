import type {Line} from "../src/line.ts";

import {PEOPLE, personOf} from "./people.ts";

const KEY = "pretend-line";

/** A plain box, where LINE would show its own page */
function ask(title: string, answers: [text: string, then: () => void][], onNo = () => {}) {
  const box = document.createElement("dialog");
  // An open sheet switches off everything outside it, except what says this
  box.dataset.reactAriaTopLayer = "true";
  box.style.cssText = "margin:auto;padding:20px;border-radius:20px;width:300px";
  const add = (tag: string, text: string, onclick?: () => void) => {
    const el = Object.assign(document.createElement(tag), {textContent: text, onclick});
    el.style.cssText = `display:block;width:100%;padding:10px;text-align:start;white-space:pre-wrap;overflow-wrap:anywhere${onclick ? ";border-top:1px solid #ddd;cursor:pointer" : ";font-weight:800"}`;
    box.append(el);
  };
  add("p", `假的 LINE：${title}`);
  for (const [text, then] of [...answers, ["取消", onNo] as const]) add("button", text, () => {box.remove(); then();});
  box.onclose = () => {box.remove(); onNo();};
  document.body.append(box);
  box.showModal();
}

const choose = () => ask("要當誰？", Object.entries(PEOPLE).map(([id, {name}]) => [name, () => {localStorage.setItem(KEY, id); location.reload();}]));

/** Stands in for LIFF under `bun dev`; a test checks that no build holds any of it */
export function pretend(): Line {
  const as = new URLSearchParams(location.search).get("as");
  if (as) localStorage.setItem(KEY, as);
  const id = localStorage.getItem(KEY);
  const who = personOf(id);

  return {
    who,
    idToken: who && id ? id : undefined,
    login: choose,
    logout: () => localStorage.removeItem(KEY),
    linkTo: (path) => location.origin + path,
    openOutside: (url) => ask(`會用手機的瀏覽器打開\n\n${url}`, [["打開", () => open(url, "_blank", "noopener")]]),
    share: (text, messages) => new Promise((done) => ask(`要傳這個給朋友嗎？\n\n${messages?.map((m) => (m.type === "text" ? m.text : `［卡片］${m.altText}`)).join("\n\n") ?? text}`, [["傳送", () => done(true)]], () => done(false))),
  };
}
