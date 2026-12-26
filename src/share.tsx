import type {Party, Shown} from "./data.ts";
import type {Message} from "./line.ts";
import type {Mine} from "./events.tsx";
import type {SheetProps} from "./sheet.tsx";

import {Copy} from "@gravity-ui/icons";
import {Button} from "@heroui/react";
import {useEffect, useState} from "react";

import {daysText, feeText, freeFor, hoursText} from "../rules.ts";

import {copyText, Refused, useWork} from "./data.ts";
import {Toggle} from "./fields.tsx";
import {useHere} from "./inside.tsx";
import {photoUrl, Said} from "./parts.tsx";
import {Sheet} from "./sheet.tsx";

const whenText = (e: Shown) => `${daysText(e)} ${e.hour === null ? "時間未定" : hoursText(e)}`;
const leftText = (e: Shown) => `${e.joined}/${e.max}${freeFor(e) ? `，還有 ${freeFor(e)} 位` : e.joined >= e.max ? "，已滿" : ""}`;

/** Own name and @LINE name, so people know who it is and LINE can offer to mention them */
const called = (p: Party) => (p.name === p.line ? `@${p.line}` : `${p.name} @${p.line}`);
const names = (parties: Party[]) => parties.flatMap((p) => [called(p), ...p.friends.map((f) => `${f.name}（${p.name}的朋友）`)]).map((n, i) => `${i + 1}. ${n}`);
function namesText(parties: Party[]) {
  const [inside, waiting] = [parties.filter((p) => !p.waits), parties.filter((p) => p.waits)];

  return ["已報名", ...names(inside), ...(waiting.length ? ["", "候補", ...names(waiting)] : [])].join("\n");
}

/** The words people paste into a chat */
export function shareText(e: Shown, link: string, list?: string) {
  const lines = [e.title, `時間：${whenText(e)}`, `地點：${e.place ?? "未定"}`, `費用：${feeText(e)}`, `人數：${leftText(e)}`];
  if (e.wait_max) lines.push(`候補：${e.waiting}/${e.wait_max}`);
  if (list) lines.push("", list);

  return [...lines, "", `報名：${link}`].join("\n");
}

/** The same as a card, which LINE draws. LINE fetches the picture itself, so it needs the real address. */
export function shareCard(e: Shown, link: string, origin: string): Message {
  const rows = [["時間", whenText(e)], ["地點", e.place ?? "未定"], ["費用", feeText(e)], ["人數", leftText(e)]];
  const photo = e.photos[0] && origin.startsWith("https:") ? `${origin}${photoUrl(e.photos[0])}` : undefined;
  const action = {type: "uri", label: "看活動", uri: link};

  return {
    type: "flex",
    altText: `${e.title}　${whenText(e)}`,
    contents: {
      type: "bubble",
      ...(photo && {hero: {type: "image", url: photo, size: "full", aspectRatio: "20:13", aspectMode: "cover", action}}),
      body: {type: "box", layout: "vertical", contents: [
        {type: "text", text: e.title, weight: "bold", size: "lg", wrap: true},
        {type: "box", layout: "vertical", margin: "md", spacing: "sm", contents: rows.map(([label, text]) => ({type: "box", layout: "baseline", spacing: "md", contents: [{type: "text", text: label, size: "sm", color: "#8c8c8c", flex: 0}, {type: "text", text, size: "sm", color: "#111111", wrap: true}]}))},
      ]},
      footer: {type: "box", layout: "vertical", contents: [{type: "button", style: "primary", color: "#7a5bc4", height: "sm", action}]},
    },
  };
}

/** LINE takes at most this many letters in one message */
const TEXT_MAX = 5000;

/** `opened`: how many events were just opened with this one, 0 later */
export function ShareSheet({event: e, parties, opened, ...sheet}: SheetProps & {event: Mine; parties: Party[]; opened: number}) {
  const {line} = useHere();
  const [withNames, setNames] = useState(false);
  const [did, setDid] = useState<string>();
  const work = useWork();
  useEffect(() => {
    if (!sheet.isOpen) return;
    setDid(undefined);
    work.clear();
  }, [sheet.isOpen]);
  const link = line.linkTo(`/g/${e.grp}/e/${e.code}`);
  const list = withNames ? namesText(parties) : undefined;
  const text = shareText(e, link, list);
  const share = () => void work.run(async () => {
    const isSent = await line.share(text, [shareCard(e, link, location.origin), ...(list ? [{type: "text" as const, text: list.slice(0, TEXT_MAX)}] : [])]).catch((e: unknown) => {
      console.error(e);
      throw new Refused("share");
    });
    if (isSent) setDid("已經傳到 LINE");
  });
  const copy = () => void work.run(async () => {
    await copyText(text);
    setDid("已經複製");
  });

  return (
    <Sheet footer={<><Button fullWidth isPending={work.isBusy} onPress={share}>傳到 LINE</Button><Button fullWidth variant="tertiary" onPress={copy}><Copy />複製文字</Button></>} title={opened > 1 ? `開好 ${opened} 場了！` : opened ? "開好了！" : "分享活動"} {...sheet}>
      <Said error={work.error}>{did}</Said>
      {opened > 0 && <p className="text-[15px] text-muted">{opened > 1 ? "這是第一場。每一場都要分開報名，也要分開分享，其他場在活動列表裡。" : "分享到 LINE 群組，大家就能報名。之後也可以從活動頁右上角分享。"}</p>}
      <Toggle isOn={withNames} onChange={setNames}>列出名單</Toggle>
      <p className="rounded-[22px] bg-(--pouf-control) p-4 text-[14px] select-text leading-6 font-[500] whitespace-pre-wrap wrap-anywhere shadow-(--pouf-row)">{text}</p>
    </Sheet>
  );
}
