import type {ReactNode} from "react";
import type {Black, Group, Member, Request, Trust} from "./data.ts";
import type {Mine} from "./events.tsx";
import type {Settings} from "./settings.tsx";
import type {SheetProps} from "./sheet.tsx";

import {Check, Copy, Ellipsis, PersonPlus} from "@gravity-ui/icons";
import {Button, Dropdown, Label, Separator, Tabs, ToggleButton, ToggleButtonGroup} from "@heroui/react";
import {useLiveQuery} from "@tanstack/react-db";
import {memo, useEffect, useState} from "react";

import {CONFIG} from "../config.ts";
import {dayText, goneAt, timeText} from "../days.ts";
import {isOver} from "../rules.ts";

import {byRank} from "./choose.tsx";
import {copyText, Refused, useAt, useFresh, useNow, useWork} from "./data.ts";
import {EventCard, useEvents} from "./events.tsx";
import {Find, Paged, useFind} from "./find.tsx";
import {ROLE} from "./groups.tsx";
import {useHere} from "./inside.tsx";
import {Back, BAR, CARD, CARDS, Empty, Failed, GroupMark, HEAD, Loading, PAGE, Person, Said, TOP} from "./parts.tsx";
import {goBack, told} from "./route.ts";
import {settingsOf, SettingsTab} from "./settings.tsx";
import {Confirm, Sheet, While} from "./sheet.tsx";

function InviteSheet({group, ...sheet}: SheetProps & {group: Group}) {
  const {data, line} = useHere();
  const list = data.inviteOf(group.grp);
  const {data: [invite] = [], isLoadingError} = useLiveQuery({query: (q) => q.from({row: list})});
  const [did, setDid] = useState<"copied" | "reset" | "sent">();
  const work = useWork();
  const link = invite && line.linkTo(`/j/${invite.code}`);
  // Somebody else may have made a new link in the meantime
  useFresh(list);
  const run = (what: typeof did, how: () => Promise<unknown>) => void work.run(async () => {
    setDid(undefined);
    if ((await how()) !== false) setDid(what);
  });
  const share = () => run("sent", () => line.share(`邀請你加入「${group.grp_name}」\n${link}`).catch((e: unknown) => {
    console.error(e);
    throw new Refused("share");
  }));
  const copy = () => run("copied", () => copyText(link!));

  return (
    <Sheet
      footer={
        <>
          <Button fullWidth isDisabled={!link} isPending={work.isBusy} onPress={share}>傳到 LINE</Button>
          <div className="flex w-full justify-between gap-3">
            <Confirm button={<Button isDisabled={!link || work.isBusy} variant="danger-soft">重設連結</Button>} title="要重設邀請連結嗎？" yes="重設" onYes={() => run("reset", () => data.send("invite", {grp: group.grp}, list))}>舊的連結會馬上失效，還沒加入的人要用新的。已經加入的人不受影響。</Confirm>
            <Button isDisabled={!link} variant="tertiary" onPress={copy}>{did === "copied" ? <Check /> : <Copy />}{did === "copied" ? "已複製" : "複製連結"}</Button>
          </div>
        </>
      }
      title="邀請成員"
      {...sheet}
    >
      <Said error={work.error ?? (isLoadingError ? "現在連不上，請等一下再打開。" : undefined)}>{did === "reset" ? "已經換成新的連結" : did === "sent" ? "已經傳到 LINE" : undefined}</Said>
      <p className="text-[15px] leading-6 wrap-anywhere">{group.review ? `有這個連結的人，登入 LINE 後可以申請加入「${group.grp_name}」，核准後才能進來。` : `有這個連結的人，登入 LINE 就能直接加入「${group.grp_name}」，不用審核。請只傳給你認識的人。`}</p>
      <p className="min-h-17 rounded-[22px] bg-(--pouf-control) p-4 pb-5 text-[14.5px] leading-6 font-bold break-all shadow-(--pouf-row) select-all">{link}</p>
    </Sheet>
  );
}

