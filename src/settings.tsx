import type {Group, Member} from "./data.ts";
import type {SheetProps} from "./sheet.tsx";

import {Picture, Plus} from "@gravity-ui/icons";
import {Button, Description, Radio, RadioGroup, Tag, TagGroup, ToggleButton, ToggleButtonGroup} from "@heroui/react";
import {useRef, useState} from "react";

import {CONFIG} from "../config.ts";
import {marksFor} from "../rules.ts";

import {Choose} from "./choose.tsx";
import {CropDialog} from "./crop.tsx";
import {Count, Section, Text, Toggle} from "./fields.tsx";
import {useHere} from "./inside.tsx";
import {MARK_GROUPS} from "./marks.ts";
import {Emoji, GroupMark, HEAD, Person} from "./parts.tsx";
import {Confirm, Sheet} from "./sheet.tsx";

export interface Settings {name: string; mark: string; photo: string | null; review: boolean; posting: Group["posting"]; own_max: number; labels: string[]}
export const settingsOf = (g: Group): Settings => ({name: g.grp_name, mark: g.mark, photo: g.photo, review: !!g.review, posting: g.posting, own_max: g.own_max, labels: g.labels});

/** Each part takes only its own: with all of them in one object, a letter in the name would draw every part again */
type PartProps<K extends keyof Settings> = Pick<Settings, K> & {set: (patch: Partial<Settings>) => void}

function MarkSheet({mark: now, photo, onPick, onFile, ...sheet}: SheetProps & Pick<Settings, "mark" | "photo"> & {onPick: (mark: string) => void; onFile: (src: string) => void}) {
  const file = useRef<HTMLInputElement>(null);

  return (
    <Sheet title="團體圖案" {...sheet}>
      <div className="flex flex-col gap-2 rounded-[22px] bg-(--pouf-control) p-4 pb-5 shadow-(--pouf-row)">
        <Button fullWidth variant="secondary" onPress={() => file.current?.click()}><Picture />用自己的照片</Button>
        <p className="text-[13.5px] leading-5 text-muted">照片是公開的，請勿放個人或不可公開的照片。</p>
        <input ref={file} hidden accept="image/*" aria-label="選照片" type="file" onChange={(e) => {const f = e.target.files?.[0]; e.target.value = ""; if (f) onFile(URL.createObjectURL(f));}} />
      </div>
      {MARK_GROUPS.map(([title, marks]) => (
        <section key={title}>
          <h3 className={HEAD}>{title}</h3>
          {/* Pressing the one that is on picks it again, so nothing turns off */}
          <ToggleButtonGroup isDetached aria-label={title} className="grid w-full grid-cols-5 gap-3 sm:grid-cols-8" selectedKeys={!photo && now in marks ? [now] : []} selectionMode="single" onSelectionChange={(k) => onPick(([...k][0] as string | undefined) ?? now)}>
            {Object.entries(marks).map(([mark, [name]]) => <ToggleButton key={mark} aria-label={name} className="aspect-square h-auto w-full min-w-0 p-0" id={mark}><Emoji className="size-9" name={mark} /></ToggleButton>)}
          </ToggleButtonGroup>
        </section>
      ))}
    </Sheet>
  );
}

function LookPart({name, mark, photo, set}: PartProps<"name" | "mark" | "photo">) {
  const [picks, setPicks] = useState(false);
  const [src, setSrc] = useState<string>();
  const close = () => {
    if (src) URL.revokeObjectURL(src);
    setSrc(undefined);
  };

  return (
    <Section title="團體">
      <div className="flex items-center gap-4"><GroupMark mark={mark} photo={photo} size="md" /><Button size="sm" variant="secondary" onPress={() => setPicks(true)}>換圖案</Button></div>
      <Text grows error={name.trim() ? undefined : "要有名稱"} hint="最多 20 個字" label="團體名稱" max={20} value={name} onChange={(v) => set({name: v})} />
      <MarkSheet isOpen={picks} mark={mark} photo={photo} onFile={(file) => {setPicks(false); setSrc(file);}} onOpenChange={setPicks} onPick={(v) => {set({mark: v, photo: null}); setPicks(false);}} />
      {src && <CropDialog key={src} src={src} onClose={close} onDone={(v) => {set({photo: v}); close();}} />}
    </Section>
  );
}

const JoinPart = ({review, set, waiting}: PartProps<"review"> & {waiting: number}) => (
  <Section title="誰可以加入">
    <Toggle isOn={review} onChange={(v) => set({review: v})}>新成員要審核</Toggle>
    <p className="-mt-1 text-[14px] leading-5 text-muted">{review ? "不管打開哪個連結，都要先申請，核准後才能加入。" : "打開團體的任何連結，都可以直接加入。"}</p>
    {!review && waiting > 0 && <p className="text-[14px] leading-5 font-bold">還有 {waiting} 個申請在等，要由你核准或婉拒。</p>}
  </Section>
);

const POSTING: [Settings["posting"], string, string][] = [
  ["staff", "只有管理員和小幫手", "其他人不會看到「開團」"],
  ["review", "成員也能提案", "管理員或小幫手核准後才會公開"],
  ["free", "每個人都能直接開", "不用審核，開好馬上公開"],
];

