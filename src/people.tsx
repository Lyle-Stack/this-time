import type {Answers, Ask} from "../rules.ts";
import type {Filled, Party} from "./data.ts";
import type {Mine} from "./events.tsx";
import type {SheetProps} from "./sheet.tsx";

import {Button} from "@heroui/react";
import {useLiveQuery} from "@tanstack/react-db";
import {memo, useState} from "react";

import {CONFIG} from "../config.ts";
import {fillsItself, isOver} from "../rules.ts";

import {Refused, useWork, wordsFor} from "./data.ts";
import {Find, Paged, useFind} from "./find.tsx";
import {Came, Paid, PersonMenu} from "./hosting.tsx";
import {useHere} from "./inside.tsx";
import {Person, Said} from "./parts.tsx";
import {Confirm, Sheet} from "./sheet.tsx";

/** What someone filled in, question by question; long ones wrap and nothing is cut */
const Answered = ({asks, answers = {}}: {asks: Ask[]; answers?: Answers}) => (
  <dl className="mt-2.5 flex flex-wrap gap-x-4 gap-y-3 text-[14px] leading-[19px]">
    {asks.map((a) => <div key={a.label} className="flex min-w-0 gap-1.5"><dt className="max-w-[6em] shrink-0 wrap-anywhere text-muted">{a.label}</dt><dd className={answers[a.label] ? "font-bold wrap-anywhere" : "font-[500] text-muted"}>{answers[a.label] ?? "沒填"}</dd></div>)}
  </dl>
);

const sizeOf = (p: Party) => 1 + p.friends.length;
const seatsOf = (p: Party) => [p.seat, ...p.friends.map((f) => f.id)];

interface RowProps {
  event: Mine;
  party: Party;
  /** What was filled in for this party alone */
  own: Filled[];
  staff?: "host" | "helper";
  /** Kinds of payment the group added */
  labels: string[];
  isDone: boolean;
  /** The member to put on the white list; only for somebody new */
  strange?: number;
  /** Off the waitlist now: the next one in turn, or this one before the names given */
  move?: {before?: string};
  isBusy?: boolean;
  onAct: (path: string, body: object) => void;
  onMark: (seats: number[], label: string | null) => void;
}