/** Yes or no to someone who asked; no reason is written, and saying no is asked once more */
export function Decide({who, isFull, isBusy, onDecide}: {who: string; /** No room for one more */ isFull?: boolean; isBusy: boolean; onDecide: (yes: boolean) => void}) {
  const again = useAt((now) => dayText(goneAt(now)));

  return (
    <div className="mt-3.5 flex justify-end gap-3">
      <Confirm button={<Button isDisabled={isBusy} size="sm" variant="danger-soft">婉拒</Button>} title={`要婉拒「${who}」嗎？`} yes="婉拒" onYes={() => onDecide(false)}>對方會看到「已婉拒」，{again} 起可以再申請。這段時間都可以改成核准。不用寫原因。</Confirm>
      <Button isDisabled={isFull || isBusy} size="sm" onPress={() => onDecide(true)}>核准</Button>
    </div>
  );
}

/** Someone who was told no, and can still get a yes */
export const Again = ({children, declined, isOff, onYes}: {children: ReactNode; declined: number; isOff: boolean; onYes: () => void}) => (
  <li className={`${CARD} flex flex-col gap-3`}>
    {children}
    <div className="mt-auto flex items-center justify-between gap-3"><span className="text-[13.5px] text-muted">{dayText(goneAt(declined))} 自動刪除</span><Button className="shrink-0" isDisabled={isOff} size="sm" variant="secondary" onPress={onYes}>改成核准</Button></div>
  </li>
);

const SENT = "grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-3";
const Sent = ({event: e}: {event: Mine}) => <div><EventCard event={e} /><p className="mt-2 px-2 text-[13.5px] wrap-anywhere text-muted">{e.host_name}提案・{e.declined ? `${dayText(goneAt(e.declined))} 自動刪除` : timeText(e.created)}</p></div>;

function ReviewTab({group, asking, declined, proposals, isBusy, onDecide, onSettings}: {group: Group; asking: Request[]; declined: Request[]; proposals: Mine[]; isBusy: boolean; onDecide: (r: Request, yes: boolean) => void; onSettings?: () => void}) {
  const sent = proposals.filter((e) => !e.declined).sort((a, b) => a.created - b.created);
  const refused = proposals.filter((e) => e.declined);
  const isNeedless = !group.review && group.posting !== "review";

  return (
    <>
      {asking.length + sent.length === 0 && (isNeedless ? (
        // Nothing can come in here, so say why
        <Empty action={onSettings && <Button variant="secondary" onPress={onSettings}>去設定</Button>} emoji="sparkles" text={`打開連結就能加入，${group.posting === "free" ? "成員也能直接開團" : "開團的只有管理員和小幫手"}。想先審核，${onSettings ? "可以到「設定」打開" : "請管理員到「設定」打開"}。`} title="這個團體不用審核" />
      ) : <Empty emoji="sparkles" text={`有人${[group.review && "申請加入", group.posting === "review" && "提案"].filter(Boolean).join("或")}時，會出現在這裡。`} title="都處理完了" />)}
      {asking.length > 0 && (
        <section>
          <h2 className={HEAD}>申請加入 {asking.length}</h2>
          <Paged items={asking}>{(part) => (
            <ul className={CARDS}>{part.map((r) => (
              <li key={r.id} className={`${CARD} flex flex-col`}>
                <Person line={r.line} name={r.name} picture={r.picture} />
                <p className={`mt-3 text-[15px] leading-[22px] font-[500] wrap-anywhere ${r.note ? "" : "text-muted"}`}>{r.note ?? "沒有留話"}</p>
                <p className="mt-1.5 text-[13.5px] text-muted">{timeText(r.sent)}</p>
                <div className="mt-auto"><Decide isBusy={isBusy} who={r.name} onDecide={(yes) => onDecide(r, yes)} /></div>
              </li>
            ))}</ul>
          )}</Paged>
        </section>
      )}
      {sent.length > 0 && (
        <section>
          <h2 className={HEAD}>活動提案 {sent.length}</h2>
          <p className="-mt-1.5 mb-3 px-1 text-[14px] text-muted">點開看完整內容，再決定要不要核准</p>
          <div className={SENT}>{sent.map((e) => <Sent key={e.id} event={e} />)}</div>
        </section>
      )}
      {declined.length + refused.length > 0 && (
        <section>
          <h2 className={HEAD}>已婉拒 {declined.length + refused.length}</h2>
          <p className="-mt-1.5 mb-3 px-1 text-[14px] leading-5 text-muted">{CONFIG.keepDeclinedDays} 天內可以改成核准，之後自動刪除。{refused.length > 0 && "活動要點開才能改。"}</p>
          {declined.length > 0 && <Paged items={declined}>{(part) => <ul className={`${CARDS} mb-3`}>{part.map((r) => <Again key={r.id} declined={r.declined!} isOff={isBusy} onYes={() => onDecide(r, true)}><Person line={r.line} name={r.name} picture={r.picture} /></Again>)}</ul>}</Paged>}
          {refused.length > 0 && <div className={SENT}>{refused.map((e) => <Sent key={e.id} event={e} />)}</div>}
        </section>
      )}
    </>
  );
}