const PostingPart = ({posting, own_max, set}: PartProps<"posting" | "own_max">) => (
  <Section title="誰可以開團">
    <RadioGroup aria-label="誰可以開團" className="flex flex-col gap-4" value={posting} onChange={(v) => set({posting: v as Settings["posting"]})}>
      {POSTING.map(([id, text, about]) => <Radio key={id} className="m-0" value={id}><Radio.Content><Radio.Control><Radio.Indicator /></Radio.Control>{text}</Radio.Content><Description>{about}</Description></Radio>)}
    </RadioGroup>
    {posting !== "staff" && <div className="border-t-2 border-(--pouf-quiet-fill) pt-4"><Count hint="還沒結束和審核中的都算。管理員和小幫手不受限制" label="每人最多幾個活動" max={CONFIG.maxLive} min={1} value={own_max} onChange={(v) => set({own_max: v ?? 1})} /></div>}
    <p className="text-[13.5px] leading-5 text-muted">整個團體最多同時有 {CONFIG.maxLive} 個還沒結束的活動，審核中的也算。這個數字不能在這裡改。</p>
  </Section>
);

function LabelsPart({labels, set}: PartProps<"labels">) {
  const [more, setMore] = useState("");
  const isTwice = [...marksFor("each", labels), ...marksFor("free", [])].includes(more.trim());
  const add = () => {
    set({labels: [...labels, more.trim()]});
    setMore("");
  };

  return (
    <Section title="付款方式">
      <p className="-mt-2 text-[14px] leading-5 text-muted">標記收款時可以選的。「已付款」和預設的三種一直都有。</p>
      <TagGroup aria-label="付款方式" onRemove={(k) => set({labels: labels.filter((l) => !k.has(l))})}>
        <TagGroup.List className="gap-2">
          {[...CONFIG.payLabels, ...labels].map((l) => <Tag key={l} className="max-w-full" id={l} textValue={l}>{() => <>{l}{labels.includes(l) && <Tag.RemoveButton aria-label={`移除${l}`} />}</>}</Tag>)}
        </TagGroup.List>
      </TagGroup>
      {labels.length < CONFIG.maxOwnPayLabels && (
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1"><Text isLabelHidden isOptional error={isTwice ? "已經有了" : undefined} hint={`自己加的 ${labels.length}/${CONFIG.maxOwnPayLabels}，每個最多 10 個字`} label="新的付款方式" max={10} placeholder="例如：街口支付" value={more} onChange={setMore} /></div>
          <Button className="shrink-0" isDisabled={!more.trim() || isTwice} variant="tertiary" onPress={add}><Plus />加入</Button>
        </div>
      )}
    </Section>
  );
}

function HandSheet({people, onDone, ...sheet}: SheetProps & {people: Member[]; onDone: (m: Member) => void}) {
  const [picked, setPicked] = useState<Member>();
  const done = () => {
    sheet.onOpenChange(false);
    onDone(picked!);
  };

  return (
    <Sheet footer={<Confirm button={<Button fullWidth isDisabled={!picked}>移交</Button>} title={`要把管理員移交給「${picked?.name}」嗎？`} yes="移交" onYes={done}>你會變成小幫手，不能再改團體設定。要拿回來，只能請新的管理員移交給你。</Confirm>} title="移交管理員" {...sheet}>
      <p className="text-[15px] leading-6">每個團體只有一位管理員。要交給誰？</p>
      <Choose label="新的管理員" people={people} value={picked} onChange={setPicked} />
    </Sheet>
  );
}

/** The third tab of 管理團體, for the admin and the site owner. `onHand`: somebody else becomes the admin. */
export function SettingsTab({s, set, waiting, members, isAdmin, isChanged, onHand}: {/** Something is not saved yet */ isChanged: boolean; s: Settings; set: (patch: Partial<Settings>) => void; /** People who asked to come in */ waiting: number; members: Member[]; /** Not the site owner in the place of the admin */ isAdmin: boolean; onHand: (m: Member) => void}) {
  const {me} = useHere();
  const [hands, setHands] = useState(false);
  const admin = members.find((m) => m.role === "admin");

  return (
    <>
      <LookPart mark={s.mark} name={s.name} photo={s.photo} set={set} />
      <JoinPart review={s.review} set={set} waiting={waiting} />
      <PostingPart own_max={s.own_max} posting={s.posting} set={set} />
      <LabelsPart labels={s.labels} set={set} />
      <Section title="管理員">
        {admin && <Person chip={admin.user === me.id ? "你" : undefined} line={admin.line} name={admin.name} picture={admin.picture} />}
        {isAdmin ? <><Button className="self-start" isDisabled={isChanged} size="sm" variant="secondary" onPress={() => setHands(true)}>移交管理員</Button>{isChanged && <p className="text-[14px] leading-5 text-muted">先儲存上面的修改，才能移交。</p>}</> : <p className="text-[14px] leading-5 text-muted">要換管理員，請回站長頁。</p>}
      </Section>
      <HandSheet isOpen={hands} people={members.filter((m) => m.role !== "admin")} onDone={onHand} onOpenChange={setHands} />
    </>
  );
}
