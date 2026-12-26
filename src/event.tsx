import type {ComponentType, ReactNode, SVGProps} from "react";
import type {EventRow, Group, Party, Shown} from "./data.ts";
import type {Mine} from "./events.tsx";

import {ArrowShapeTurnUpRight, Calendar, CircleDollar, Clock, Flag, MapPin, Megaphone, Pencil, Person as PersonIcon, Tag} from "@gravity-ui/icons";
import {Button} from "@heroui/react";
import {useLiveQuery} from "@tanstack/react-db";
import {useState} from "react";

import {CONFIG} from "../config.ts";
import {DAY, dayText, goneAt, isoOf, timeText} from "../days.ts";
import {canLeave, daysText, feeText, fillsItself, freeFor, hoursText, isOver} from "../rules.ts";

import {useFresh, useNow, useWork} from "./data.ts";
import {useEvents} from "./events.tsx";
import {HostMenu, LogSheet, NoticeSheet, StopDialog} from "./hosting.tsx";
import {useHere} from "./inside.tsx";
import {Back, BAR, Face, Failed, Loading, Notice, Opening, PAGE, Person, photoUrl, Said, StateChip, TOP} from "./parts.tsx";
import {NameSheet} from "./people.tsx";
import {go, goBack, staying, told} from "./route.ts";
import {ShareSheet} from "./share.tsx";
import {after, Confirm} from "./sheet.tsx";
import {SignUpSheet} from "./signup.tsx";

/** What this person can do now; the bar at the bottom of the page shows it */
type Can = "join" | "queue" | "full" | "joined" | "locked" | "waiting" | "gap" | "confirm" | "ended" | "canceled";
export function canDo(e: Mine, now: number): Can {
  if (e.canceled) return "canceled";
  if (isOver(e, now)) return "ended";
  const free = e.max - e.joined;
  if (e.party?.waits) {
    if (e.party.place > 1 || free <= 0) return "waiting";
    // Next in line, with a free place: only too many friends or the hour are in the way
    if (fillsItself(e, now)) return "gap";

    return 1 + e.party.friends.length <= free ? "confirm" : "waiting";
  }
  if (e.party) return e.isHost || canLeave(e, now) ? "joined" : "locked";
  if (freeFor(e)) return "join";

  return e.waiting < e.wait_max ? "queue" : "full";
}

/** Who to ask about this event */
export const bossOf = (e: EventRow) => (e.host ? "主揪" : "管理員");

/** Never wraps or shrinks; the words on its left do */
const ASIDE = "-mt-1.5 shrink-0 px-2.5 whitespace-nowrap";
const CARD = "rounded-[28px] bg-surface p-4.5 pb-6 shadow-(--pouf-row)";
const WARN = "rounded-[28px] bg-(--pouf-panel-warning) p-4.5 pb-6 shadow-(--pouf-row)";

const Info = ({icon: Icon, label, children, note, action}: {icon: ComponentType<SVGProps<SVGSVGElement>>; label?: string; children: ReactNode; note?: string | null; action?: ReactNode}) => (
  <div className="flex items-start gap-3">
    <Icon className="mt-[5px] size-4.5 shrink-0 text-muted" />
    <div className="min-w-0 flex-1 text-[15.5px] leading-[26px] font-[500] wrap-anywhere">{label && <p className="text-[13.5px] leading-6 text-muted">{label}</p>}{children}{note && <p className="text-[13.5px] leading-5 font-[500] text-muted">{note}</p>}</div>
    {action}
  </div>
);

/** An iPhone asks which calendar takes the file; other phones have Google's own page for it */
function calendarUrl(e: Shown) {
  if (/iPhone|iPad|Macintosh/.test(navigator.userAgent)) return `${location.origin}/app/event/${e.code}/ics`;
  const time = (at: number) => new Date(at).toISOString().replace(/[-:]|\.\d+/g, "");
  const date = (at: number) => isoOf(at).replaceAll("-", "");
  const last = e.last_day ?? e.day;
  const dates = e.hour === null ? `${date(e.day)}/${date(last + DAY)}` : `${time(e.start_at)}/${time(e.end_hour === null && !e.last_day ? e.start_at : Math.ceil(e.end_at / 1000) * 1000)}`;

  return `https://calendar.google.com/calendar/render?${new URLSearchParams({action: "TEMPLATE", text: e.title, dates, location: e.place ?? "", details: e.meet ? `集合地點：${e.meet}` : ""})}`;
}