type Act = "remove" | "black" | "helper" | "unhelper";
/** What was asked about whom */
type Doing = {act: Act; who: Member} | {act: "unblack"; who: Black};

/** Asks once more, and says what else goes when this person goes */
function ActDialog({doing: {act, who}, group, onDone, ...open}: SheetProps & {doing: Doing; group: Group; onDone: () => void}) {
  const {data} = useHere();
  const now = useNow();
  const isOut = act === "remove" || act === "black";
  const {all, proposals} = useEvents(group.grp);
  const theirs = data.mineOf(group.grp, who.user);
  const {data: parties, isReady, isLoadingError} = useLiveQuery({query: (q) => (isOut ? q.from({row: theirs}) : undefined)});
  useFresh(...(isOut ? [theirs] : []));
  const live = all.filter((e) => !isOver(e, now));
  const coming = live.filter((e) => e.host !== who.user && parties?.some((p) => p.event === e.id)).length;
  const hosting = live.filter((e) => e.host === who.user).length;
  const waiting = proposals.filter((e) => e.host === who.user && !e.declined).length;
  const also = isOut && isLoadingError ? "現在查不到對方報名了什麼，有的話會一起退出。" : [coming && `報名和候補的 ${coming} 個活動會一起退出，帶來的朋友也是。`, hosting && `開的 ${hosting} 個活動會留著，改由管理員代管。`, waiting && `還在審核的 ${waiting} 個提案會一起刪除。`].filter(Boolean).join("");
  const [title, yes, text] = {
    remove: [`要把「${who.name}」移出團體嗎？`, "移出", `${also}有團體的連結，還是可以再加入。`],
    black: [`要把「${who.name}」加入黑名單嗎？`, "加入黑名單", `會移出團體，以後也不能再加入。${also}對方只會看到「無法加入，請聯繫管理人員」。`],
    unblack: [`要把「${who.name}」移出黑名單嗎？`, "移出黑名單", "不會自動回到團體，要再用團體的連結加入。"],
    helper: [`要請「${who.name}」當小幫手嗎？`, "設為小幫手", "可以開團、審核、邀請成員，也能管理所有活動、成員和黑名單。不能改團體設定。"],
    unhelper: [`要取消「${who.name}」的小幫手嗎？`, "取消小幫手", "會變回一般成員。已經開的活動不受影響。"],
  }[act];

  // Not a word about what goes along before that is known
  const isKnown = !isOut || isReady || isLoadingError;

  return <Confirm isPlain={act === "helper" || act === "unblack"} title={title} yes={isKnown ? yes : undefined} onYes={onDone} {...open}>{isKnown ? text : "正在看對方報名了什麼…"}</Confirm>;
}

