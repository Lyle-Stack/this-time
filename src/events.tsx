import type {EventRow, Group, Party, Shown} from "./data.ts";

import {Calendar as CalendarIcon, Check, Clock, ListUl, MapPin} from "@gravity-ui/icons";
import {Skeleton, ToggleButton, ToggleButtonGroup} from "@heroui/react";
import {useLiveQuery} from "@tanstack/react-db";
import {memo} from "react";

import {CONFIG} from "../config.ts";
import {DAY, dayStart, goneAt, isoOf} from "../days.ts";
import {daysText, freeFor, hoursText, isOver} from "../rules.ts";

import {useAt, useFresh, useKept, useNow} from "./data.ts";
import {Paged} from "./find.tsx";
import {useHere} from "./inside.tsx";
import {Back, BAR, CARDS, Failed, HEAD, LONG_PAGE, Opening, photoUrl, StateChip, TOP} from "./parts.tsx";
import {go, goBack} from "./route.ts";

/** An event, and what it is to this person */
export interface Mine extends EventRow {
  party?: Party;
  isHost: boolean;
}

/** All events of a group, the nearest first, with this person's own sign-ups. Apart from them the proposals: a member gets the own ones, whoever runs the group all of them. */
export function useEvents(grp: number) {
  const {data, me} = useHere();
  const [events, parties] = [data.eventsOf(grp), data.mineOf(grp, me.id)];
  const all = useLiveQuery({query: (q) => q.from({row: events}).orderBy(({row}) => row.start_at).orderBy(({row}) => row.id)});
  const mine = useLiveQuery({query: (q) => q.from({row: parties})});
  useFresh(events, parties);
  const now = useNow();
  const rows = useKept(all.data.map((e): Mine => ({...e, party: mine.data.find((p) => p.event === e.id), isHost: e.host === me.id})), (e) => e.id);

  return {
    isReady: all.isReady && mine.isReady,
    isLoadingError: all.isLoadingError || mine.isLoadingError,
    all: rows.filter((e) => !e.proposed),
    // The ones whose time is over go within the hour
    proposals: rows.filter((e) => e.proposed && (e.declined ? goneAt(e.declined) > now : !isOver(e, now))),
  };
}

/** Counted in days from today, not in calendar weeks */
function rangeOf(day: number, now: number) {
  const left = (day - dayStart(now)) / DAY;

  return left <= 0 ? "今天" : left <= 7 ? "近一週" : left <= 30 ? "近一個月" : "之後";
}

function MineChip({event: e, isDone}: {event: Mine; isDone: boolean}) {
  if (e.proposed) return <StateChip tone="yellow">{e.declined ? "已婉拒" : "審核中"}</StateChip>;
  if (e.canceled || (!e.party && !e.isHost)) return null;
  if (e.isHost) return <StateChip tone="purple">我開的</StateChip>;
  if (e.party?.waits) return isDone ? null : <StateChip tone="orange">候補第 {e.party.place} 位</StateChip>;

  return <StateChip tone="purple">{isDone ? "參加過" : "已報名"}</StateChip>;
}

/** How many are in, and the one thing worth knowing about it */
function Seats({event: e, isDone}: {event: Shown; isDone: boolean}) {
  if (isDone) return <span className="text-[13.5px] font-[500] text-muted">{e.canceled ? "已取消" : `${e.joined} 人參加`}</span>;
  const short = (e.min ?? 0) - e.joined;
  const note = !freeFor(e)
    ? e.wait_max ? `${e.joined >= e.max ? "已滿・" : ""}候補 ${e.waiting}/${e.wait_max}` : "已滿"
    : short > 0 ? `還差 ${short} 人成團` : `還有 ${e.max - e.joined} 位`;

  return (
    <span className="flex items-baseline gap-1.5 whitespace-nowrap">
      <b className="text-[15px] font-black">{e.joined}/{e.max}</b>
      <span className="text-[13px] font-[500] text-muted">{note}</span>
    </span>
  );
}