/** The facts of an event; without `host` for someone who is not in the group */
function Facts({event: e, now, onOutside, host, isDraft}: {event: Shown; now: number; onOutside: (url: string) => void; host?: ReactNode; /** Nobody can come yet */ isDraft?: boolean}) {
  const map = e.map ?? `https://www.google.com/maps/search/?${new URLSearchParams({api: "1", query: e.place ?? ""})}`;

  return (
    <div className={`${CARD} flex flex-col gap-4`}>
      <Info action={!isDraft && !isOver(e, now) && <Button className={ASIDE} size="sm" variant="tertiary" onPress={() => onOutside(calendarUrl(e))}><Calendar />加入日曆</Button>} icon={Clock}>{daysText(e, now)}<br />{hoursText(e)}</Info>
      <Info action={e.place && <Button className={ASIDE} size="sm" variant="tertiary" onPress={() => onOutside(map)}><MapPin />查看地圖</Button>} icon={MapPin} note={e.place && !e.map ? "用名稱搜尋，位置可能不準" : undefined}>{e.place ?? "地點未定"}</Info>
      {e.meet && <Info icon={Flag} label="集合地點">{e.meet}</Info>}
      <Info icon={CircleDollar} note={e.fee_note}>{feeText(e)}</Info>
      {e.fields.map(([label, value]) => <Info key={label} icon={Tag} label={label}>{value}</Info>)}
      {host && <div className="flex items-center gap-3"><PersonIcon className="size-4.5 shrink-0 text-muted" />{host}</div>}
    </div>
  );
}

function Photos({photos}: {photos: string[]}) {
  if (photos.length === 0) return null;
  if (photos.length === 1) return <img alt="活動照片" className="aspect-[4/3] w-full rounded-[28px] object-cover md:aspect-[2/1]" src={photoUrl(photos[0])} />;

  return <div className="photos">{photos.map((p, i) => <img key={p} alt={`活動照片 ${i + 1}`} className="aspect-[4/3] w-[86%] shrink-0 snap-start rounded-[28px] object-cover md:w-auto md:min-w-0 md:flex-1" src={photoUrl(p)} />)}</div>;
}

const Words = ({text}: {text: string}) => <section className={CARD}><h2 className="text-[15px] font-black">說明</h2><p className="mt-1.5 text-[15px] leading-6.5 font-[500] whitespace-pre-wrap wrap-anywhere">{text}</p></section>;

/** What this person can do, always in reach at the bottom */
const ActionBar = ({main, note, action}: {main: string; note?: string; action?: ReactNode}) => (
  <div className="bleed sticky bottom-0 z-10">
    <div className="foot">
      <p className="min-w-0 flex-1" role="status"><b className="block text-[17px] leading-snug font-black">{main}</b>{note && <span className="block text-[13.5px] leading-snug font-[500] text-muted">{note}</span>}</p>
      {action}
    </div>
  </div>
);

