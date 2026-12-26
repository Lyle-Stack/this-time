import type {ReactNode} from "react";

import {Check, ChevronLeft, CircleExclamation} from "@gravity-ui/icons";
import {Avatar, Button, Chip, Spinner} from "@heroui/react";
import {Component, useEffect, useRef} from "react";

import {MARK_GROUPS} from "./marks.ts";
import {goBack} from "./route.ts";

const EMOJI = import.meta.glob<string>("./emoji/*.svg", {eager: true, import: "default", query: "?no-inline"});
/** Pictures of our own, so Android and iPhone show the same; the name is the one of the file */
export const Emoji = ({name, className}: {name: string; className?: string}) => <img alt="" className={className} src={EMOJI[`./emoji/${name}.svg`]} />;
/** A picture that somebody put here */
export const photoUrl = (id: string) => `/img/${id}.jpg`;

export const PAGE = "page";
export const BAR = "bar";
/** The first row in the bar */
export const TOP = "top";
export const CARDS = "grid grid-cols-1 gap-3 md:grid-cols-2";
export const CARD = "rounded-[24px] bg-surface p-4 pb-5 shadow-(--pouf-row)";
export const HEAD = "mb-2.5 px-1 text-[15px] font-black";
/** A page whose last card stays clear of the home bar */
export const LONG_PAGE = `${PAGE} pb-[calc(2.5rem+var(--safe-b))]`;

const FILL = {purple: "avatar__fallback--purple", pink: "avatar__fallback--pink", blue: "avatar__fallback--blue", mint: "avatar__fallback--mint", yellow: "avatar__fallback--yellow", orange: "avatar__fallback--orange"};
const TONES = Object.values(FILL);
/** The same person has the same color everywhere */
const toneOf = (name: string) => TONES[[...name].reduce((sum, c) => sum + c.codePointAt(0)!, 0) % TONES.length];

/** The first letter of a Latin name, the last character of a Chinese one: that is what people call each other by */
const initial = (name: string) => (/^[\p{Script=Latin}\d]/u.test(name) ? name[0].toUpperCase() : (name.match(/\p{Script=Han}/gu)?.at(-1) ?? [...name][0]));

export interface Somebody {
  /** What this person is called here */
  name: string;
  /** The name at LINE */
  line: string;
  picture?: string | null;
}

export const Face = ({name, line, picture}: Somebody) => (
  <Avatar>
    {picture && <Avatar.Image alt="" referrerPolicy="no-referrer" src={picture} />}
    <Avatar.Fallback className={toneOf(line)}>{initial(name)}</Avatar.Fallback>
  </Avatar>
);

/** One look for a person, everywhere: own name on top, the LINE name under it unless it is the same */
export const Person = ({chip, isNew, warn, ...who}: Somebody & {chip?: string; isNew?: boolean; /** Something this person may not do */ warn?: string}) => (
  <span className="flex min-w-0 items-center gap-3">
    <Face {...who} />
    <span className="min-w-0">
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="text-[16px] leading-tight font-black wrap-anywhere">{who.name}</b>{chip && <Chip className="chip--purple" size="sm" variant="primary">{chip}</Chip>}{isNew && <Chip className="chip--yellow" size="sm" variant="primary">新人</Chip>}{warn && <Chip className="chip--orange" size="sm" variant="primary">{warn}</Chip>}</span>
      {who.line !== who.name && <span className="block text-[13.5px] leading-snug wrap-anywhere text-muted">{who.line}</span>}
    </span>
  </span>
);

const MARKS = Object.assign({}, ...MARK_GROUPS.map(([, marks]) => marks)) as (typeof MARK_GROUPS)[number][1];
const SIZES = {sm: ["", "size-6"], md: ["size-14", "size-9"], lg: ["size-24", "size-14"]};

/** The group's own picture, or an emoji on its color; always round */
export function GroupMark({mark, photo, size = "sm"}: {mark: string; photo?: string | null; size?: keyof typeof SIZES}) {
  const [frame, inside] = SIZES[size];
  const name = mark in MARKS ? mark : "sparkles";

  return (
    <Avatar className={`${frame} rounded-full`}>
      {photo && <Avatar.Image alt="" src={photoUrl(photo)} />}
      <Avatar.Fallback className={`${FILL[MARKS[name][1]]} rounded-full`}>{!photo && <Emoji className={inside} name={name} />}</Avatar.Fallback>
    </Avatar>
  );
}