const ROW = "flex items-center gap-2 rounded-[22px] bg-surface p-3.5 pb-4.5 shadow-(--pouf-row)";
type Flags = {isNew: boolean; isStopped: boolean};

type Switch = (m: Member, path: "trust" | "nopost", on: boolean) => void;

const MemberRow = memo(function MemberRow({member: m, isNew, isStopped, group, isBusy, onDo, onSwitch}: Flags & {member: Member; group: Group; isBusy: boolean; onDo: (doing: Doing) => void; onSwitch: Switch}) {
  const {me} = useHere();
  const isMe = m.user === me.id;
  const isStaff = m.role !== "member";
  const canPost = group.posting !== "staff";
  /** Nobody acts on the admin or on themselves, and a helper not on another helper */
  const hasMenu = !isMe && m.role !== "admin" && (group.runs === "admin" || !isStaff);
  const chip = [isMe && "你", isStaff && ROLE[m.role]].filter(Boolean).join("・");
  const item = (text: string, onAction: () => void, isDanger?: boolean) => <Dropdown.Item key={text} id={text} textValue={text} variant={isDanger ? "danger" : undefined} onAction={onAction}><Label>{text}</Label></Dropdown.Item>;

  return (
    <li className={ROW}>
      <div className="min-w-0 flex-1"><Person chip={chip || undefined} isNew={isNew} line={m.line} name={m.name} picture={m.picture} warn={isStopped && canPost ? "停止開團" : undefined} /></div>
      {hasMenu && (
        <Dropdown>
          <Button isIconOnly aria-label={`${m.name}的其他動作`} isDisabled={isBusy} size="sm" variant="ghost"><Ellipsis /></Button>
          <Dropdown.Popover className="min-w-52" placement="bottom end">
            <Dropdown.Menu aria-label={`${m.name}的其他動作`}>
              {!isStaff ? item(isNew ? "加入白名單" : "移出白名單", () => onSwitch(m, "trust", isNew)) : null}
              {!isStaff && canPost ? item(isStopped ? "恢復開團" : "停止開團", () => onSwitch(m, "nopost", !isStopped)) : null}
              {group.runs === "admin" ? item(isStaff ? "取消小幫手" : "設為小幫手", () => onDo({act: isStaff ? "unhelper" : "helper", who: m})) : null}
              <Separator />
              {item("移出團體", () => onDo({act: "remove", who: m}), true)}
              {item("加入黑名單", () => onDo({act: "black", who: m}), true)}
            </Dropdown.Menu>
          </Dropdown.Popover>
        </Dropdown>
      )}
    </li>
  );
});

type Show = "all" | "new" | "stopped" | "black";
const ABOUT: Record<Exclude<Show, "all">, string> = {
  new: "還沒付過款或到場過的人。標記過一次，或加入白名單，就不再是新人。",
  stopped: "這些人不能開團，其他都照常。按 ⋯ 可以恢復。",
  black: "這些人不在團體裡，也不能再加入。只有管理員和小幫手看得到這份名單。",
};
const NOBODY: Record<Show, string> = {all: "還沒有成員", new: "目前沒有新人", stopped: "沒有人被停止開團", black: "黑名單是空的"};