function MemberBar({event: e, now, isVisit, onOpen}: {event: Mine; now: number; /** The site owner, who is not in the group */ isVisit: boolean; onOpen: (what: "signup" | "edit") => void}) {
  const can = canDo(e, now);
  const seats = `${e.joined}/${e.max}`;
  const mates = e.party?.friends.length ? `你和 ${e.party.friends.length} 位朋友` : "";
  const join = (text: string) => <Button onPress={() => onOpen("signup")}>{text}</Button>;
  const edit = (text = "修改") => <Button variant="tertiary" onPress={() => onOpen("edit")}>{text}</Button>;

  if (isVisit && can !== "canceled" && can !== "ended") return <ActionBar main={`${seats} 人`} note="站長不是成員，不能報名" />;

  switch (can) {
    case "canceled": return <ActionBar main="活動取消了" />;
    case "ended": return <ActionBar main="活動結束了" note={`${e.joined} 人參加`} />;
    case "join": return <ActionBar action={join("報名")} main={`還有 ${e.max - e.joined} 位`} note={e.min && e.min > e.joined ? `${seats}，還差 ${e.min - e.joined} 人成團` : `${seats} 人`} />;
    case "queue": return <ActionBar action={join("排候補")} main={e.joined < e.max ? "空位留給候補的人" : "已滿"} note={`${seats}，候補 ${e.waiting}/${e.wait_max}`} />;
    case "full": return <ActionBar main={e.joined < e.max ? "空位留給候補的人" : "已滿"} note={e.wait_max ? `${seats}，候補也滿了` : seats} />;
    case "joined": return e.isHost ? <ActionBar action={edit("修改報名")} main="已報名" note={mates ? `你是主揪，${mates}` : "你是主揪"} /> : <ActionBar action={edit()} main="已報名" note={mates || `${seats} 人`} />;
    case "locked": return <ActionBar main="已報名" note={now < e.start_at ? `開始前 ${e.leave_hours} 小時內，要退出請找${bossOf(e)}` : `活動開始了，要退出請找${bossOf(e)}`} />;
    case "confirm": return <ActionBar action={edit()} main={`有空位，等${bossOf(e)}確認`} note={`候補第 ${e.party!.place} 位`} />;
    default: return <ActionBar action={edit()} main={`候補第 ${e.party!.place} 位`} note={mates || (fillsItself(e, now) ? "有空位會自動遞補" : `有空位時，由${bossOf(e)}確認`)} />;
  }
}

/** A few faces, and the way to the whole list */
const Faces = ({parties, label, onOpen}: {parties: Party[]; label: string; onOpen: () => void}) => (
  <div className="flex items-center gap-3">
    {parties.length ? <span aria-hidden className="flex flex-1 -space-x-2.5">{parties.slice(0, 5).map((p) => <Face key={p.id} {...p} />)}</span> : <span className="flex-1 text-[14.5px] text-muted">還沒有人報名</span>}
    <Button size="sm" variant="tertiary" onPress={onOpen}>{label}</Button>
  </div>
);

type Open = "signup" | "edit" | "names" | "share" | "notice" | "log" | "cancel" | "end" | "old";

/** What the list of names and the sign-up would show later, for whoever decides now */
function Limits({event: e}: {event: EventRow}) {
  const rows = [["人數上限", `${e.max} 人`], ["候補名額", e.wait_max ? `${e.wait_max} 人` : "不開候補"], ["最少幾人成團", e.min ? `${e.min} 人` : "不設"], ["每人最多帶朋友", e.mates === null ? "不限" : `${e.mates} 位`], ["退出期限", `開始前 ${e.leave_hours} 小時`], ["遞補要確認", `開始前 ${e.confirm_hours} 小時內`]];

  return (
    <section className={CARD}>
      <h2 className="text-[15px] font-black">人數和報名規則</h2>
      <dl className="mt-2.5 flex flex-col gap-1.5 text-[15px] leading-6">{rows.map(([what, how]) => <div key={what} className="flex justify-between gap-4"><dt className="text-muted">{what}</dt><dd className="text-right font-bold">{how}</dd></div>)}</dl>
    </section>
  );
}

