import type {Entry} from "./data.ts";
import type {SheetProps} from "./sheet.tsx";

import {Button} from "@heroui/react";
import {useEffect, useState} from "react";

import {dayText, goneAt} from "../days.ts";

import {useLink, useWork} from "./data.ts";
import {cut, NameField, Text} from "./fields.tsx";
import {useHere} from "./inside.tsx";
import {Closed, Failed, GroupMark, Loading, Middle, Notice, Person, Said} from "./parts.tsx";
import {go, goInstead} from "./route.ts";
import {Sheet} from "./sheet.tsx";

/** What a group wants to know from someone new, and the sending of it. `onAnswer`: it is no yes, so the page has to look what it is. */
export function useJoin(code: string, isReviewed: boolean, onAnswer: () => Promise<void>) {
  const {data, me} = useHere();
  const [name, setName] = useState(() => cut(me.line, 20));
  const [note, setNote] = useState("");
  const work = useWork();
  const join = () => void work.run(async () => {
    const {state} = await data.send<{state: Entry["state"]}>("join", {code, name, note: isReviewed ? note : null}, data.groups);
    if (state !== "in") await onAnswer();
  }, (why) => (why === "link" || why === "stopped") && (void onAnswer(), true));
  const fields = (
    <>
      <NameField value={name} onChange={setName} />
      {isReviewed && <Text isOptional hint="選填，寫你認識誰，會比較快通過" label="想跟管理員說的話" max={50} placeholder="例如：我是小美的同事" rows={2} value={note} onChange={setNote} />}
    </>
  );

  return {fields, join, work, yes: isReviewed ? "送出申請" : "加入團體"};
}

function JoinCard({code, group, onAnswer}: {code: string; group: Entry; onAnswer: () => Promise<void>}) {
  const {me} = useHere();
  const {fields, join, work, yes} = useJoin(code, !!group.review, onAnswer);

  return (
    <form className="mt-7 flex w-full max-w-96 flex-col gap-5 rounded-[28px] bg-surface p-5 pb-7 text-left shadow-(--pouf-row)" onSubmit={(e) => {e.preventDefault(); join();}}>
      <Person line={me.line} name={me.line} picture={me.picture} />
      {fields}
      <Button fullWidth isPending={work.isBusy} type="submit">{yes}</Button>
      {!!group.review && <p className="-mt-2 text-center text-[13.5px] text-muted">管理員或小幫手核准後就能加入</p>}
      <Said error={work.error} />
    </form>
  );
}

/** Whoever is in the group already goes straight in, also when the yes came while the app was open */
export function useEntry(group: Entry, onIn?: () => void) {
  const {data, groups} = useHere();
  const isIn = groups.some((g) => g.grp === group.grp);
  useEffect(() => {
    if (isIn) onIn?.();
    else if (group.state === "in") void data.groups.utils.refetch();
  }, [isIn, group]);

  return isIn || group.state === "in";
}

function Arrival({code, group, onAnswer}: {code: string; group: Entry; onAnswer: () => Promise<void>}) {
  const isIn = useEntry(group, () => goInstead(`/g/${group.grp}`));
  const others = <ToMine />;
  if (isIn) return <Loading />;
  if (group.state === "waiting") return <Notice action={others} emoji="mail" title="申請送出了">核准後，再打開這個連結就能進去。App 不會傳 LINE 通知你，急的話請直接找管理員。</Notice>;
  if (group.state === "declined") return <Notice action={others} emoji="hourglass" title="已婉拒">「{group.name}」婉拒了你的申請。{dayText(goneAt(group.declined!))} 起可以再申請。</Notice>;
  if (group.state === "blocked") return <Notice action={others} emoji="locked" title="無法加入">請聯繫管理人員。</Notice>;

  return <Invitation group={group}><JoinCard code={code} group={group} onAnswer={onAnswer} /></Invitation>;
}

const Invitation = ({group, children}: {group: Entry; children: React.ReactNode}) => (
  <Middle>
    <GroupMark mark={group.mark} photo={group.photo} size="lg" />
    <p className="mt-5 text-[15px] text-muted">邀請你加入</p>
    <h1 className="text-[26px] font-black wrap-anywhere">{group.name}</h1>
    {children}
  </Middle>
);

/** Someone in other groups still finds the way in */
const ToMine = () => useHere().groups.length > 0 && <Button variant="tertiary" onPress={() => go("/")}>看我的團體</Button>;

/** The page behind a link of a group: with onLogin for someone who is not signed in yet */
export function Invited({code, onLogin}: {code: string; onLogin?: () => void}) {
  const {found, look} = useLink<Entry>(`/app/invite/${encodeURIComponent(code)}`);

  if (found === "loading") return <Loading />;
  if (found === "failed") return <Failed />;
  if (found === "stopped") return <Closed />;
  if (found === "gone") return <Notice action={!onLogin && <ToMine />} emoji="hourglass" title="這個連結不能用了">請向團體的管理員要新的連結。</Notice>;
  if (!onLogin) return <Arrival code={code} group={found} onAnswer={look} />;

  return (
    <Invitation group={found}>
      <p className="mt-3 max-w-72 text-[15px] text-balance text-muted">一起報名活動、看名單和排候補。</p>
      <Button fullWidth className="mt-8 max-w-80" size="lg" onPress={onLogin}>用 LINE 登入</Button>
      <p className="mt-3 text-[13.5px] text-muted">會取得你的 LINE 名稱和照片</p>
    </Invitation>
  );
}

export function RenameSheet({grp, now, ...sheet}: SheetProps & {grp: number; /** What this person is called there */ now: string}) {
  const {data, me} = useHere();
  const [name, setName] = useState(now);
  const work = useWork();
  useEffect(() => {
    if (!sheet.isOpen) return;
    setName(now);
    work.clear();
  }, [sheet.isOpen]);
  const save = () => void work.run(async () => {
    await data.send("rename", {grp, name}, data.groups);
    sheet.onOpenChange(false);
  });

  return (
    <Sheet footer={<Button fullWidth isPending={work.isBusy} type="submit">儲存</Button>} title="更改稱呼" onSubmit={save} {...sheet}>
      <NameField value={name} onChange={setName} />
      <div><p className="mb-2 text-[14px] text-muted">大家看到的樣子</p><div className="rounded-[22px] bg-(--pouf-control) p-3 pb-4 shadow-(--pouf-row)"><Person line={me.line} name={name.trim() || me.line} picture={me.picture} /></div></div>
      <p className="text-[14px] text-muted">換了 LINE 的頭貼或名稱？從頭像選單登出，再登入一次就會同步。</p>
      <Said error={work.error} />
    </Sheet>
  );
}
