import type {Answers, Ask} from "../rules.ts";
import type {Filled, OldFriend, Party} from "./data.ts";
import type {Mine} from "./events.tsx";
import type {SheetProps} from "./sheet.tsx";

import {Plus, TrashBin} from "@gravity-ui/icons";
import {Alert, Button, Checkbox, CheckboxGroup, FieldError, Input, Label, ListBox, Select, Spinner, TextField} from "@heroui/react";
import {useLiveQuery} from "@tanstack/react-db";
import {useEffect, useState} from "react";

import {ANSWER_MAX, fillsItself, fit, freeFor} from "../rules.ts";

import {useWork} from "./data.ts";
import {bossOf} from "./event.tsx";
import {useHere} from "./inside.tsx";
import {Person, Said} from "./parts.tsx";
import {Confirm, Sheet} from "./sheet.tsx";

function AskField({ask, value, onChange}: {ask: Ask; value: string; onChange: (value: string) => void}) {
  if (ask.type === "text") return <TextField className="col-span-2" isRequired={ask.required} maxLength={ANSWER_MAX} validate={(v) => (!ask.required || v.trim() ? null : "x")} value={value} onChange={onChange}><Label>{ask.label}</Label><Input /><FieldError>請填{ask.label}</FieldError></TextField>;
  const options = ask.type === "tags" ? ask.tags : Array.from({length: ask.to - ask.from + 1}, (_, i) => String(ask.from + i));

  return (
    <Select fullWidth className={ask.label.length > 8 ? "col-span-2" : ""} isRequired={ask.required} placeholder="請選擇" value={value || null} onChange={(v) => onChange(String(v ?? ""))}>
      <Label>{ask.label}</Label>
      <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
      <FieldError>請選{ask.label}</FieldError>
      <Select.Popover><ListBox className="max-h-64 overflow-y-auto">{options.map((o) => <ListBox.Item key={o} id={o} textValue={o}>{o}<ListBox.ItemIndicator /></ListBox.Item>)}</ListBox></Select.Popover>
    </Select>
  );
}

const Asks = ({asks, answers, isFromLast, onChange}: {asks: Ask[]; answers: Answers; isFromLast?: boolean; onChange: (answers: Answers) => void}) =>
  asks.length > 0 && (
    <>
      <div className="grid grid-cols-2 items-start gap-3">{asks.map((a) => <AskField key={a.label} ask={a} value={shownAs(a, answers[a.label])} onChange={(v) => onChange({...answers, [a.label]: v})} />)}</div>
      {isFromLast && <p className="text-[13.5px] text-muted">已帶入上次填的，要改可以直接改</p>}
    </>
  );

const TOO_MANY = "可以請朋友自己報名。想一起報名，要先退出，再整組重新排隊。";
const BOX = "flex flex-col gap-3 rounded-[24px] bg-(--pouf-control) p-4 pb-5 shadow-(--pouf-row)";

/** What was filled in before, only where a question still has the same name and takes the answer */
const stillFits = (asks: Ask[], answers: Answers = {}): Answers => Object.fromEntries(asks.flatMap((a) => {
  const v = fit(a, answers[a.label]);

  return v ? [[a.label, v]] : [];
}));

/** An answer as its field can show it: the host may have taken that choice away while someone was filling in */
const shownAs = (a: Ask, v = "") => (a.type === "text" ? v : (fit(a, v) ?? ""));

interface Guest {key: number; /** Their seat, once signed up */ id?: number; name: string; answers: Answers; isFromLast: boolean}
let nextKey = 0;
const guestOf = (asks: Ask[], f: {id?: number; name: string; answers?: Answers}): Guest => {
  const answers = stillFits(asks, f.answers);

  return {key: nextKey++, id: f.id, name: f.name, answers, isFromLast: f.id === undefined && Object.keys(answers).length > 0};
};