/** An event that waits for a yes, or got a no: only for the member who proposed it, and for whoever decides */
function ProposalView({event: e, group}: {event: Mine; group: Group}) {
  const {data, me, line} = useHere();
  const now = useNow();
  const [isSent] = useState(() => told() === "sent");
  const {runs} = group;
  const others = useEvents(group.grp);
  // Helpers and the admin have no limit of their own
  const members = useLiveQuery({query: (q) => (runs && e.declined ? q.from({row: data.membersOf(group.grp)}) : undefined)}).data;
  const work = useWork();
  const [photos, about] = [e.photos, data.about(e, me.id)];
  const own = [...others.all, ...others.proposals].filter((x) => x.host === e.host && !x.declined && !isOver(x, now)).length;
  /** Why the no cannot become a yes any more */
  const over = isOver(e, now) ? "活動的時間已經過了"
    : group.live + group.pending >= CONFIG.maxLive ? `團體已經有 ${CONFIG.maxLive} 個還沒結束的活動`
    : members?.some((m) => m.user === e.host && m.role === "member") && own >= group.own_max ? `${e.host_name}已經有 ${group.own_max} 個還沒結束的活動`
    : undefined;
  const decide = (yes: boolean) => void work.run(async () => {await data.send("review", {event: e.id, yes}, ...about);});
  const takeBack = () => void work.run(async () => {
    const isHere = staying();
    await data.send("unpropose", {event: e.id}, ...about);
    if (isHere()) goBack(`/g/${e.grp}`);
  });
  const gone = e.declined && `${dayText(goneAt(e.declined))} 自動刪除`;

  const bar = () => {
    if (runs && gone) return <ActionBar action={<Button className="shrink-0" isDisabled={!!over} isPending={work.isBusy} onPress={() => decide(true)}>改成核准</Button>} main="已婉拒" note={over ?? gone} />;
    if (gone) return <ActionBar main="已婉拒" note={`${gone}，可以另外開新的`} />;
    if (runs) {
      return (
        <ActionBar
          action={
            <div className="flex shrink-0 gap-2.5">
              <Confirm button={<Button isDisabled={work.isBusy} variant="danger-soft">婉拒</Button>} title={`要婉拒「${e.title}」嗎？`} yes="婉拒" onYes={() => decide(false)}>{e.host_name}會看到「已婉拒」{CONFIG.keepDeclinedDays} 天，之後自動刪除。這段時間都可以改成核准。不用寫原因。</Confirm>
              <Button isPending={work.isBusy} onPress={() => decide(true)}>核准</Button>
            </div>
          }
          main="等你審核" note={`${e.host_name}提案`}
        />
      );
    }

    return (
      <ActionBar
        action={
          <div className="flex shrink-0 gap-2.5">
            <Confirm button={<Button isDisabled={work.isBusy} variant="danger-soft">撤回</Button>} no="留著" title={`要撤回「${e.title}」嗎？`} yes="撤回" onYes={takeBack}>填好的內容會一起刪除。</Confirm>
            <Button variant="tertiary" onPress={() => go(`/g/${e.grp}/e/${e.code}/edit`)}>修改</Button>
          </div>
        }
        main="審核中" note="核准後大家才看得到"
      />
    );
  };

  return (
    <div className={`${PAGE} flex flex-col`}>
      <header className={`${BAR} pb-3`}><div className={TOP}><Back onPress={() => goBack(`/g/${e.grp}`)} /></div></header>
      <main className="flex flex-1 flex-col gap-4 pt-1 pb-6">
        <Said error={work.error}>{isSent && !e.declined ? "送出了，核准後大家就看得到" : undefined}</Said>
        <Photos photos={photos} />
        <div className="px-1">
          <h1 className="text-[25px] leading-tight font-black text-balance wrap-anywhere">{e.title}</h1>
          <div className="mt-2 flex flex-wrap gap-2"><StateChip tone="yellow">{e.declined ? "已婉拒" : runs ? "待審核" : "審核中"}</StateChip></div>
        </div>
        <Facts isDraft event={e} host={<Person chip="主揪" line={e.host_line!} name={e.host_name!} picture={e.host_picture} />} now={now} onOutside={line.openOutside} />
        {e.text && <Words text={e.text} />}
        <Limits event={e} />
      </main>
      {bar()}
    </div>
  );
}