function MembersTab({group, members, trusts, blacks, isBusy, onDo, onSwitch}: {group: Group; members: Member[]; trusts: Trust[]; blacks: Black[]; isBusy: boolean; onDo: (doing: Doing) => void; onSwitch: Switch}) {
  const [picked, setShow] = useState<Show>("all");
  const find = useFind();
  const canPost = group.posting !== "staff";
  const show = picked === "stopped" && !canPost ? "all" : picked;
  const flags = new Map(trusts.map((t): [number, Flags] => [t.id, {isNew: !t.trusted, isStopped: !!t.no_post}]));
  const of = (m: Member) => flags.get(m.id) ?? {isNew: false, isStopped: false};
  const lists = {all: members, new: members.filter((m) => of(m).isNew), stopped: members.filter((m) => of(m).isStopped)};
  const found = show === "black" ? [] : lists[show].filter((m) => find.has(m.name, m.line));
  const banned = show === "black" ? blacks.filter((b) => find.has(b.name, b.line)) : [];
  const tab = (id: Show, text: string, n: number) => <ToggleButton key={id} className="px-1" id={id}>{text} {n}</ToggleButton>;

  return (
    <>
      <div className="flex flex-col gap-3">
        <ToggleButtonGroup disallowEmptySelection fullWidth aria-label="顯示哪些人" selectedKeys={[show]} selectionMode="single" size="sm" onSelectionChange={(k) => setShow([...k][0] as Show)}>
          {[tab("all", "全部", members.length), tab("new", "新人", lists.new.length), ...(canPost ? [tab("stopped", "停止開團", lists.stopped.length)] : []), tab("black", "黑名單", blacks.length)]}
        </ToggleButtonGroup>
        <Find by="稱呼或 LINE 名稱" find={find} />
      </div>
      {show !== "all" && <p className="px-1 text-[14px] leading-5 text-muted">{ABOUT[show]}</p>}
      {found.length + banned.length === 0 && <p className={`${CARD} text-center text-[15px] text-muted`}>{find.word ? "找不到這個人" : NOBODY[show]}</p>}
      <Paged key={`${show} ${find.word}`} items={found}>{(part) => <ul className={`${CARDS} empty:hidden`}>{part.map((m) => <MemberRow key={m.id} group={group} isBusy={isBusy} member={m} onDo={onDo} onSwitch={onSwitch} {...of(m)} />)}</ul>}</Paged>
      <Paged key={`banned ${find.word}`} items={banned}>{(part) => (
        <ul className={`${CARDS} empty:hidden`}>{part.map((b) => <li key={b.id} className={ROW}><div className="min-w-0 flex-1"><Person line={b.line} name={b.name} picture={b.picture} /></div><Button className="shrink-0" isDisabled={isBusy} size="sm" variant="secondary" onPress={() => onDo({act: "unblack", who: b})}>移出</Button></li>)}</ul>
      )}</Paged>
    </>
  );
}

type Tab = "review" | "members" | "settings";
/** Changes that are not saved yet. `was` is what stood there when each began: the server refuses to save over what somebody else saved since. */
interface Changes {patch: Partial<Settings>; was: Partial<Settings>}
const NONE: Changes = {patch: {}, was: {}};
/** For each group: a swipe back by accident loses nothing */
const kept = new Map<number, Changes>();
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Without the ones that `isGone` */
const less = <T extends object>(from: T, isGone: (key: keyof T) => boolean) => Object.fromEntries(Object.entries(from).filter(([key]) => !isGone(key as keyof T))) as T;

