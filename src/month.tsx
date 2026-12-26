import type {EventRow} from "./data.ts";
import type {Mine} from "./events.tsx";

import {Calendar} from "@heroui/react";
import {parseDate} from "@internationalized/date";

import {CONFIG} from "../config.ts";
import {atOf, dayText, isoOf} from "../days.ts";

import {EventCard, onDay} from "./events.tsx";
import {HEAD} from "./parts.tsx";

/** A dot for a one-day event, one unbroken line for an event of several days */
function Marks({day, events}: {day: number; events: EventRow[]}) {
  const spans = events.filter((e) => e.last_day);

  return (
    <>
      {events.length > spans.length && <Calendar.CellIndicator />}
      {spans.length > 0 && <span className="span-line" data-end={spans.every((e) => e.last_day === day) || undefined} data-start={spans.every((e) => e.day === day) || undefined} />}
    </>
  );
}

export function Month({events, day, onPick, now}: {events: Mine[]; day: number; onPick: (day: number) => void; now: number}) {
  const list = onDay(events, day);

  return (
    <div className="pt-4 md:grid md:grid-cols-2 md:items-start md:gap-4">
      <div className="rounded-[28px] bg-surface p-4 pb-6 shadow-(--pouf-row)">
        <Calendar aria-label="活動月曆" className="w-full max-w-none" firstDayOfWeek={CONFIG.weekStart} value={parseDate(isoOf(day))} onChange={(d) => onPick(atOf(d.toString()))}>
          <Calendar.Header><Calendar.Heading /><Calendar.NavButton slot="previous" /><Calendar.NavButton slot="next" /></Calendar.Header>
          <Calendar.Grid>
            <Calendar.GridHeader>{(d) => <Calendar.HeaderCell>{d}</Calendar.HeaderCell>}</Calendar.GridHeader>
            <Calendar.GridBody>
              {(date) => {
                const at = atOf(date.toString());

                return <Calendar.Cell date={date}>{({formattedDate}) => <>{formattedDate}<Marks day={at} events={onDay(events, at)} /></>}</Calendar.Cell>;
              }}
            </Calendar.GridBody>
          </Calendar.Grid>
        </Calendar>
      </div>
      <section aria-live="polite" className="pt-5 md:pt-0">
        <h2 className={HEAD}>{dayText(day, now)}{list.length > 0 && <span className="ml-3 font-bold text-muted">{list.length} 個活動</span>}</h2>
        {list.length ? <div className="grid grid-cols-1 gap-3">{list.map((e) => <EventCard key={e.id} event={e} />)}</div> : <p className="rounded-[24px] bg-surface p-5 pb-6 text-center text-[15px] text-muted shadow-(--pouf-row)">這天沒有活動</p>}
      </section>
    </div>
  );
}