function EventView({event: e, group}: {event: Mine; group: Group}) {
  const {data, line} = useHere();
  const now = useNow();
  /** What the form before this page has to say: "new" and how many, or "moved" */
  const [said] = useState(told);
  const [open, setOpen] = useState<Open | undefined>(said?.startsWith("new") ? "share" : said === "moved" ? "notice" : undefined);
  const [isFresh, setFresh] = useState(!!said);
  /** The notice that is changed, or was last: closing by accident keeps what was typed */
  const [note, setNote] = useState<number>();
  const sheet = (what: Open) => ({isOpen: open === what, onOpenChange: (is: boolean) => {
    setOpen(after(what, is));
    // Not while it slides away
    if (!is) setTimeout(() => setFresh(false), 400);
  }});
  const [parties, answers, notices] = [data.partiesOf(e.id), data.answersOf(e.id), data.noticesOf(e.id)];
  const people = useLiveQuery({query: (q) => q.from({row: parties}).orderBy(({row}) => row.since).orderBy(({row}) => row.id)});
  const filled = useLiveQuery({query: (q) => q.from({row: answers})});
  const news = useLiveQuery({query: (q) => q.from({row: notices}).orderBy(({row}) => row.id, "desc")});
  useFresh(parties, answers, notices);

  if (people.isLoadingError || filled.isLoadingError || news.isLoadingError) return <Failed />;
  /** The event itself is known from the list. Who is in it, and what was announced, comes a moment later, all at once. */
  const isReady = people.isReady && filled.isReady && news.isReady;

  const isHelper = !!group.runs;
  const staff = isHelper ? "helper" : e.isHost ? "host" : undefined;
  const isDone = isOver(e, now);
  const can = canDo(e, now);
  const inside = people.data.filter((p) => !p.waits);
  const myMark = filled.data.find((f) => f.id === e.party?.seat)?.label;
  const short = (e.min ?? 0) - e.joined;
  const outside = line.openOutside;

  return (
    <div className={`${PAGE} flex flex-col`}>
      <header className={`${BAR} pb-3`}>
        <div className={TOP}>
          <Back onPress={() => goBack(`/g/${e.grp}`)} />
          <div className="ml-auto flex gap-2">
            {staff && <HostMenu canRepeat={isHelper && !!group.mine} event={e} now={now} onOpen={setOpen} />}
            {!isDone && <Button size="sm" variant="tertiary" onPress={() => setOpen("share")}><ArrowShapeTurnUpRight />分享</Button>}
          </div>
        </div>
      </header>
      <main className="flex flex-1 flex-col gap-4 pt-1 pb-6">
        <Photos photos={e.photos} />
        <div className="px-1">
          <h1 className="text-[25px] leading-tight font-black text-balance wrap-anywhere">{e.title}</h1>
          <div className="mt-2 flex flex-wrap gap-2 empty:hidden">
            {!isDone && e.party && !e.party.waits ? <StateChip tone="purple">已報名</StateChip> : null}
            {myMark && <StateChip tone="mint">{myMark}</StateChip>}
            {!isDone && e.party?.waits ? <StateChip tone="orange">候補第 {e.party.place} 位</StateChip> : null}
            {!isDone && short > 0 && <StateChip tone="yellow">還差 {short} 人成團</StateChip>}
            {isDone && <StateChip tone="yellow">{e.canceled ? "已取消" : "已結束"}</StateChip>}
          </div>
        </div>
        {!isReady ? <Loading /> : (
          <>
            {can === "gap" && (
              <div className={WARN}>
                <b className="text-[16px] font-black">有 {e.max - e.joined} 個空位，你們有 {1 + e.party!.friends.length} 人</b>
                <p className="mt-1 text-[14.5px] leading-6">按下面的「修改」少帶一位朋友，就能馬上參加，或是繼續等到夠坐。這個空位會先留給你們。</p>
              </div>
            )}
            {!e.host && isHelper && !isDone && (
              <div className={WARN}>
                <b className="text-[16px] font-black">這個活動沒有主揪</b>
                <p className="mt-1 text-[14.5px] leading-6">現在由管理員和小幫手管理。到名單按 ⋯，可以請一位參加的人當主揪。</p>
              </div>
            )}
            {news.data.map((n) => (
              <section key={n.id} className="rounded-[28px] bg-(--pouf-panel-accent) p-4.5 pb-6 shadow-(--pouf-row)">
                <div className="flex items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-[15px] font-black"><Megaphone className="size-4.5" />公告</h2>{staff && <Button className="-my-1" size="sm" variant="secondary" onPress={() => {setNote(n.id); setOpen("old");}}><Pencil />修改</Button>}</div>
                <p className="mt-1.5 text-[15px] leading-6 whitespace-pre-wrap wrap-anywhere">{n.text}</p>
                <p className="mt-2 text-[13px] font-[500] wrap-anywhere text-muted">{n.name}・{timeText(n.at)}</p>
              </section>
            ))}
            <Facts
              event={e}
              host={e.host ? <Person chip="主揪" line={e.host_line!} name={e.host_name!} picture={e.host_picture} /> : <p className="text-[15px] leading-6 font-[500]">管理員代管<span className="block text-[13.5px] leading-5 text-muted">目前沒有主揪，有問題請找管理員</span></p>}
              now={now}
              onOutside={outside}
            />
            {e.text && <Words text={e.text} />}
            <section className={CARD}>
              <h2 className="mb-3 text-[15px] font-black">{isDone && !e.canceled ? "參加的人" : "已報名"} {e.joined}/{e.max}{e.waiting > 0 && <span className="ml-3 text-muted">候補 {e.waiting}/{e.wait_max}</span>}</h2>
              <Faces label={staff ? (e.fee === "free" ? "名單和簽到" : "名單和收款") : "看名單"} parties={inside} onOpen={() => setOpen("names")} />
            </section>
          </>
        )}
      </main>
      <MemberBar event={e} isVisit={!group.mine} now={now} onOpen={setOpen} />
      {isReady && (
        <>
          <NameSheet event={e} labels={group.labels} filled={filled.data} now={now} parties={people.data} staff={staff} {...sheet("names")} />
          <SignUpSheet event={e} now={now} {...sheet("signup")} />
          {e.party && <SignUpSheet event={e} filled={filled.data} isHelper={isHelper} now={now} party={e.party} {...sheet("edit")} />}
          <ShareSheet event={e} opened={isFresh && said?.startsWith("new") ? Number(said.slice(4)) : 0} parties={people.data} {...sheet("share")} />
          {staff && (
            <>
              <NoticeSheet event={e} text={isFresh && said === "moved" ? `時間改成 ${daysText(e, now)} ${hoursText(e)}，請大家確認能不能來。` : ""} title={isFresh && said === "moved" ? "時間改了，要發公告嗎？" : undefined} {...sheet("notice")} />
              <NoticeSheet key={note} isOld event={e} notice={news.data.find((n) => n.id === note)} {...sheet("old")} />
              <LogSheet event={e} {...sheet("log")} />
              <StopDialog event={e} kind="cancel" {...sheet("cancel")} />
              <StopDialog event={e} kind="end" {...sheet("end")} />
            </>
          )}
        </>
      )}
    </div>
  );
}

const Gone = ({grp}: {grp?: number}) => <Notice action={grp ? <Button onPress={() => go(`/g/${grp}`)}>看其他活動</Button> : undefined} emoji="hourglass" title="找不到這個活動">可能已經刪除。結束的活動只保留 {CONFIG.keepEndedDays} 天。</Notice>;

/** The page of an event, for someone in its group */
export function EventPage({group, code}: {group: Group; code: string}) {
  const {all, proposals, isReady, isLoadingError} = useEvents(group.grp);
  const event = [...all, ...proposals].find((e) => e.code === code);
  if (isLoadingError) return <Failed />;
  if (!isReady) return <Opening back={`/g/${group.grp}`} />;

  if (!event) return <Gone grp={group.grp} />;

  return event.proposed ? <ProposalView key={event.id} event={event} group={group} /> : <EventView key={event.id} event={event} group={group} />;
}

export {ActionBar, Facts, Gone, Photos, Words};