export const TONE = {purple: "chip--purple", orange: "chip--orange", yellow: "chip--yellow", mint: "chip--mint"};
export const StateChip = ({children, tone}: {children: ReactNode; tone: keyof typeof TONE}) => <Chip className={TONE[tone]} size="sm" variant="primary">{children}</Chip>;

/** One thing in the middle of an otherwise empty page */
export const Middle = ({children}: {children: ReactNode}) => <main className={`${PAGE} flex flex-col items-center justify-center text-center`}>{children}</main>;

export const Wait = () => <Spinner aria-label="載入中" className="late mx-auto mt-14" size="lg" />;
export const Loading = () => <Middle><Spinner aria-label="載入中" className="late" size="lg" /></Middle>;

export const Back = ({onPress}: {onPress: () => void}) => <Button isIconOnly aria-label="返回" size="sm" variant="tertiary" onPress={onPress}><ChevronLeft /></Button>;

export const FORM_TITLE = {new: "開團", again: "再開一場", edit: "修改活動"};

/** A page that is still on its way has its top already, in the same place, and the way back works */
export const Opening = ({title, back, hasTabs}: {title?: string; back: string; hasTabs?: boolean}) => (
  <div className={`${PAGE} flex flex-col`}>
    <header className={`${BAR} ${hasTabs ? "pb-2" : "pb-3"}`}>
      <div className={TOP}><Back onPress={() => goBack(back)} />{title && <h1 className="text-xl font-black">{title}</h1>}</div>
      {hasTabs && <div className="tabs__list-container mt-3 h-12" />}
    </header>
    <Wait />
  </div>
);

export const Notice = ({emoji, title, children, action}: {emoji: string; title: string; children: ReactNode; action?: ReactNode}) => (
  <Middle>
    <Emoji className="size-24" name={emoji} />
    <h1 className="mt-5 text-xl font-black">{title}</h1>
    <p className="mt-1.5 max-w-64 text-[15px] text-balance text-muted">{children}</p>
    {action && <div className="mt-5">{action}</div>}
  </Middle>
);

export const Failed = () => <Notice action={<Button onPress={() => location.reload()}>再試一次</Button>} emoji="hourglass" title="現在連不上">請檢查網路，或等一下再試。</Notice>;

/** A page that broke, or a part of it that could not be loaded, for example right after a new version went online */
export class Safe extends Component<{children: ReactNode; /** Another page gets a chance of its own */ path?: string}, {isBroken: boolean}> {
  state = {isBroken: false};
  static getDerivedStateFromError = () => ({isBroken: true});
  componentDidUpdate({path}: {path?: string}) {
    if (this.state.isBroken && path !== this.props.path) this.setState({isBroken: false});
  }
  render() {
    return this.state.isBroken ? <Failed /> : this.props.children;
  }
}

/** For someone who is not in the group */
export const Closed = () => <Notice emoji="sleeping" title="這個團體暫時停用">活動和名單都還在，恢復後就看得到。有問題請聯繫管理員。</Notice>;

/** Nothing here yet, on a page that has more around it */
export const Empty = ({emoji, title, text, action}: {emoji: string; title: string; text: string; action?: ReactNode}) => (
  <div className="flex flex-col items-center px-6 py-14 text-center">
    <span className="grid size-28 place-items-center rounded-[36px] bg-surface shadow-(--pouf-row)"><Emoji className="size-16" name={emoji} /></span>
    <h2 className="mt-5 text-xl font-black">{title}</h2>
    <p className="mt-1.5 max-w-64 text-[15px] text-balance text-muted">{text}</p>
    {action && <div className="mt-5 w-full">{action}</div>}
  </div>
);

/** What just happened, good or bad. Always there, so that it is read aloud when it fills. What went wrong comes into view: the button may be far below. */
export function Said({children, error}: {children?: string; error?: string}) {
  const here = useRef<HTMLParagraphElement>(null);
  useEffect(() => {if (error) here.current?.scrollIntoView({block: "center", behavior: "smooth"});}, [error]);

  return (
    <p ref={here} className={`flex items-start gap-2 rounded-[20px] ${error ? "bg-(--pouf-panel-warning)" : "bg-(--pouf-panel-success)"} p-3.5 text-left text-[14.5px] leading-5 font-bold wrap-anywhere empty:hidden`} role="status">
      {(error ?? children) && <>{error ? <CircleExclamation className="mt-0.5 size-4 shrink-0" /> : <Check className="mt-0.5 size-4 shrink-0" />}{error ?? children}</>}
    </p>
  );
}
