import type {Entry, Shown} from "./data.ts";
import type {SheetProps} from "./sheet.tsx";

import {Button} from "@heroui/react";
import {useState} from "react";

import {dayText, goneAt} from "../days.ts";
import {freeFor, isOver} from "../rules.ts";

import {useLink, useNow} from "./data.ts";
import {ActionBar, Facts, Gone, Photos, Words} from "./event.tsx";
import {useHere} from "./inside.tsx";
import {useEntry, useJoin} from "./join.tsx";
import {BAR, Back, Closed, Failed, GroupMark, Loading, PAGE, Said, StateChip, TOP} from "./parts.tsx";
import {goInstead} from "./route.ts";
import {Sheet} from "./sheet.tsx";

interface Found {group: Entry; event: Shown}

function JoinSheet({group, code, onAnswer, ...sheet}: SheetProps & {group: Entry; code: string; onAnswer: () => Promise<void>}) {
  // The page of a member takes the place of this one as soon as the group is there
  const {fields, join, work, yes} = useJoin(code, !!group.review, async () => {await onAnswer(); sheet.onOpenChange(false);});

  return (
    <Sheet footer={<Button fullWidth isPending={work.isBusy} type="submit">{yes}</Button>} title={`${group.review ? "申請" : ""}加入${group.name}`} onSubmit={join} {...sheet}>
      <p className="text-[15px] text-muted">{group.review ? "管理員或小幫手核准後，你就能看名單和報名。" : "加入後就能看名單和報名。"}</p>
      {fields}
      <Said error={work.error} />
    </Sheet>
  );
}

function View({found: {group, event: e}, openOutside, isInside, action, children}: {found: Found; openOutside: (url: string) => void; isInside: boolean; action: React.ReactNode; children?: React.ReactNode}) {
  const now = useNow();
  const isDone = isOver(e, now);
  const left = freeFor(e);
  const short = (e.min ?? 0) - e.joined;

  return (
    <div className={`${PAGE} flex flex-col`}>
      <header className={`${BAR} pb-3`}>
        <div className={TOP}>{isInside && <Back onPress={() => goInstead("/")} />}<GroupMark mark={group.mark} photo={group.photo} /><p className="min-w-0 text-[16px] leading-tight font-black wrap-anywhere">{group.name}</p></div>
      </header>
      <main className="flex flex-1 flex-col gap-4 pt-1 pb-6">
        <Photos photos={e.photos} />
        <div className="px-1">
          <h1 className="text-[25px] leading-tight font-black text-balance wrap-anywhere">{e.title}</h1>
          <div className="mt-2 flex flex-wrap gap-2 empty:hidden">
            {!isDone && short > 0 && <StateChip tone="yellow">還差 {short} 人成團</StateChip>}
            {isDone && <StateChip tone="yellow">{e.canceled ? "已取消" : "已結束"}</StateChip>}
          </div>
        </div>
        <Facts event={e} now={now} onOutside={openOutside} />
        {e.text && <Words text={e.text} />}
      </main>
      {isDone ? <ActionBar main={e.canceled ? "活動取消了" : "活動結束了"} />
        : group.state === "waiting" ? <ActionBar main="等管理員核准" note="核准後就能報名" />
        : group.state === "declined" ? <ActionBar main="已婉拒" note={`${dayText(goneAt(group.declined!))} 起可以再申請`} />
        : group.state === "blocked" ? <ActionBar main="無法加入" note="請聯繫管理人員" />
        : <ActionBar action={action} main={`${e.joined}/${e.max}${left > 0 ? `，還有 ${left} 位` : e.joined < e.max ? "，空位留給候補的人" : "，已滿"}`} note={group.review ? "加入團體後才能報名" : "加入團體後就能報名"} />}
      {children}
    </div>
  );
}

function ForSignedIn({found, code, onAnswer}: {found: Found; code: string; onAnswer: () => Promise<void>}) {
  const {line, groups} = useHere();
  const {group} = found;
  const [joins, setJoins] = useState(false);
  if (useEntry(group)) return <Loading />;

  return (
    <View action={<Button className="shrink-0" onPress={() => setJoins(true)}>{group.review ? "申請加入" : "加入團體"}</Button>} found={found} isInside={groups.length > 0} openOutside={line.openOutside}>
      <JoinSheet code={code} group={group} isOpen={joins} onAnswer={onAnswer} onOpenChange={setJoins} />
    </View>
  );
}

type Raw = Omit<Shown, "photos" | "fields"> & {photos: string; fields: string};
/** The link of an event, opened by someone who is not in its group: everything but the names. With onLogin for someone who is not signed in yet. */
export function Visitor({code, onLogin}: {code: string; onLogin?: {login: () => void; openOutside: (url: string) => void}}) {
  const {found, look} = useLink<{group: Entry; event: Raw}>(`/app/event/${encodeURIComponent(code)}`);

  if (found === "loading") return <Loading />;
  if (found === "failed") return <Failed />;
  if (found === "stopped") return <Closed />;
  if (found === "gone") return <Gone />;
  const {group, event} = found;
  const all = {group, event: {...event, photos: JSON.parse(event.photos), fields: JSON.parse(event.fields)}};

  return onLogin ? <View action={<Button className="shrink-0" onPress={onLogin.login}>用 LINE 登入</Button>} found={all} isInside={false} openOutside={onLogin.openOutside} /> : <ForSignedIn code={code} found={all} onAnswer={look} />;
}