/** Friends brought before, kept for this person only. Tick the ones who come along. */
const PickFriends = ({friends, picked, onPick}: {friends: OldFriend[]; picked: string[]; onPick: (names: string[]) => void}) => (
  <CheckboxGroup aria-label="以前帶過的朋友" className="flex flex-col gap-2.5" value={picked} onChange={onPick}>
    {friends.map((f) => (
      <Checkbox key={f.name} className="m-0 w-full" value={f.name}>
        <Checkbox.Content className={`w-full items-center gap-3 rounded-[20px] p-3.5 pb-4 shadow-(--pouf-row) ${picked.includes(f.name) ? "bg-(--pouf-soft-default)" : "bg-(--pouf-control)"}`}>
          <Checkbox.Control className="shrink-0"><Checkbox.Indicator /></Checkbox.Control>
          <span className="min-w-0 flex-1">
            <b className="block text-[15.5px] leading-snug font-black wrap-anywhere">{f.name}</b>
            <span className="block text-[13.5px] leading-snug font-[500] wrap-anywhere text-muted empty:hidden">{Object.entries(f.answers).map(([k, v]) => `${k} ${v}`).join("・")}</span>
          </span>
        </Checkbox.Content>
      </Checkbox>
    ))}
  </CheckboxGroup>
);

interface Props extends SheetProps {
  event: Mine;
  now: number;
  /** The own sign-up, to change it */
  party?: Party;
  filled?: Filled[];
  isHelper?: boolean;
}

/** What the form holds; `start` is the sign-up it began with */
interface Typed {start: string; mine: Answers; hasLast: boolean; friends: Guest[]}
/** Outside the page: the way back on a phone leaves the page, not only the sheet, and what was typed should not be lost by that */
const typed = new Map<string, Typed>();

