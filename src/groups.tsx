import type {Application, Group} from "./data.ts";
import type {SheetProps} from "./sheet.tsx";

import {Check} from "@gravity-ui/icons";
import {Alert, Button, Chip} from "@heroui/react";
import {useState} from "react";

import {CONFIG} from "../config.ts";
import {dayText, goneAt} from "../days.ts";

import {useWork} from "./data.ts";
import {Text} from "./fields.tsx";
import {useHere} from "./inside.tsx";
import {Emoji, GroupMark, Said} from "./parts.tsx";
import {go} from "./route.ts";
import {Sheet} from "./sheet.tsx";

export const ROLE = {admin: "管理員", helper: "小幫手", member: "成員"};

/** One of my groups; the one that is open now is purple */
export function GroupRow({group: g, isNow, onPress}: {group: Group; isNow?: boolean; onPress?: () => void}) {
  return (
    <button aria-current={isNow} className={`flex w-full items-center gap-3 rounded-[22px] p-3 pb-4 text-left shadow-(--pouf-row) ${isNow ? "bg-(--pouf-purple)" : "bg-(--pouf-control)"}`} type="button" onClick={onPress ?? (() => go(`/g/${g.grp}`))}>
      <GroupMark mark={g.mark} photo={g.photo} />
      <span className="min-w-0 flex-1">
        <b className="block text-[16px] font-black wrap-anywhere">{g.grp_name}</b>
        <span className={`text-[13.5px] ${isNow ? "" : "text-muted"}`}>{g.mine && ROLE[g.mine.role]}{g.stopped ? "・暫時停用" : g.live > 0 && `・${g.live} 個活動`}</span>
      </span>
      {isNow && <Check className="mr-1 size-5" />}
    </button>
  );
}

/** The new group this person asked for */
export function ApplicationRow({application: a}: {application: Application}) {
  return (
    <div className="flex items-center gap-3 rounded-[22px] bg-(--pouf-control) p-3 pb-4 pl-5 text-left shadow-(--pouf-row)">
      <span className="min-w-0 flex-1"><b className="block text-[16px] font-black wrap-anywhere">{a.name}</b><span className="text-[13.5px] text-muted">{a.declined ? `${dayText(goneAt(a.declined))} 起可以再申請` : "等站長核准"}</span></span>
      <Chip className="chip--yellow" size="sm" variant="primary">{a.declined ? "已婉拒" : "審核中"}</Chip>
    </div>
  );
}

const DONE = {
  sent: {emoji: "mail", title: "申請送出了", text: "站長核准後，再打開 App 就會看到新團體。App 不會傳 LINE 通知你，急的話請直接找站長。"},
  full: {emoji: "chair", title: "現在不能開新團體", text: `這裡最多 ${CONFIG.maxGroups} 個團體，已經滿了。有問題請直接找站長。`},
} as const;

/** Groups I am in, and asking for a new one, in one sheet. What is typed stays when the sheet closes by accident. */
export function GroupSheet({now, isOpen, onOpenChange}: SheetProps & {now?: Group}) {
  const {data, groups, application} = useHere();
  const first = now ? "switch" : "apply";
  const [step, setStep] = useState<"switch" | "apply" | keyof typeof DONE>(first);
  const [form, setForm] = useState({name: "", who: "", why: ""});
  const field = (key: keyof typeof form) => ({value: form[key], onChange: (v: string) => setForm((all) => ({...all, [key]: v}))});
  const work = useWork();
  const sheet = {isOpen, onOpenChange: (open: boolean) => {
    onOpenChange(open);
    if (!open) work.clear();
    // Not while it slides away
    if (!open) setTimeout(() => setStep(first), 400);
  }};
  const close = () => sheet.onOpenChange(false);
  const send = () => void work.run(async () => {
    await data.send("apply", form, data.applications, data.asked);
    setForm({name: "", who: "", why: ""});
    setStep("sent");
  }, (why) => why === "full" && (setStep("full"), true));

  if (step === "sent" || step === "full") {
    const {emoji, title, text} = DONE[step];

    return (
      <Sheet isTitleHidden footer={<Button fullWidth onPress={close}>知道了</Button>} title={title} {...sheet}>
        <div className="flex flex-col items-center pt-3 pb-1 text-center">
          <Emoji className="size-20" name={emoji} />
          <b className="mt-4 text-xl font-black">{title}</b>
          <p className="mt-2 max-w-72 text-[15px] text-balance text-muted">{text}</p>
        </div>
      </Sheet>
    );
  }

  if (step === "apply") {
    return (
      <Sheet footer={<Button fullWidth isPending={work.isBusy} type="submit">送出申請</Button>} title="申請開新團體" onBack={now && (() => setStep("switch"))} onSubmit={send} {...sheet}>
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>你需要認識站長</Alert.Title>
            <Alert.Description>這個 App 沒有公開開放。新團體只有站長一個人能核准，不認識的申請不會通過。站長可以進入每個團體幫忙管理。</Alert.Description>
          </Alert.Content>
        </Alert>
        <Text label="團體名稱" max={20} placeholder="例如：週三桌球團" {...field("name")} />
        <Text hint="寫站長認得的名字，或共同的朋友" label="站長怎麼認識你？" max={50} placeholder="例如：羽球團的小明" {...field("who")} />
        <Text label="這個團體做什麼？" max={100} placeholder="例如：每週三晚上打桌球，大約 15 人" rows={2} {...field("why")} />
        <Said error={work.error} />
      </Sheet>
    );
  }

  return (
    <Sheet footer={application ? undefined : <Button fullWidth variant="tertiary" onPress={() => setStep("apply")}>申請開新團體</Button>} title="切換團體" {...sheet}>
      <div className="flex flex-col gap-3">
        {groups.map((g) => <GroupRow key={g.grp} group={g} isNow={g.grp === now?.grp} onPress={() => {close(); if (g.grp !== now?.grp) go(`/g/${g.grp}`);}} />)}
        {application && <ApplicationRow application={application} />}
      </div>
    </Sheet>
  );
}