/** One sign-up in the list of names. The list cuts `own` and `move` out anew at every drawing, so here it counts what is in them: a mark for one person draws one row, not all. */
const PartyRow = memo(function PartyRow({event: e, party: p, own, staff, labels, isDone, strange, move, isBusy, onAct, onMark}: RowProps) {
  const {me} = useHere();
  const asks = staff ? e.asks : [];
  const isTall = asks.length > 0 || (!!staff && !p.waits);
  const size = sizeOf(p);
  const of = (seat: number) => own.find((f) => f.id === seat);
  const whose = [p.user === me.id ? "你" : "", p.user === e.host ? "主揪" : ""].filter(Boolean);
  const control = (seats: number[], who: string, about?: string) => {
    const label = of(seats[0])?.label ?? undefined;

    return e.fee === "free" ? <Came isOn={!!label} who={who} onChange={(on) => onMark(seats, on ? "已到" : null)} /> : <Paid about={about} labels={labels} value={label} who={who} onChange={(v) => onMark(seats, v ?? null)} />;
  };

  return (
    <li className="rounded-[22px] bg-(--pouf-control) p-3.5 pb-4.5 shadow-(--pouf-row)">
      <div className="flex items-center gap-2">
        {p.waits ? <b className="w-6 shrink-0 text-center text-[17px] font-black">{p.place}</b> : null}
        <div className="min-w-0 flex-1"><Person chip={whose.length ? whose.join("・") : undefined} isNew={strange !== undefined} line={p.line} name={p.name} picture={p.picture} /></div>
        {staff && p.user !== e.host && !isDone && (
          <PersonMenu
            hasHost={!!e.host} party={p}
            onHost={staff === "helper" && !p.waits ? () => onAct("host", {party: p.id}) : undefined}
            onRemove={() => onAct("remove", {party: p.id})}
            onTrust={strange === undefined ? undefined : () => onAct("trust", {grp: e.grp, member: strange, on: true})}
          />
        )}
      </div>
      {asks.length > 0 && <Answered answers={of(p.seat)?.answers} asks={asks} />}
      {staff && !p.waits && <div className="mt-3 flex items-center justify-between gap-2"><span className="text-[14px] font-bold text-muted">{size} 人{e.fee === "each" && `，${(e.amount! * size).toLocaleString()} 元`}</span>{control(seatsOf(p), p.name, size > 1 ? `${p.name}和朋友一起標記` : undefined)}</div>}
      {move && (
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="text-[14px] font-bold text-muted">{size} 人</span>
          {move.before === undefined ? <Button isDisabled={isBusy} size="sm" onPress={() => onAct("letin", {party: p.id})}>補上</Button> : (
            <Confirm isPlain button={<Button isDisabled={isBusy} size="sm" variant="secondary">先補上</Button>} no="照順序" title={`要先補上「${p.name}」嗎？`} yes="先補上" onYes={() => onAct("letin", {party: p.id})}>{move.before}排在前面，順位會保留。</Confirm>
          )}
        </div>
      )}
      {p.friends.length > 0 && (
        <ul aria-label="一起來的朋友" className={isTall ? "" : "mt-2 flex flex-wrap gap-x-4 gap-y-0.5"}>
          {p.friends.map((f) => (
            <li key={f.id} className={isTall ? "mt-4 border-t-2 border-(--pouf-quiet-fill) pt-3" : ""}>
              <div className="flex items-center justify-between gap-3"><p className="text-[15px] leading-6 wrap-anywhere"><span className="mr-1.5 text-[14px] text-muted">朋友</span><b className="font-black">{f.name}</b></p>{staff && !p.waits && <span className="shrink-0">{control([f.id], f.name)}</span>}</div>
              {asks.length > 0 && <Answered answers={of(f.id)?.answers} asks={asks} />}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}, (a, b) => {
  const {own: ownA, move: moveA, ...restA} = a;
  const {own: ownB, move: moveB, ...restB} = b;

  return ownA.length === ownB.length && ownA.every((f, i) => f === ownB[i])
    && !moveA === !moveB && moveA?.before === moveB?.before
    && (Object.keys({...restA, ...restB}) as (keyof typeof restA)[]).every((k) => restA[k] === restB[k]);
});

/** Everyone sees who; whoever runs the event also sees what was filled in, and marks who paid or came. Only helpers see who is new. */
export function NameSheet({event: e, labels, parties, filled, staff, now, ...sheet}: SheetProps & {event: Mine; labels: string[]; parties: Party[]; filled: Filled[]; staff?: "host" | "helper"; now: number}) {
  const {data, me} = useHere();
  const isHelper = staff === "helper";
  const {data: trusts, isLoadingError} = useLiveQuery({query: (q) => (isHelper ? q.from({row: data.trustsOf(e.grp)}) : undefined)});
  const {run, isBusy, error: wrong} = useWork();
  const [error, setError] = useState<string>();
  const find = useFind();
  const has = (p: Party) => find.has(p.name, p.line, ...p.friends.map((f) => f.name));
  const [inside, waiting] = [parties.filter((p) => !p.waits), parties.filter((p) => p.waits)];
  const here = inside.filter(has);
  const isDone = isOver(e, now);
  const free = e.max - e.joined;
  const each = e.fee === "each" ? e.amount! : 0;
  const isFree = e.fee === "free";
  const seats = new Set(inside.flatMap(seatsOf));
  const done = filled.filter((f) => f.label && seats.has(f.id)).length;
  const act = (path: string, body: object) => void run(async () => {
    setError(undefined);
    await data.send(path, {event: e.id, ...body}, ...data.about(e, me.id), data.trustsOf(e.grp));
  });
  const mark = (ids: number[], label: string | null) => {
    setError(undefined);
    const list = data.answersOf(e.id);
    const has = () => ids.every((id) => list.has(id));
    const put = () => {
      if (!has()) throw new Refused("notin");

      return list.update(ids, (rows) => {for (const row of rows) row.label = label;}).when("settled");
    };
    // Someone who came a moment ago stands in the list of names before what they filled in is here
    (has() ? put() : list.utils.refetch().then(put)).then(() => {if (label) void data.trustsOf(e.grp).utils.refetch();}, (no: unknown) => {
      console.error(no);
      setError(wordsFor(no));
    });
  };
  const isLate = !fillsItself(e, now);
  const first = waiting[0];
  const isStuck = free > 0 && !!first && sizeOf(first) > free;
  /** In turn near the start: whoever runs the event says yes. Out of turn: only a helper or the admin. */
  const moveOf = (p: Party) => {
    if (!staff || isDone || sizeOf(p) > free) return undefined;
    if (p === first) return isLate ? {} : undefined;

    return isStuck && isHelper ? {before: waiting.slice(0, waiting.indexOf(p)).map((x) => x.name).join("、")} : undefined;
  };
  const row = (p: Party) => {
    const own = seatsOf(p);

    return <PartyRow key={p.id} event={e} isBusy={p.waits ? isBusy : undefined} isDone={isDone} labels={labels} move={p.waits ? moveOf(p) : undefined} own={filled.filter((f) => own.includes(f.id))} party={p} staff={staff} strange={trusts?.find((t) => t.user === p.user && !t.trusted)?.id} onAct={act} onMark={mark} />;
  };
  const rows = (part: Party[]) => <ul className="flex flex-col gap-3">{part.map(row)}</ul>;

  return (
    <Sheet title={staff ? (isFree ? "名單和簽到" : "名單和收款") : "名單"} {...sheet}>
      <Said error={wrong ?? error} />
      {isLoadingError && <p className="px-1 text-[14px] text-muted">現在看不出誰是新人，其他都正常。</p>}
      {parties.length > CONFIG.searchFrom && <Find by="稱呼、LINE 名稱或朋友" find={find} />}
      <section>
        <h3 className="mb-2.5 flex items-baseline justify-between gap-3 text-[15px] font-black">已報名 {e.joined}/{e.max}{staff && <span className="text-[14px] text-muted">{isFree ? "已到" : "已收"} {done} 人{each && done ? `，${(each * done).toLocaleString()} 元` : ""}</span>}</h3>
        {here.length === 0 && <p className="py-3 text-center text-[15px] text-muted">{find.word ? "找不到這個人" : "還沒有人報名"}</p>}
        <Paged key={find.word} items={here}>{rows}</Paged>
      </section>
      {waiting.some(has) && (
        <section className="pt-2">
          <h3 className="mb-2.5 text-[15px] font-black">候補 {e.waiting}/{e.wait_max}</h3>
          {staff && !isDone && isStuck && <p className="mb-3 rounded-[22px] bg-(--pouf-panel-warning) p-4 text-[14.5px] leading-[21px]"><b className="block text-[15px] font-black">有 {free} 個空位，第 1 位要 {sizeOf(first)} 個</b>{isHelper ? "可以先補後面的人，或等到夠坐。" : "位子會先留著。要先補後面的人，請找管理員或小幫手。"}</p>}
          {staff && !isDone && !isStuck && free > 0 && isLate && <p className="mb-3 rounded-[22px] bg-(--pouf-panel-warning) p-4 text-[14.5px] leading-[21px]"><b className="block text-[15px] font-black">有 {free} 個空位，等你確認</b>{now < e.start_at ? `離開始不到 ${e.confirm_hours} 小時` : "活動已經開始"}，先問過對方再補上。</p>}
          <Paged key={find.word} items={waiting.filter(has)}>{rows}</Paged>
        </section>
      )}
    </Sheet>
  );
}