function Form({event: e, now, party, filled = [], isHelper, old, start, onDone, ...sheet}: Props & {old: OldFriend[]; start: string; onDone: () => void}) {
  const {data, me} = useHere();
  const key = `${e.id} ${party?.id ?? "new"}`;
  const [form, setForm] = useState((): Typed => {
    const before = typed.get(key);
    if (before?.start === start) return before;
    const answersOf = (seat: number) => filled.find((f) => f.id === seat)?.answers;
    const mine = stillFits(e.asks, party ? answersOf(party.seat) : old.find((f) => !f.name)?.answers);

    return {start, mine, hasLast: !party && Object.keys(mine).length > 0, friends: (party?.friends ?? []).map((f) => guestOf(e.asks, {...f, answers: answersOf(f.id)}))};
  });
  // Untouched, it is better made anew: with what was answered last by then
  const [first] = useState(form);
  useEffect(() => {if (form !== first) typed.set(key, form);}, [form]);
  const {mine, hasLast, friends} = form;
  const setMine = (answers: Answers) => setForm((all) => ({...all, mine: answers}));
  const setFriends = (change: (all: Guest[]) => Guest[]) => setForm((all) => ({...all, friends: change(all.friends)}));
  /** Ticked names while choosing; undefined when not choosing */
  const [picked, setPicked] = useState<string[]>();
  const work = useWork();
  const count = 1 + friends.length;
  const left = freeFor(e);
  const waits = !party && count > left;
  /** Changing never takes more places than are free; more people means leaving and queueing again together */
  const more = party ? friends.length - party.friends.length : 0;
  const isOver = more > 0 && more > left;
  const waitLeft = e.wait_max - e.waiting;
  /** Friends who may still be added by what the host set */
  const room = Math.min(e.mates ?? Infinity, e.max - (e.host ? 2 : 1)) - friends.length;
  const others = old.filter((s) => s.name && !friends.some((f) => f.name === s.name));
  const add = (list: {name: string; answers?: Answers}[]) => {
    setFriends((all) => [...all, ...list.map((f) => guestOf(e.asks, f))]);
    setPicked(undefined);
  };
  const change = (key: number, to: Partial<Guest>) => setFriends((all) => all.map((f) => (f.key === key ? {...f, ...to} : f)));
  const touched = [...data.about(e, me.id), data.friendsOf(e.grp)];
  const save = () => void work.run(async () => {
    await data.send(party ? "change" : "signup", {event: e.id, answers: stillFits(e.asks, mine), friends: friends.map(({id, name, answers}) => ({id, name, answers: stillFits(e.asks, answers)})), waits}, ...touched);
    typed.delete(key);
    onDone();
  });
  const leave = () => void work.run(async () => {
    await data.send("withdraw", {event: e.id, waits: !!party?.waits}, ...touched);
    typed.delete(key);
    onDone();
  });
  const forget = () => void work.run(async () => {
    await data.send("forget", {grp: e.grp, names: picked}, data.friendsOf(e.grp));
    setPicked([]);
  });

  if (picked) {
    return (
      <Sheet
        footer={
          <div className="flex w-full justify-between gap-3">
            <Confirm button={<Button isDisabled={picked.length === 0 || work.isBusy} variant="danger-soft">不再記住</Button>} no="留著" title={`不再記住這 ${picked.length} 位朋友？`} yes="不再記住" onYes={forget}>
              {picked.join("、")}和上次填的答案會從這裡刪除。已經報名的活動不受影響。
            </Confirm>
            <Button isDisabled={picked.length === 0 || picked.length > room} onPress={() => add(others.filter((f) => picked.includes(f.name)))}>{picked.length ? `加入 ${picked.length} 位` : "加入"}</Button>
          </div>
        }
        title="帶誰一起來？"
        onBack={() => setPicked(undefined)}
        {...sheet}
      >
        <Said error={work.error ?? (picked.length > room ? `最多還能帶 ${room} 位朋友` : undefined)} />
        <div className="flex items-center justify-between gap-3 px-1">
          <p className="text-[14px] text-muted">最近帶過的朋友，可以選好幾位</p>
          <Button className="shrink-0" size="sm" variant="secondary" onPress={() => add([{name: ""}])}><Plus />新朋友</Button>
        </div>
        <PickFriends friends={others} picked={picked} onPick={setPicked} />
      </Sheet>
    );
  }

  const cannotLeave = <p className="min-w-0 text-[13.5px] leading-5 text-muted">主揪不能退出。{isHelper ? "要先到名單按 ⋯，請別人當主揪" : "要請管理員或小幫手換主揪"}，或取消活動。</p>;
  const names = party?.friends.map((f) => f.name).join("、");

  return (
    <Sheet
      footer={
        <>
          {e.fee === "each" && <p className="flex w-full items-baseline justify-between gap-3 px-1 text-[15px]"><span className="text-muted">每人 {e.amount!.toLocaleString()} 元 × {count} 人</span><b className="text-lg font-black whitespace-nowrap">{(e.amount! * count).toLocaleString()} 元</b></p>}
          {party ? (
            <div className="flex w-full items-center justify-between gap-3">
              {e.isHost ? cannotLeave : (
                <Confirm button={<Button isDisabled={work.isBusy} variant="danger-soft">{party.waits ? "不再候補" : "退出活動"}</Button>} no={party.waits ? "繼續等" : "不退出"} title={party.waits ? `不再候補「${e.title}」嗎？` : `要退出「${e.title}」嗎？`} yes={party.waits ? "不再候補" : "退出"} onYes={leave}>
                  {names && `${names}也會一起退出。`}{party.waits ? "候補順位不會保留。" : "空出來的位子會讓給候補的人，之後想回來要重新報名。"}
                </Confirm>
              )}
              <Button className="shrink-0" isDisabled={isOver} isPending={work.isBusy} type="submit">儲存</Button>
            </div>
          ) : (
            <Button fullWidth isDisabled={waits && count > waitLeft} isPending={work.isBusy} type="submit">{waits ? `${count > 1 ? `${count} 人一起` : ""}排候補` : count > 1 ? `報名 ${count} 人` : "報名"}</Button>
          )}
        </>
      }
      title={party ? "修改報名" : waits && left === 0 ? "排候補" : "報名"}
      onSubmit={save}
      {...sheet}
    >
      {waits && (
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{left > 0 ? `只剩 ${left} 位，你們有 ${count} 人` : `${e.joined < e.max ? "空位留給候補的人" : "已經滿了"}，候補 ${e.waiting}/${e.wait_max}`}</Alert.Title>
            <Alert.Description>
              {count > waitLeft ? (waitLeft > 0 ? `候補只剩 ${waitLeft} 位，請少帶幾位朋友。` : "候補也滿了。請少帶幾位朋友。") : <>{count > 1 ? `會 ${count} 人一起排候補，不會拆開。` : ""}{fillsItself(e, now) ? `有空位時自動遞補。${e.confirm_hours ? `開始前 ${e.confirm_hours} 小時內，要等${bossOf(e)}確認。` : ""}` : `有空位時，要等${bossOf(e)}確認。`}</>}
            </Alert.Description>
          </Alert.Content>
        </Alert>
      )}
      {isOver && (
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content><Alert.Title>{left > 0 ? `只剩 ${left} 位，你多加了 ${more} 位` : "已經滿了，不能再加朋友"}</Alert.Title><Alert.Description>{TOO_MANY}</Alert.Description></Alert.Content>
        </Alert>
      )}
      <div className={BOX}><Person line={me.line} name={data.groups.toArray.find((g) => g.grp === e.grp)?.name ?? me.line} picture={me.picture} /><Asks answers={mine} asks={e.asks} isFromLast={hasLast} onChange={setMine} /></div>
      {friends.map((f, i) => {
        const isFilled = f.name.trim() !== "" || Object.values(f.answers).some(Boolean);
        const remove = () => setFriends((all) => all.filter((x) => x.key !== f.key));
        const trash = (onPress?: () => void) => <Button isIconOnly aria-label={`移除朋友 ${i + 1}`} className="mt-7 self-start" variant="tertiary" onPress={onPress}><TrashBin /></Button>;

        return (
          <div key={f.key} className={BOX}>
            <div className="flex items-end gap-2">
              <TextField isRequired autoComplete="off" className="flex-1" maxLength={20} validate={(v) => (v.trim() ? null : "x")} value={f.name} onChange={(name) => change(f.key, {name})}><Label>朋友 {i + 1} 的稱呼</Label><Input placeholder="例如：小雨" /><FieldError>請填朋友的稱呼</FieldError></TextField>
              {isFilled ? <Confirm button={trash()} no="不移除" title={`要移除${f.name.trim() ? `「${f.name.trim()}」` : `朋友 ${i + 1} `}嗎？`} yes="移除" onYes={remove}>這位朋友填好的內容會清掉。</Confirm> : trash(remove)}
            </div>
            <Asks answers={f.answers} asks={e.asks} isFromLast={f.isFromLast} onChange={(answers) => change(f.key, {answers})} />
          </div>
        );
      })}
      {isOver ? null : room <= 0 ? (
        <p className="px-1 text-[14px] text-muted">{e.mates === 0 ? "這個活動不能帶朋友" : e.mates !== null && friends.length >= e.mates ? `每人最多帶 ${e.mates} 位朋友` : "不能再加朋友了"}</p>
      ) : party && more >= left ? (
        <div className="rounded-[24px] bg-(--pouf-soft-default) p-4 text-[14px] leading-[22px]"><b className="block text-[15px] font-black">{left > 0 ? "加到滿了，不能再加朋友" : "已經滿了，不能再加朋友"}</b>{TOO_MANY}</div>
      ) : (
        <Button className="self-start" size="sm" variant="secondary" onPress={() => (others.length ? setPicked([]) : add([{name: ""}]))}><Plus />帶朋友</Button>
      )}
      <Said error={work.error} />
    </Sheet>
  );
}

/** Sign up, join the waitlist, or change what was signed up. What is typed stays when the sheet closes by accident. */
export function SignUpSheet(props: Props) {
  const {data} = useHere();
  const friends = data.friendsOf(props.event.grp);
  const {data: old, isReady, isLoadingError} = useLiveQuery({query: (q) => q.from({row: friends}).orderBy(({row}) => row.used, "desc")});
  const [done, setDone] = useState(0);
  const {party, filled} = props;
  const seats = party && [party.seat, ...party.friends.map((f) => f.id)];
  // Begins anew once it was sent, or when the sign-up was changed on another phone. Not for other questions: the form takes those as they come.
  const start = JSON.stringify([party?.friends, party && filled?.filter((f) => seats!.includes(f.id)).map((f) => f.answers)]);
  // Without the old friends everything else still works
  if (!isReady && !isLoadingError) return <Sheet isOpen={props.isOpen} title={party ? "修改報名" : "報名"} onOpenChange={props.onOpenChange}><Spinner aria-label="載入中" className="mx-auto my-6" /></Sheet>;

  return <Form key={`${done} ${start}`} {...props} old={old} start={start} onDone={() => {props.onOpenChange(false); setTimeout(() => setDone((n) => n + 1), 400);}} />;
}