/** For the admin and helpers of a group: who wants what, who is in it, and how it works */
export function Manage({group}: {group: Group}) {
  const {data, me} = useHere();
  const {grp} = group;
  const isAdmin = group.runs === "admin";
  const [picked, setTab] = useState<Tab>(() => (told() === "settings" ? "settings" : "review"));
  const tab = picked === "settings" && !isAdmin ? "members" : picked;
  const [said, setSaid] = useState<string>();
  const [invites, setInvites] = useState(false);
  const [leaves, setLeaves] = useState(false);
  const [doing, setDoing] = useState<Doing>();
  const [asks, setAsks] = useState(false);
  const [changes, setChanges] = useState(() => kept.get(grp) ?? NONE);
  /** One for each question, so that it looks anew at who takes part in what */
  const [round, setRound] = useState(0);
  const now = useNow();
  // One by one: calling work.run() would make everything below depend on all of it, so on isBusy too
  const {run, isBusy, error, clear} = useWork();
  const [members, requests, trusts, blacks] = [data.membersOf(grp), data.requestsOf(grp), data.trustsOf(grp), data.blacksOf(grp)];
  const people = useLiveQuery({query: (q) => q.from({row: members})});
  const asked = useLiveQuery({query: (q) => q.from({row: requests}).orderBy(({row}) => row.sent)});
  const flags = useLiveQuery({query: (q) => q.from({row: trusts})});
  const banned = useLiveQuery({query: (q) => q.from({row: blacks}).orderBy(({row}) => row.id, "desc")});
  const events = useEvents(grp);
  useFresh(members, requests, trusts, blacks);
  useEffect(() => void kept.set(grp, changes), [changes]);
  // What was done, or went wrong, is told at the top
  useEffect(() => {if (said || error) scrollTo({top: 0, behavior: "smooth"});}, [said, error]);

  const all = [people, asked, flags, banned, events];
  if (all.some((q) => q.isLoadingError)) return <Failed />;
  const isReady = all.every((q) => q.isReady);
  const saved = settingsOf(group);
  const s = {...saved, ...changes.patch};
  // Not by comparing the two: what is given to a function here counts as changed by it, and `set` would be another one with every letter
  const isChanged = isAdmin && Object.keys(changes.patch).length > 0;
  const set = (more: Partial<Settings>) => setChanges(({patch, was}) => {
    // Put back to what is saved: no change any more
    const isBack = (key: keyof Settings) => key in more && same(more[key], saved[key]);

    return {patch: less({...patch, ...more}, isBack), was: less({...less(saved, (key) => !(key in more)), ...was}, isBack)};
  });
  const drop = () => {
    kept.delete(grp);
    setChanges(NONE);
  };
  const asking = asked.data.filter((r) => !r.declined);
  const declined = asked.data.filter((r) => r.declined && goneAt(r.declined) > now);
  const waiting = asking.length + events.proposals.filter((e) => !e.declined).length;
  const act = (path: string, body: object, words?: string, then?: () => void) => void run(async () => {
    setSaid(undefined);
    await data.send(path, {grp, ...body}, members, requests, trusts, blacks, data.eventsOf(grp), data.groups, data.owned);
    then?.();
    setSaid(words);
  });
  const save = () => void run(async () => {
    setSaid(undefined);
    await data.send("settings", {grp, ...s, was: {...saved, ...changes.was}}, data.groups, data.owned, requests);
    // What was typed while it was on its way is still to be saved
    setChanges(({patch}) => {
      const rest = less(patch, (key) => same(patch[key], s[key]));

      return {patch: rest, was: less(s, (key) => !(key in rest))};
    });
    setSaid("已儲存");
  }, (why) => {
    // Seen now, so the next press may save over it
    if (why === "changed") setChanges(({patch}) => ({patch, was: {}}));

    return false;
  });
  const done = ({act: what, who}: Doing) => {
    if (what === "unblack") return act("unblack", {id: who.id}, `已把「${who.name}」移出黑名單`);
    const member = who.id;
    if (what === "helper") return act("helper", {member, on: true}, `「${who.name}」是小幫手了`);
    if (what === "unhelper") return act("helper", {member, on: false}, `「${who.name}」變回一般成員了`);
    act("expel", {member, black: what === "black"}, what === "black" ? `已把「${who.name}」加入黑名單` : `已把「${who.name}」移出團體`);
  };
  const back = () => goBack(`/g/${grp}`);
  // What the tabs get has a name here: written where the tabs are, it would all be made again with every change
  const ranked = byRank(people.data);
  const decide = (r: Request, yes: boolean) => act("admit", {id: r.id, yes}, yes ? `「${r.name}」加入團體了` : `已婉拒「${r.name}」`);
  const openSettings = () => setTab("settings");
  const doWhat = (what: Doing) => {
    setDoing(what);
    setRound((n) => n + 1);
    setAsks(true);
  };
  const flip: Switch = (m, path, on) => act(path, {member: m.id, on});
  const hand = (m: Member) => act("handover", {member: m.id}, `管理員現在是「${m.name}」`, () => setTab("members"));

  return (
    <div className={`${PAGE} flex flex-col`}>
      <header className={`${BAR} pb-2`}>
        <div className={TOP}>
          <Back onPress={() => (isChanged ? setLeaves(true) : back())} />
          <h1 className="min-w-0 flex-1 text-xl font-black">管理團體</h1>
          <Button size="sm" variant="tertiary" onPress={() => setInvites(true)}><PersonPlus />邀請</Button>
        </div>
        <Tabs key={isAdmin ? "admin" : "helper"} className="mt-3" selectedKey={tab} onSelectionChange={(k) => {setTab(k as Tab); setSaid(undefined); clear();}}>
          <Tabs.ListContainer>
            <Tabs.List aria-label="管理團體">
              <Tabs.Tab className="px-1 whitespace-nowrap" id="review">待審核 {(isReady && waiting) || ""}<Tabs.Indicator /></Tabs.Tab>
              <Tabs.Tab className="px-1 whitespace-nowrap" id="members">成員 {isReady ? people.data.length : ""}<Tabs.Indicator /></Tabs.Tab>
              {isAdmin ? <Tabs.Tab className="px-1 whitespace-nowrap" id="settings">設定<Tabs.Indicator /></Tabs.Tab> : null}
            </Tabs.List>
          </Tabs.ListContainer>
        </Tabs>
      </header>
      <main className="flex flex-1 flex-col gap-4 pt-3 pb-[calc(2rem+var(--safe-b))]">
        <div className="flex items-center gap-3 px-1"><GroupMark mark={group.mark} photo={group.photo} /><p className="min-w-0"><b className="block text-[16px] leading-tight font-black wrap-anywhere">{group.grp_name}</b><span className="text-[13.5px] text-muted">{!group.mine ? "你用站長身分進來，不是成員" : `你是${ROLE[group.mine.role]}${me.owner && group.mine.role !== "admin" ? "，也是站長" : ""}`}</span></p></div>
        <Said error={error}>{said}</Said>
        {!isReady ? <Loading />
          : tab === "review" ? <ReviewTab asking={asking} declined={declined} group={group} isBusy={isBusy} proposals={events.proposals} onDecide={decide} onSettings={isAdmin ? openSettings : undefined} />
          : tab === "members" ? <MembersTab blacks={banned.data} group={group} isBusy={isBusy} members={ranked} trusts={flags.data} onDo={doWhat} onSwitch={flip} />
          : <SettingsTab isAdmin={group.mine?.role === "admin"} isChanged={isChanged} members={ranked} s={s} set={set} waiting={asking.length} onHand={hand} />}
      </main>
      {tab === "settings" && isChanged && (
        <div className="bleed sticky bottom-0 z-10"><div className="foot"><p className="min-w-0 flex-1 text-[15px] font-black" role="status">修改還沒儲存</p><Button isDisabled={!s.name.trim()} isPending={isBusy} onPress={save}>儲存</Button></div></div>
      )}
      <While isOpen={invites}><InviteSheet group={group} isOpen={invites} onOpenChange={setInvites} /></While>
      <Confirm isOpen={leaves} no="繼續改" title="修改還沒儲存" yes="放棄" onOpenChange={setLeaves} onYes={() => {drop(); back();}}>現在離開，這些修改不會保留。</Confirm>
      {doing && <ActDialog key={round} doing={doing} group={group} isOpen={asks} onDone={() => done(doing)} onOpenChange={setAsks} />}
    </div>
  );
}
