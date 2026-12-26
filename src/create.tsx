import type {Ask, Fee} from "../rules.ts";
import type {EventRow, Group} from "./data.ts";
import type {Draft, Photo, Wrong as Wrongs} from "./draft.ts";
import type {SheetProps} from "./sheet.tsx";

import {Calendar as CalendarIcon, ChevronRight, Plus, TriangleExclamation, Xmark} from "@gravity-ui/icons";
import {Alert, Button, Calendar, RangeCalendar, Spinner, Tag, TagGroup, ToggleButton, ToggleButtonGroup} from "@heroui/react";
import {parseDate} from "@internationalized/date";
import {useEffect, useRef, useState} from "react";

import {CONFIG} from "../config.ts";
import {atOf, dayStart, dayText, isoOf} from "../days.ts";
import {ANSWER_MAX, daysText, isOver} from "../rules.ts";

import {useNow, useWork} from "./data.ts";
import {bodyOf, check, letGo, newKey, useDraft, weekDays} from "./draft.ts";
import {Gone} from "./event.tsx";
import {onDay, useEvents} from "./events.tsx";
import {Count, Section, Text, Time, Toggle, Wrong} from "./fields.tsx";
import {useHere} from "./inside.tsx";
import {BAR, Back, Failed, FORM_TITLE, Opening, PAGE, TOP} from "./parts.tsx";
import {shrink, upload} from "./photo.ts";
import {goBack, goInstead, staying} from "./route.ts";
import {Confirm, Sheet} from "./sheet.tsx";

type Set = ReturnType<typeof useDraft>["set"];

/** One of a few, side by side */
const Pick = <T extends string>({label, options, value, onChange}: {label: string; options: readonly (readonly [T, string])[]; value?: T; onChange: (v: T) => void}) => (
  <ToggleButtonGroup disallowEmptySelection fullWidth aria-label={label} selectedKeys={value ? [value] : []} selectionMode="single" size="sm" onSelectionChange={(k) => onChange([...k][0] as T)}>
    {options.map(([id, text]) => <ToggleButton key={id} className="px-1" id={id}>{text}</ToggleButton>)}
  </ToggleButtonGroup>
);

const OFF = "absolute top-1.5 right-1.5 size-8 min-w-8";

