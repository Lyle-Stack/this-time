import type {Notice, Party} from "./data.ts";
import type {Mine} from "./events.tsx";
import type {SheetProps} from "./sheet.tsx";

import {Ban, Check, CircleStop, ClockArrowRotateLeft, CopyPlus, Ellipsis, Gear, Megaphone, Pencil} from "@gravity-ui/icons";
import {Button, Dropdown, Label, Spinner, ToggleButton} from "@heroui/react";
import {useLiveQuery} from "@tanstack/react-db";
import {useEffect, useState} from "react";

import {clockText, dayStart, dayText} from "../days.ts";
import {hasStarted, isOver, marksFor} from "../rules.ts";

import {copyText, Refused, useFresh, useNow, useWork} from "./data.ts";
import {Text, Toggle} from "./fields.tsx";
import {Paged} from "./find.tsx";
import {useHere} from "./inside.tsx";
import {Said} from "./parts.tsx";
import {go} from "./route.ts";
import {Confirm, Sheet} from "./sheet.tsx";

/** Everything about running the event that has no button of its own on the page */
export function HostMenu({event: e, now, canRepeat, onOpen}: {event: Mine; now: number; canRepeat: boolean; onOpen: (open: "notice" | "log" | "cancel" | "end") => void}) {
  const isDone = isOver(e, now);
  const page = (act: string) => go(`/g/${e.grp}/e/${e.code}/${act}`);

  return (
    <Dropdown>
      <Button size="sm" variant="tertiary"><Gear />管理</Button>
      <Dropdown.Popover className="min-w-56" placement="bottom end">
        <Dropdown.Menu aria-label="管理活動">
          {!isDone ? <Dropdown.Item id="notice" textValue="發公告" onAction={() => onOpen("notice")}><Megaphone /><Label>發公告</Label></Dropdown.Item> : null}
          {!isDone ? <Dropdown.Item id="edit" textValue="修改活動" onAction={() => page("edit")}><Pencil /><Label>修改活動</Label></Dropdown.Item> : null}
          {canRepeat ? <Dropdown.Item id="again" textValue="再開一場" onAction={() => page("again")}><CopyPlus /><Label>再開一場</Label></Dropdown.Item> : null}
          <Dropdown.Item id="log" textValue="活動紀錄" onAction={() => onOpen("log")}><ClockArrowRotateLeft /><Label>活動紀錄</Label></Dropdown.Item>
          {isDone ? null : hasStarted(e, now) ? <Dropdown.Item id="end" textValue="結束活動" variant="danger" onAction={() => onOpen("end")}><CircleStop /><Label>結束活動</Label></Dropdown.Item> : <Dropdown.Item id="cancel" textValue="取消活動" variant="danger" onAction={() => onOpen("cancel")}><Ban /><Label>取消活動</Label></Dropdown.Item>}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}

/** Writes a new notice, or changes an old one. What is typed stays when the sheet closes by accident. */
export function NoticeSheet({event: e, notice, isOld, text: start = "", title, ...sheet}: SheetProps & {event: Mine; notice?: Notice; isOld?: boolean; text?: string; title?: string}) {
  const {data, me} = useHere();
  /** What was typed, and over which text; nothing typed shows the notice as it is now */
  const [draft, setDraft] = useState<{text: string; was?: string}>();
  /** What somebody else wrote while this person typed */
  const [theirs, setTheirs] = useState<string>();
  const [copy, setCopy] = useState(true);
  const work = useWork();
  const text = draft?.text ?? notice?.text ?? start;
  const setText = (v: string) => setDraft((old) => ({text: v, was: old ? old.was : notice?.text}));
  const close = () => sheet.onOpenChange(false);
  useEffect(() => {if (sheet.isOpen) work.clear();}, [sheet.isOpen]);
  const send = (path: string, body: object, isCopied = false) => void work.run(async () => {
    if (isOld && !notice) throw new Refused("gone");
    // Only while the press is fresh does a phone allow it. Before anything is sent, so that nobody publishes twice for the sake of the copy.
    if (isCopied) await copyText(`【${e.title}】\n${text.trim()}`).catch(() => {
      setCopy(false);
      throw new Refused("uncopied");
    });
    await data.send(path, {event: e.id, id: notice?.id, ...body}, ...data.about(e, me.id)).catch((no: unknown) => {
      const newest = no instanceof Refused && no.message === "changed" && notice && data.noticesOf(e.id).get(notice.id)?.text;
      if (!newest) throw no;
      setTheirs(newest);
      setDraft({text, was: newest});
      throw new Refused("rewritten");
    });
    setDraft(undefined);
    setTheirs(undefined);
    close();
  });
  const publish = () => send("notice", {text, was: draft ? draft.was : notice?.text}, copy);

  return (
    <Sheet
      footer={
        <div className="flex w-full justify-between gap-3">
          {isOld ? <Confirm button={<Button isDisabled={work.isBusy} variant="danger-soft">刪除</Button>} no="留著" title="要刪除這則公告嗎？" yes="刪除" onYes={() => send("unnotice", {})}>已經看過的人不會知道它被刪除。</Confirm> : title ? <Button variant="tertiary" onPress={() => {setDraft(undefined); close();}}>不用</Button> : null}
          <Button className={isOld || title ? "" : "w-full"} isDisabled={!text.trim()} isPending={work.isBusy} type="submit">{isOld ? "儲存" : "發布"}</Button>
        </div>
      }
      title={title ?? (isOld ? "修改公告" : "發公告")}
      onSubmit={publish}
      {...sheet}
    >
      <Text isOptional hint="最多 200 個字。只有已報名的人看得到。" label="要告訴大家什麼？" max={200} placeholder="例如：體育館正門在整修，請改走側門" rows={5} value={text} onChange={setText} />
      <Toggle isOn={copy} onChange={setCopy}>同時複製文字</Toggle>
      <p className="px-1 text-[14px] leading-5 text-muted">App 不會傳 LINE 通知。複製後可以貼到群組。</p>
      <Said error={work.error} />
      {theirs && <section><h3 className="mb-1.5 px-1 text-[14px] font-black">別人剛存的內容</h3><p className="rounded-[22px] bg-(--pouf-control) p-4 text-[14.5px] leading-6 whitespace-pre-wrap wrap-anywhere shadow-(--pouf-row)">{theirs}</p></section>}
    </Sheet>
  );
}

function LogList({event: e}: {event: Mine}) {
  const list = useHere().data.logsOf(e.id);
  const {data: rows, isReady, isLoadingError} = useLiveQuery({query: (q) => q.from({row: list}).orderBy(({row}) => row.id, "desc")});
  const today = dayStart(useNow());
  useFresh(list);
  if (isLoadingError) return <Said error="現在連不上，請等一下再打開。" />;
  if (!isReady) return <Spinner aria-label="載入中" className="mx-auto my-6" />;

  return (
    <Paged items={rows}>{(part) => [...new Set(part.map((r) => dayStart(r.at)))].map((day) => (
      <section key={day}>
        <h3 className="mb-2.5 px-1 text-[15px] font-black">{day === today && "今天 "}{dayText(day)}</h3>
        <ul className="flex flex-col gap-3 rounded-[22px] bg-(--pouf-control) p-4 pb-5 shadow-(--pouf-row)">
          {part.filter((r) => dayStart(r.at) === day).map((r) => <li key={r.id} className="flex gap-3 text-[14.5px] leading-5"><time className="w-10 shrink-0 text-[13.5px] text-muted">{clockText(r.at)}</time><span className="min-w-0 wrap-anywhere"><b className="font-black">{r.who}</b> {r.what}</span></li>)}
        </ul>
      </section>
    ))}</Paged>
  );
}

export const LogSheet = ({event, ...sheet}: SheetProps & {event: Mine}) => (
  <Sheet title="活動紀錄" {...sheet}>
    <p className="px-1 text-[14px] text-muted">只有主揪、小幫手和管理員看得到</p>
    {sheet.isOpen && <LogList event={event} />}
  </Sheet>
);

/** Before the start it is called off, after the start it can only be ended */
export function StopDialog({event: e, kind, ...open}: SheetProps & {event: Mine; kind: "cancel" | "end"}) {
  const {data, me} = useHere();
  const [why, setWhy] = useState("");
  const work = useWork();
  const stop = () => void work.run(() => data.send(kind, {event: e.id, why}, ...data.about(e, me.id), data.groups).then(() => {}));
  const failed = <Confirm isOpen={!!work.error} no="知道了" title={kind === "end" ? "沒有結束" : "沒有取消"} onOpenChange={(is) => !is && work.clear()}>{work.error}</Confirm>;

  return kind === "end" ? (
    <><Confirm no="還沒結束" title={`要結束「${e.title}」嗎？`} yes="結束活動" onYes={stop} {...open}>會用現在的時間當結束時間，之後不能再報名。名單和收款還是可以改。</Confirm>{failed}</>
  ) : (
    <>
      <Confirm no="照常舉辦" title={`要取消「${e.title}」嗎？`} yes="取消活動" onYes={stop} {...open}>
        <p>取消後不能恢復。{e.joined > 0 ? `${e.joined} 位報名的人` : "大家"}還是看得到活動，會顯示「已取消」。</p>
        <div className="mt-4 text-foreground"><Text isOptional hint="選填，會變成公告" label="為什麼取消？" max={200} placeholder="例如：場地臨時被收回" rows={2} value={why} onChange={setWhy} /></div>
      </Confirm>
      {failed}
    </>
  );
}

/** Marks who paid, for remembering only. One menu: the kind of payment, or take the mark away. */
export const Paid = ({who, about, value, labels, onChange}: {who: string; about?: string; value?: string; /** The kinds of payment this group added */ labels: string[]; onChange: (value?: string) => void}) => (
  <Dropdown>
    <Button aria-label={`${who}的收款${value ? `：${value}` : ""}`} className={value ? "button--mint" : ""} size="sm" variant="secondary">{value ? <><Check />{value}</> : "標記收款"}</Button>
    <Dropdown.Popover className="min-w-52" placement="bottom end">
      <p className="px-4 pt-3.5 pb-1 text-[13.5px] leading-5 font-bold wrap-anywhere text-muted">{about ?? who}</p>
      <Dropdown.Menu aria-label={`${who}的收款`} selectedKeys={value ? [value] : []} selectionMode="single" onSelectionChange={(k) => onChange([...k][0] as string | undefined)}>
        {marksFor("each", labels).map((l) => <Dropdown.Item key={l} id={l} textValue={l}><Dropdown.ItemIndicator /><Label>{l}</Label></Dropdown.Item>)}
      </Dropdown.Menu>
    </Dropdown.Popover>
  </Dropdown>
);

export const Came = ({who, isOn, onChange}: {who: string; isOn: boolean; onChange: (on: boolean) => void}) => (
  <ToggleButton aria-label={`${who}已到`} isSelected={isOn} size="sm" onChange={onChange}><span className="tick"><Check /></span>已到</ToggleButton>
);

/** What else can be done with one person. Only helpers and the admin choose another host, so nobody can push an event on somebody else. */
export function PersonMenu({party: p, hasHost, onHost, onTrust, onRemove}: {party: Party; hasHost: boolean; onHost?: () => void; onTrust?: () => void; onRemove: () => void}) {
  const [asks, setAsks] = useState<"remove" | "host">();
  const sheet = (what: "remove" | "host") => ({isOpen: asks === what, onOpenChange: (is: boolean) => !is && setAsks(undefined)});
  const what = p.waits ? "移出候補" : "移出活動";

  return (
    <>
      <Dropdown>
        <Button isIconOnly aria-label={`${p.name}的其他動作`} size="sm" variant="ghost"><Ellipsis /></Button>
        <Dropdown.Popover className="min-w-48" placement="bottom end">
          <Dropdown.Menu aria-label={`${p.name}的其他動作`}>
            {onTrust ? <Dropdown.Item id="trust" textValue="加入白名單" onAction={onTrust}><Label>加入白名單</Label></Dropdown.Item> : null}
            {onHost ? <Dropdown.Item id="host" textValue="設為主揪" onAction={() => setAsks("host")}><Label>設為主揪</Label></Dropdown.Item> : null}
            <Dropdown.Item id="remove" textValue={what} variant="danger" onAction={() => setAsks("remove")}><Label>{what}</Label></Dropdown.Item>
          </Dropdown.Menu>
        </Dropdown.Popover>
      </Dropdown>
      {onHost && <Confirm isPlain title={`要請「${p.name}」當主揪嗎？`} yes="設為主揪" {...sheet("host")} onYes={onHost}>{hasHost ? "請先問過對方。原本的主揪會變成一般參加的人，可以自己退出。" : "請先問過對方。之後由對方管理這個活動。"}</Confirm>}
      <Confirm no="留著" title={`要把「${p.name}」${what}嗎？`} yes="移出" {...sheet("remove")} onYes={onRemove}>{p.friends.length > 0 && `${p.friends.map((f) => f.name).join("、")}也會一起移出。`}只影響這個活動，之後還是可以再報名。</Confirm>
    </>
  );
}