/** The compiler keeps what is inside a component, but not each one of a list: a row of a list needs memo */
export const EventCard = memo(function EventCard({event: e}: {event: Mine}) {
  const isDone = useAt((now) => isOver(e, now));
  const days = useAt((now) => daysText(e, now));

  return (
    <button className="event" type="button" onClick={() => go(`/g/${e.grp}/e/${e.code}`)}>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="line-clamp-2 text-[17px] leading-snug font-black wrap-anywhere">{e.title}</span>
        <span className="mt-1.5 flex gap-1.5 text-[13.5px] leading-5 font-[500]">
          <Clock className="mt-[3px] size-3.5 shrink-0 text-muted" />
          <span className="flex flex-wrap gap-x-2 *:whitespace-nowrap"><span>{days}</span><span>{hoursText(e)}</span></span>
        </span>
        <span className="mt-0.5 flex gap-1.5 text-[13.5px] leading-5 font-[500]">
          <MapPin className="mt-[3px] size-3.5 shrink-0 text-muted" />
          <span className="truncate">{e.place ?? "地點未定"}</span>
        </span>
        <span className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-2"><Seats event={e} isDone={isDone} /><MineChip event={e} isDone={isDone} /></span>
      </span>
      {e.photos[0] && <img alt="" className={`size-24 shrink-0 rounded-[20px] object-cover ${isDone ? "opacity-60" : ""}`} src={photoUrl(e.photos[0])} />}
    </button>
  );
});

export const EventsLoading = () => (
  <div aria-label="載入中" className={`${CARDS} pt-8`} role="status">
    {[0, 1, 2, 3, 4].map((i) => <div key={i} className="event flex-col gap-2.5 pt-5"><Skeleton className="h-5 w-3/5 rounded-lg" /><Skeleton className="h-3.5 w-4/5 rounded-lg" /><Skeleton className="h-3.5 w-1/2 rounded-lg" /></div>)}
  </div>
);

export function EventList({events, now}: {events: Mine[]; now: number}) {
  return [...new Set(events.map((e) => rangeOf(e.day, now)))].map((range) => (
    <section key={range} className="pt-5 first:pt-4">
      <h2 className={HEAD}>{range}</h2>
      <div className={CARDS}>{events.filter((e) => rangeOf(e.day, now) === range).map((e) => <EventCard key={e.id} event={e} />)}</div>
    </section>
  ));
}

export const onDay = <T extends EventRow>(events: T[], day: number) => events.filter((e) => day >= e.day && day <= (e.last_day ?? e.day));

export type View = "list" | "month";
/** How the events are shown, and which ones */
export const Filters = ({view, onView, isFree, onFree}: {view: View; onView: (view: View) => void; isFree: boolean; onFree: (on: boolean) => void}) => (
  <div className="flex items-center justify-between gap-2 pt-2">
    <ToggleButtonGroup disallowEmptySelection aria-label="顯示方式" selectedKeys={[view]} selectionMode="single" size="sm" onSelectionChange={(k) => onView([...k][0] as View)}>
      <ToggleButton id="list"><ListUl />列表</ToggleButton>
      <ToggleButton id="month"><CalendarIcon />月曆</ToggleButton>
    </ToggleButtonGroup>
    <ToggleButtonGroup aria-label="篩選" selectedKeys={isFree ? ["free"] : []} selectionMode="multiple" size="sm" onSelectionChange={(k) => onFree([...k].includes("free"))}>
      <ToggleButton id="free"><span className="tick"><Check /></span>還有位子</ToggleButton>
    </ToggleButtonGroup>
  </div>
);

export function Ended({group}: {group: Group}) {
  const now = useNow();
  const {all, isReady, isLoadingError} = useEvents(group.grp);
  if (isLoadingError) return <Failed />;
  const [title, back] = ["已結束的活動", `/g/${group.grp}`];
  if (!isReady) return <Opening back={back} title={title} />;
  const events = all.filter((e) => isOver(e, now)).reverse();
  const monthOf = (e: Mine) => isoOf(e.day).slice(0, 7);

  return (
    <div className={LONG_PAGE}>
      <header className={`${BAR} pb-3`}><div className={TOP}><Back onPress={() => goBack(back)} /><h1 className="text-xl font-black">{title}</h1></div></header>
      <main>
        <Paged items={events}>{(part) => [...new Set(part.map(monthOf))].map((m) => (
          <section key={m} className="pt-4">
            <h2 className={HEAD}>{Number(m.slice(0, 4))} 年 {Number(m.slice(5))} 月</h2>
            <div className={CARDS}>{part.filter((e) => monthOf(e) === m).map((e) => <EventCard key={e.id} event={e} />)}</div>
          </section>
        ))}</Paged>
        <p className="pt-6 text-center text-[13.5px] text-muted">{events.length ? "只保留" : "還沒有結束的活動。只保留"}最近 {CONFIG.keepEndedDays} 天的活動</p>
      </main>
    </div>
  );
}