function Photos({photos, set, error}: {photos: Photo[]; set: Set; error?: string}) {
  const {me} = useHere();
  const input = useRef<HTMLInputElement>(null);
  const put = (key: number, to: Partial<Photo>) => set((d) => {
    if (to.src) letGo(...d.photos.filter((p) => p.key === key));

    return {photos: d.photos.map((p) => (p.key === key ? {...p, ...to} : p))};
  });
  const remove = (key: number) => set((d) => {
    letGo(...d.photos.filter((p) => p.key === key));

    return {photos: d.photos.filter((p) => p.key !== key)};
  });
  const add = (files: File[]) => {
    const more = files.slice(0, CONFIG.photosPerEvent - photos.length).map((file) => ({file, photo: {key: newKey(), src: URL.createObjectURL(file), state: "busy" as const}}));
    set((d) => ({photos: [...d.photos, ...more.map((m) => m.photo)]}));
    for (const {file, photo} of more) {
      shrink(file).then(
        (small) => upload(small, me.id).then((id) => put(photo.key, {id, src: URL.createObjectURL(small), state: undefined}), (e: unknown) => {console.error(e); put(photo.key, {state: "failed"});}),
        (e: unknown) => {console.error(e); put(photo.key, {state: "bad"});},
      );
    }
  };

  return (
    <Section note="選填" title="照片">
      <p className="flex gap-2 rounded-[18px] bg-(--pouf-panel-warning) p-3 text-[13.5px] leading-[19px] font-bold"><TriangleExclamation className="mt-0.5 size-4 shrink-0" />照片是公開的，請勿放個人或不可公開的照片</p>
      <ul className="grid max-w-[420px] grid-cols-3 gap-2.5">
        {photos.map((p, i) => {
          const isLost = p.state === "bad" || p.state === "failed";

          return (
            <li key={p.key} className="flex flex-col items-center gap-1.5">
              <div className={`relative aspect-square w-full overflow-hidden rounded-[20px] ${isLost ? "bg-(--pouf-soft-default) outline-3 -outline-offset-3 outline-(--pouf-danger-text) outline-solid" : ""}`}>
                {!isLost && <img alt={`照片 ${i + 1}`} className={`size-full object-cover ${p.state === "busy" ? "opacity-40" : ""}`} src={p.src} />}
                {p.state && <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-2 text-center text-[12.5px] leading-tight font-black">{p.state === "busy" ? <><Spinner size="sm" />處理中</> : p.state === "bad" ? "讀不出來" : "沒傳成功"}</span>}
                {isLost ? <Button isIconOnly aria-label={`移除照片 ${i + 1}`} className={OFF} size="sm" variant="secondary" onPress={() => remove(p.key)}><Xmark /></Button> : <Confirm button={<Button isIconOnly aria-label={`移除照片 ${i + 1}`} className={OFF} size="sm" variant="secondary"><Xmark /></Button>} no="留著" title="要移除這張照片嗎？" yes="移除" onYes={() => remove(p.key)}>移除後要重新選一次才會回來。</Confirm>}
              </div>
              {p.state ? null : i === 0 ? <b className="text-[13px] leading-8 font-black">封面</b> : <Button className="h-8 px-2 text-[13px]" size="sm" variant="ghost" onPress={() => set((d) => ({photos: [p, ...d.photos.filter((x) => x.key !== p.key)]}))}>設為封面</Button>}
            </li>
          );
        })}
        {photos.length < CONFIG.photosPerEvent && (
          <li><button className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-[20px] border-3 border-dashed border-(--pouf-quiet-fill) text-[13.5px] font-black" type="button" onClick={() => input.current?.click()}><Plus className="size-5" />加照片<span className="text-[12.5px] font-[500] text-muted">{photos.length}/{CONFIG.photosPerEvent}</span></button></li>
        )}
      </ul>
      <input ref={input} hidden multiple accept="image/*" aria-label="選照片" type="file" onChange={(e) => {add([...(e.target.files ?? [])]); e.target.value = "";}} />
      {error && <div data-error><Wrong>{error}</Wrong></div>}
    </Section>
  );
}

/** One day, or from one day to another; dots show the days that already have events */
function DateSheet({day, lastDay, events, onDone, ...sheet}: SheetProps & {day: number | null; lastDay: number | null; events: EventRow[]; onDone: (day: number, lastDay: number | null) => void}) {
  const [kind, setKind] = useState<"one" | "more">(lastDay ? "more" : "one");
  const [from, setFrom] = useState(day);
  const [to, setTo] = useState(lastDay);
  const today = dayStart(useNow());
  const least = parseDate(isoOf(Math.min(today, day ?? today)));
  const isOpenEnd = kind === "more" && to === null;
  const text = from === null || isOpenEnd ? "還沒選" : daysText({day: from, last_day: kind === "one" ? null : to});
  const at = parseDate(isoOf(from ?? today));

  return (
    <Sheet
      footer={<div className="flex w-full items-center justify-between gap-3"><b className="text-[16px] font-black" role="status">{text}</b><Button isDisabled={from === null || isOpenEnd} onPress={() => onDone(from!, kind === "more" && to !== from ? to : null)}>確定</Button></div>}
      title="選日期"
      {...sheet}
    >
      <Pick label="幾天" options={[["one", "一天"], ["more", "好幾天"]]} value={kind} onChange={(k) => {setKind(k); setTo(null);}} />
      <div className="rounded-[24px] bg-(--pouf-control) p-4 pb-5 shadow-(--pouf-row)">
        {kind === "one" ? (
          <Calendar aria-label="日期" className="w-full max-w-none" defaultFocusedValue={at} firstDayOfWeek={CONFIG.weekStart} minValue={least} value={from === null ? null : at} onChange={(d) => setFrom(atOf(d.toString()))}>
            <Calendar.Header><Calendar.Heading /><Calendar.NavButton slot="previous" /><Calendar.NavButton slot="next" /></Calendar.Header>
            <Calendar.Grid>
              <Calendar.GridHeader>{(d) => <Calendar.HeaderCell>{d}</Calendar.HeaderCell>}</Calendar.GridHeader>
              <Calendar.GridBody>{(date) => <Calendar.Cell date={date}>{({formattedDate}) => <>{formattedDate}{onDay(events, atOf(date.toString())).length > 0 && <Calendar.CellIndicator />}</>}</Calendar.Cell>}</Calendar.GridBody>
            </Calendar.Grid>
          </Calendar>
        ) : (
          <RangeCalendar aria-label="日期" className="w-full max-w-none" defaultFocusedValue={at} firstDayOfWeek={CONFIG.weekStart} minValue={least} value={from !== null && to !== null ? {start: at, end: parseDate(isoOf(to))} : null} onChange={(r) => {setFrom(atOf(r.start.toString())); setTo(atOf(r.end.toString()));}}>
            <RangeCalendar.Header><RangeCalendar.Heading /><RangeCalendar.NavButton slot="previous" /><RangeCalendar.NavButton slot="next" /></RangeCalendar.Header>
            <RangeCalendar.Grid>
              <RangeCalendar.GridHeader>{(d) => <RangeCalendar.HeaderCell>{d}</RangeCalendar.HeaderCell>}</RangeCalendar.GridHeader>
              <RangeCalendar.GridBody>{(date) => <RangeCalendar.Cell date={date} />}</RangeCalendar.GridBody>
            </RangeCalendar.Grid>
          </RangeCalendar>
        )}
      </div>
      <p className="px-1 text-[14px] text-muted">{kind === "one" ? "有小圓點的日子，已經有別的活動" : "先點第一天，再點最後一天"}</p>
    </Sheet>
  );
}

function When({d, set, wrong, canRepeat, onOpen}: {d: Draft; set: Set; wrong: Wrongs; canRepeat: boolean; onOpen: () => void}) {
  const text = d.day === null ? "" : daysText({day: d.day, last_day: d.lastDay});
  const isRepeat = d.weeks > 1;

  return (
    <Section title="日期和時間">
      <div data-error={wrong.day ? "" : undefined}>
        <Button fullWidth aria-label={text ? `日期 ${text}` : "選日期"} className={`justify-start ${wrong.day ? "outline-3 -outline-offset-3 outline-(--pouf-danger-text) outline-solid" : ""}`} variant="secondary" onPress={onOpen}><CalendarIcon />{text || "選日期 *"}<ChevronRight className="ml-auto" /></Button>
        {wrong.day && <Wrong>{wrong.day}</Wrong>}
      </div>
      <Toggle isOn={d.noTime} onChange={(noTime) => set({noTime})}>時間未定</Toggle>
      {!d.noTime && (
        <>
          <Time isRequired error={wrong.from} label="開始" value={d.from} onChange={(from) => set({from})} />
          <Time error={wrong.to} label="結束" note="選填" value={d.to} onChange={(to) => set({to})} />
          {(d.to[0] || d.to[1]) && <Button className="self-end" size="sm" variant="tertiary" onPress={() => set({to: ["", ""]})}>不寫結束時間</Button>}
        </>
      )}
      {canRepeat && d.lastDay === null && (
        <div className="flex flex-col gap-3 border-t-2 border-(--pouf-quiet-fill) pt-4">
          <Toggle isOn={isRepeat} onChange={(on) => set({weeks: on ? 4 : 1})}>每週重複，一次開好幾場</Toggle>
          {isRepeat && (
            <>
              <Count error={wrong.weeks} hint="每週同一天、同一時間" label="一共幾場" max={CONFIG.maxLive} min={2} value={d.weeks} onChange={(v) => set({weeks: v ?? 2})} />
              {d.day !== null && <p className="rounded-[18px] bg-(--pouf-soft-default) p-3 text-[14px] leading-[22px] font-bold">{weekDays(d).map((x) => dayText(x)).join("、")}</p>}
            </>
          )}
        </div>
      )}
      {!isRepeat && wrong.weeks && <div data-error><Wrong>{wrong.weeks}</Wrong></div>}
    </Section>
  );
}

const FEES: [Fee, string][] = [["free", "免費"], ["each", "每人固定"], ["split", "當天平分"], ["later", "未定"]];

const FeePart = ({d, set, wrong}: {d: Draft; set: Set; wrong: Wrongs}) => (
  <Section title="費用 *">
    <div data-error={wrong.fee ? "" : undefined}><Pick label="費用" options={FEES} value={d.fee} onChange={(fee) => set({fee})} />{wrong.fee && <Wrong>{wrong.fee}</Wrong>}</div>
    {d.fee === "each" && <Text isNumber error={wrong.amount} label="每人多少元" max={6} placeholder="例如：200" value={d.amount} onChange={(amount) => set({amount})} />}
    {(d.fee === "each" || d.fee === "split") && <Text isOptional label="備註" max={50} placeholder={d.fee === "each" ? "例如：含場地和用球" : "例如：大約 300 到 400 元"} value={d.feeNote} onChange={(feeNote) => set({feeNote})} />}
    {d.fee && d.fee !== "free" && <p className="px-1 text-[13.5px] text-muted">只做紀錄，App 不會收錢</p>}
  </Section>
);

const kindText = (a: Ask) => (a.type === "text" ? "文字" : a.type === "number" ? `數字 ${a.from}–${a.to}` : "選項");

/** Up to five, each a line that opens to change it */
const Extra = ({title, note, rows, onAdd, onOpen}: {title: string; note: string; rows: [string, string][]; onAdd: () => void; onOpen: (i: number) => void}) => (
  <Section aside={<span className="text-[14px] font-bold text-muted">{rows.length}/{CONFIG.maxFields}</span>} title={title}>
    <p className="-mt-2 text-[14px] leading-5 text-muted">{note}</p>
    {rows.length > 0 && (
      <ul className="flex flex-col gap-2.5">
        {rows.map(([name, about], i) => (
          <li key={name}><button className="flex w-full items-center gap-3 rounded-[20px] bg-(--pouf-control) p-3.5 pb-4 text-left shadow-(--pouf-row)" type="button" onClick={() => onOpen(i)}><span className="min-w-0 flex-1"><b className="block text-[15px] leading-snug font-black wrap-anywhere">{name}</b><span className="block text-[13.5px] leading-[19px] font-[500] wrap-anywhere text-muted">{about}</span></span><ChevronRight className="size-4 shrink-0 text-muted" /></button></li>
        ))}
      </ul>
    )}
    {rows.length < CONFIG.maxFields && <Button className="self-start" size="sm" variant="secondary" onPress={onAdd}><Plus />新增欄位</Button>}
  </Section>
);

/** Under a field that exists: remove on the left, save on the right */
const EditFooter = ({what, isNew, onRemove, isReady}: {what: string; isNew: boolean; onRemove: () => void; isReady: boolean}) => (
  <div className="flex w-full justify-between gap-3">
    {!isNew && <Confirm button={<Button variant="danger-soft">移除</Button>} no="留著" title={`要移除「${what}」嗎？`} yes="移除" onYes={onRemove}>這個欄位和已經填的內容都會不見。</Confirm>}
    <Button className={isNew ? "w-full" : ""} isDisabled={!isReady} type="submit">{isNew ? "加入" : "儲存"}</Button>
  </div>
);

const TAKEN = "已經有同名的欄位了";

function AskSheet({ask, others, onSave, onRemove, ...sheet}: SheetProps & {ask?: Ask; others: string[]; onSave: (a: Ask) => void; onRemove: () => void}) {
  const [label, setLabel] = useState(ask?.label ?? "");
  const [type, setType] = useState<Ask["type"]>(ask?.type ?? "tags");
  const [isRequired, setRequired] = useState(ask?.required ?? false);
  const [from, setFrom] = useState(ask?.type === "number" ? ask.from : 1);
  const [to, setTo] = useState(ask?.type === "number" ? ask.to : 10);
  const [tags, setTags] = useState(ask?.type === "tags" ? ask.tags : []);
  const [more, setMore] = useState("");
  const isTaken = others.includes(label.trim());
  /** What stands in the box counts too, so nobody has to press 加入 for the last one */
  const all = more.trim() && !tags.includes(more.trim()) ? [...tags, more.trim()].slice(0, 10) : tags;
  const isReady = label.trim() !== "" && !isTaken && (type === "text" || (type === "number" ? from < to : all.length > 1));
  const base = {label: label.trim(), required: isRequired};

  return (
    <Sheet footer={<EditFooter isNew={!ask} isReady={isReady} what={ask?.label ?? ""} onRemove={onRemove} />} title={ask ? "修改欄位" : "新增欄位"} onSubmit={() => onSave(type === "text" ? {...base, type} : type === "number" ? {...base, type, from, to} : {...base, type, tags: all})} {...sheet}>
      <Text error={isTaken ? TAKEN : undefined} hint="最多 12 個字" label="欄位名稱" max={12} placeholder="例如：飲料" value={label} onChange={setLabel} />
      <Pick label="怎麼回答" options={[["tags", "從選項選"], ["number", "選數字"], ["text", "自己打字"]]} value={type} onChange={setType} />
      {type === "text" && <p className="px-1 text-[14px] text-muted">每個人最多打 {ANSWER_MAX} 個字</p>}
      {type === "number" && <><Count label="最小" max={998} value={from} onChange={(v) => setFrom(v ?? 0)} /><Count error={from < to ? undefined : "最大要比最小多"} label="最大" value={to} onChange={(v) => setTo(v ?? 0)} /></>}
      {type === "tags" && (
        <>
          {tags.length > 0 && <TagGroup aria-label="選項" onRemove={(k) => setTags(tags.filter((t) => !k.has(t)))}><TagGroup.List className="gap-2">{tags.map((t) => <Tag key={t} id={t} textValue={t}>{t}</Tag>)}</TagGroup.List></TagGroup>}
          {tags.length < 10 && <div className="flex items-end gap-2"><div className="min-w-0 flex-1"><Text isOptional label={`選項（${tags.length}/10，至少 2 個）`} max={20} placeholder="例如：無糖茶" value={more} onChange={setMore} /></div><Button className="shrink-0" isDisabled={!more.trim()} variant="tertiary" onPress={() => {setTags(all); setMore("");}}>加入</Button></div>}
        </>
      )}
      <Toggle isOn={isRequired} onChange={setRequired}>一定要填</Toggle>
    </Sheet>
  );
}

function FieldSheet({field, others, onSave, onRemove, ...sheet}: SheetProps & {field?: [string, string]; others: string[]; onSave: (f: [string, string]) => void; onRemove: () => void}) {
  const [label, setLabel] = useState(field?.[0] ?? "");
  const [value, setValue] = useState(field?.[1] ?? "");
  const isTaken = others.includes(label.trim());

  return (
    <Sheet footer={<EditFooter isNew={!field} isReady={!!label.trim() && !!value.trim() && !isTaken} what={field?.[0] ?? ""} onRemove={onRemove} />} title={field ? "修改說明欄位" : "新增說明欄位"} onSubmit={() => onSave([label.trim(), value.trim()])} {...sheet}>
      <Text error={isTaken ? TAKEN : undefined} hint="最多 12 個字" label="欄位名稱" max={12} placeholder="例如：用球" value={label} onChange={setLabel} />
      <Text hint="最多 100 個字" label="內容" max={100} placeholder="例如：RSL 4 號" rows={3} value={value} onChange={setValue} />
    </Sheet>
  );
}

/** The same one every time, so the parts of the form are not drawn again for it */
const FINE: Wrongs = {};

type Mode = keyof typeof FORM_TITLE;
type Open = {what: "date" | "leave"} | {what: "ask" | "field"; at?: number};

function Form({mode, group, event, events}: {mode: Mode; group: Group; event?: EventRow; events: EventRow[]}) {
  const {data, me} = useHere();
  const now = useNow();
  const old = mode === "edit" ? event : undefined;
  const {draft: d, was, id, isChanged, set, renew, drop} = useDraft(`${group.grp} ${mode} ${event?.code}`, event, mode === "again");
  const [tried, setTried] = useState(false);
  const [open, setOpen] = useState<Open>();
  /** A sheet that was used, or is about something else now, starts with what the form holds. One that closed by accident still has what was typed. */
  const [round, setRound] = useState(0);
  const last = useRef<Open>(undefined);
  const show = (what: Open) => {
    setOpen(what);
    if (what.what === "leave") return;
    if (last.current?.what !== what.what || ("at" in last.current && "at" in what && last.current.at !== what.at)) setRound((n) => n + 1);
    last.current = what;
  };
  /** Its answer is in the form now */
  const use = (patch: Partial<Draft>) => {
    set(patch);
    setOpen(undefined);
    last.current = undefined;
  };
  const page = useRef<HTMLFormElement>(null);
  const work = useWork();
  const live = group.live + group.pending;
  const wrong = tried ? check(d, now, live, old) : FINE;
  const count = Object.keys(wrong).length;
  const sheet = (what: Open["what"]) => ({isOpen: open?.what === what, onOpenChange: (is: boolean) => !is && setOpen((now) => (now?.what === what ? undefined : now))});
  const [at, setAt] = useState<number>();
  const put = <T,>(list: T[], item?: T) => (at === undefined ? [...list, item!] : list.flatMap((x, i) => (i === at ? (item ? [item] : []) : [x])));
  const openAt = (what: "ask" | "field", i?: number) => {
    setAt(i);
    show({what, at: i});
  };
  const home = event ? `/g/${group.grp}/e/${event.code}` : `/g/${group.grp}`;
  const isHelper = !!group.runs;
  /** A helper or the admin can open an event for others */
  const canStayOut = isHelper && mode !== "edit";
  /** Nobody else sees it before a helper or the admin says yes */
  const isProposal = old ? !!old.proposed : !isHelper && group.posting === "review";

  const submit = () => {
    setTried(true);
    if (Object.keys(check(d, Date.now(), live, old)).length) return requestAnimationFrame(() => page.current?.querySelector('[data-error], [data-invalid="true"]')?.scrollIntoView({block: "center", behavior: "smooth"}));
    const isHere = staying();
    void work.run(async () => {
      if (old) {
        const body = bodyOf(d);
        await data.send("edit", {event: old.id, ...body, was}, ...data.about(old, me.id));
        drop();
        const isMoved = (["day", "last_day", "hour", "minute", "end_hour", "end_minute"] as const).some((key) => body[key] !== was![key]);

        // Somebody else has to hear about it
        if (isHere()) goBack(home, isMoved && old.joined > Number(old.host !== null) ? "moved" : undefined);

        return;
      }
      const {codes} = await data.send<{codes: string[]}>("open", {grp: group.grp, key: id, ...bodyOf(d), comes: d.comes || !canStayOut}, data.eventsOf(group.grp), data.mineOf(group.grp, me.id), data.groups);
      drop();
      if (isHere()) goInstead(`/g/${group.grp}/e/${codes[0]}`, isProposal ? "sent" : `new ${codes.length}`);
    }, (why) => {
      // The list has the newest one by now
      const newest = why === "changed" && old && data.eventsOf(group.grp).get(old.id);
      if (newest) {
        renew(newest);
        last.current = undefined;
      }

      return false;
    });
  };
  const leave = () => {
    drop();
    goBack(home);
  };

  return (
    <>
      <form ref={page} noValidate className={`${PAGE} flex flex-col`} onSubmit={(e) => {e.preventDefault(); submit();}}>
        <header className={`${BAR} pb-3`}><div className={TOP}><Back onPress={() => (isChanged ? show({what: "leave"}) : leave())} /><h1 className="text-xl font-black">{FORM_TITLE[mode]}</h1></div></header>
        <main className="flex flex-1 flex-col gap-4 pt-1 pb-6">
          {mode === "again" && <Alert status="accent"><Alert.Indicator /><Alert.Content><Alert.Title>已複製上一場的內容</Alert.Title><Alert.Description>日期先帶入下一週，記得確認。報名名單不會複製。</Alert.Description></Alert.Content></Alert>}
          <Photos error={wrong.photos} photos={d.photos} set={set} />
          <Section title="活動名稱 *"><Text grows isLabelHidden error={wrong.title} hint="最多 40 個字" label="活動名稱" max={40} placeholder="例如：週日羽球團" value={d.title} onChange={(title) => set({title})} /></Section>
          <When canRepeat={isHelper && mode !== "edit"} d={d} set={set} wrong={wrong} onOpen={() => show({what: "date"})} />
          <Section aside={<Toggle inline isOn={d.noPlace} onChange={(noPlace) => set({noPlace})}>地點未定</Toggle>} title="地點">
            {!d.noPlace && (
              <>
                <Text grows error={wrong.place} label="地點名稱" max={60} placeholder="例如：河岸國中體育館" value={d.place} onChange={(place) => set({place})} />
                <Text isOptional error={wrong.map} hint="在 Google 地圖按「分享」再貼過來。沒貼就用名稱搜尋，位置可能不準。" label="Google 地圖連結（選填）" max={300} placeholder="https://maps.app.goo.gl/…" value={d.map} onChange={(map) => set({map})} />
              </>
            )}
            <Text grows isOptional label="集合地點（選填）" max={60} placeholder="例如：捷運站 2 號出口" value={d.meet} onChange={(meet) => set({meet})} />
          </Section>
          <Section title="人數">
            {canStayOut && (
              <div className="flex flex-col gap-2 border-b-2 border-(--pouf-quiet-fill) pb-4">
                <Toggle isOn={d.comes} onChange={(comes) => set({comes})}>我也參加</Toggle>
                <p className="px-1 text-[14px] leading-5 text-muted">{d.comes ? "你是主揪，算一個名額" : "你不佔名額，活動由管理員和小幫手管理。之後可以請一位參加的人當主揪。"}</p>
              </div>
            )}
            <Count isRequired empty="幾人" error={wrong.max} hint={canStayOut && !d.comes ? "大家帶來的朋友也算" : "你和大家帶來的朋友都算"} label="人數上限" max={300} min={1} value={d.max} onChange={(max) => set({max})} />
            <Count error={wrong.waitMax} hint="0 就是不開候補" label="候補名額" max={100} value={d.waitMax} onChange={(v) => set({waitMax: v ?? 0})} />
            <Count empty="不設" error={wrong.min} hint="不夠只會提醒，不會自動取消" label="最少幾人成團" max={300} min={1} value={d.min} onChange={(min) => set({min})} />
          </Section>
          <FeePart d={d} set={set} wrong={wrong} />
          <Section note="選填" title="說明"><Text isOptional hint="最多 500 個字" label="想讓大家知道的事" max={500} placeholder="例如：新手老手都歡迎，記得帶室內鞋和水" rows={4} value={d.text} onChange={(text) => set({text})} /></Section>
          <Section title="報名規則">
            <Count empty="不限" hint="最多還是到人數上限" label="每人最多帶幾位朋友" max={100} value={d.mates} onChange={(mates) => set({mates})} />
            <Count hint={`開始前幾小時內要找主揪退出，0 到 ${CONFIG.maxHours}`} label="退出期限" max={CONFIG.maxHours} value={d.leaveHours} onChange={(v) => set({leaveHours: v ?? 0})} />
            <Count hint={`開始前幾小時內要主揪確認，0 到 ${CONFIG.maxHours}`} label="遞補要確認" max={CONFIG.maxHours} value={d.confirmHours} onChange={(v) => set({confirmHours: v ?? 0})} />
          </Section>
          {isHelper && (
            <>
              <Extra note="報名的人要回答的，帶來的朋友也要各自填。" rows={d.asks.map((a) => [a.label, `${kindText(a)}・${a.required ? "必填" : "選填"}${a.type === "tags" ? `・${a.tags.join("、")}` : ""}`])} title="報名時要填的" onAdd={() => openAt("ask")} onOpen={(i) => openAt("ask", i)} />
              <Extra note="顯示在活動頁上，像場地、用球、適合程度。" rows={d.fields} title="活動的其他資料" onAdd={() => openAt("field")} onOpen={(i) => openAt("field", i)} />
            </>
          )}
        </main>
        <div className="bleed sticky bottom-0 z-10">
          <div className="foot">
            <p className="min-w-0 flex-1 text-[13.5px] leading-snug font-[500] text-muted" role="status">
              {count ? <b className="text-[15px] font-black text-(--pouf-danger-text)">還有 {count} 個地方要改</b> : work.error ? <b className="text-[14.5px] font-black text-(--pouf-danger-text)">{work.error}</b> : isProposal ? "管理員或小幫手核准後，大家才看得到" : mode === "edit" ? "存好後，大家會馬上看到" : d.weeks > 1 ? "每一場都要分開報名" : "開好後可以直接分享到 LINE"}
            </p>
            <Button className="shrink-0" isPending={work.isBusy} type="submit">{mode === "edit" ? "儲存" : isProposal ? "送出審核" : d.weeks > 1 ? `開 ${d.weeks} 場` : "開團"}</Button>
          </div>
        </div>
      </form>
      {/* Not inside the form: sending the one in a sheet would send this one too */}
      <DateSheet key={`date-${round}`} day={d.day} events={events} lastDay={d.lastDay} onDone={(day, lastDay) => use({day, lastDay, ...(lastDay ? {weeks: 1} : {})})} {...sheet("date")} />
      <AskSheet key={`ask-${round}`} ask={at === undefined ? undefined : d.asks[at]} others={d.asks.filter((_, i) => i !== at).map((a) => a.label)} onRemove={() => use({asks: put(d.asks)})} onSave={(a) => use({asks: put(d.asks, a)})} {...sheet("ask")} />
      <FieldSheet key={`field-${round}`} field={at === undefined ? undefined : d.fields[at]} others={d.fields.filter((_, i) => i !== at).map(([label]) => label)} onRemove={() => use({fields: put(d.fields)})} onSave={(f) => use({fields: put(d.fields, f)})} {...sheet("field")} />
      <Confirm no="繼續填" title={mode === "edit" ? "修改還沒儲存" : isProposal ? "活動還沒送出" : "活動還沒開好"} yes="放棄" onYes={leave} {...sheet("leave")}>現在離開，填好的內容不會保留。</Confirm>
    </>
  );
}

/** Opens an event, opens one like it, or changes it */
export function Create({mode, group, code}: {mode: Mode; group: Group; code?: string}) {
  const {all, proposals, isReady, isLoadingError} = useEvents(group.grp);
  const now = useNow();
  const event = code ? [...all, ...proposals].find((e) => e.code === code) : undefined;
  // An old address, or it was ended or handed over in the meantime
  const isOff = mode === "edit" && event && (isOver(event, now) || event.declined || (!group.runs && !event.isHost));
  useEffect(() => {if (isOff) goInstead(`/g/${group.grp}/e/${code}`);}, [isOff]);
  if (isLoadingError) return <Failed />;
  if (!isReady || isOff) return <Opening back={`/g/${group.grp}${code ? `/e/${code}` : ""}`} title={FORM_TITLE[mode]} />;
  if (code && !event) return <Gone grp={group.grp} />;

  return <Form event={event} events={all} group={group} mode={mode} />;
}
