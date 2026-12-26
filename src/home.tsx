import type {Group} from "./data.ts";
import type {Mine, View} from "./events.tsx";
import type {SheetProps} from "./sheet.tsx";

import {ArrowRightFromSquare, ChevronDown, CircleInfo, Gear, House, Person as PersonIcon, PersonXmark, Plus} from "@gravity-ui/icons";
import {Badge, Button, Chip, Dropdown, Label, Tabs} from "@heroui/react";
import {useLiveQuery} from "@tanstack/react-db";
import {lazy, Suspense, useState} from "react";

import {CONFIG} from "../config.ts";
import {dayStart} from "../days.ts";
import {canLeave, freeFor, isOver} from "../rules.ts";

import {AboutSheet} from "./about.tsx";
import {useNow, useWork} from "./data.ts";
import {EventCard, EventList, EventsLoading, Filters, useEvents} from "./events.tsx";
import {ApplicationRow, GroupRow, GroupSheet} from "./groups.tsx";
import {useHere} from "./inside.tsx";
import {RenameSheet} from "./join.tsx";
import {BAR, CARDS, Empty, Face, Failed, GroupMark, HEAD, LONG_PAGE, Person, Said, TOP} from "./parts.tsx";
import {go, goInstead, staying} from "./route.ts";
import {after, Confirm, Sheet} from "./sheet.tsx";

/** The calendar is large, and most people stay with the list */
const Month = lazy(() => import("./month.tsx").then((m) => ({default: m.Month})));

/** How many still wait for this person */
const Count = ({n}: {n: number}) => n > 0 && <Chip className="chip--pink ml-auto" size="sm" variant="primary">{n}</Chip>;

/** What is about the person, and the ways to the pages for those who run something. In a group it shows the name used there. */
function MeMenu({group, onPost, onAsk}: {group?: Group; onPost?: () => void; onAsk: (ask: "logout" | "leave" | "rename") => void}) {
  const {data, line: {openOutside}, me: {line, picture, owner}} = useHere();
  const [isAbout, setAbout] = useState(false);
  const asked = useLiveQuery({query: (q) => (owner ? q.from({row: data.asked}) : undefined)}).data;
  // Nothing can be done in a group that is stopped
  const open = group?.stopped ? undefined : group;
  const runs = open?.runs && open.grp;
  const requests = useLiveQuery({query: (q) => (runs ? q.from({row: data.requestsOf(runs)}) : undefined)}).data;
  const news = asked?.filter((a) => !a.declined).length ?? 0;
  const here = runs ? open.pending + (requests?.filter((r) => !r.declined).length ?? 0) : 0;
  const waiting = news + here;
  const me = {name: group?.mine?.name ?? line, line, picture};

  return (
    <>
      <Dropdown>
        <Dropdown.Trigger aria-label={waiting ? `我的選單，${waiting} 個待審核` : "我的選單"} className="flex rounded-full">
          <Badge.Anchor><Face {...me} />{waiting > 0 && <Badge color="danger" size="sm">{waiting}</Badge>}</Badge.Anchor>
        </Dropdown.Trigger>
        <Dropdown.Popover className="min-w-60" placement="bottom end">
          <div className="px-4 pt-4 pb-2"><Person {...me} /></div>
          <Dropdown.Menu aria-label="我的選單">
            {onPost ? <Dropdown.Item id="create" textValue="開團" onAction={onPost}><Plus /><Label>開團</Label></Dropdown.Item> : null}
            {runs ? <Dropdown.Item id="manage" textValue="管理團體" onAction={() => go(`/g/${runs}/manage`)}><Gear /><Label>管理團體</Label><Count n={here} /></Dropdown.Item> : null}
            {owner ? <Dropdown.Item id="owner" textValue="站長" onAction={() => go("/owner")}><House /><Label>站長</Label><Count n={news} /></Dropdown.Item> : null}
            {open?.mine ? <Dropdown.Item id="name" textValue="更改稱呼" onAction={() => onAsk("rename")}><PersonIcon /><Label>更改稱呼</Label></Dropdown.Item> : null}
            {open?.mine ? <Dropdown.Item id="leave" textValue="退出團體" onAction={() => onAsk("leave")}><PersonXmark /><Label>退出團體</Label></Dropdown.Item> : null}
            <Dropdown.Item id="about" textValue="使用說明和關於" onAction={() => setAbout(true)}><CircleInfo /><Label>使用說明和關於</Label></Dropdown.Item>
            <Dropdown.Item id="logout" textValue="登出" onAction={() => onAsk("logout")}><ArrowRightFromSquare /><Label>登出</Label></Dropdown.Item>
          </Dropdown.Menu>
        </Dropdown.Popover>
      </Dropdown>
      <AboutSheet isOpen={isAbout} openOutside={openOutside} onOpenChange={setAbout} />
    </>
  );
}

const LogoutDialog = (open: {isOpen: boolean; onOpenChange: (is: boolean) => void}) => <Confirm title="要登出嗎？" yes="登出" onYes={useHere().onSignOut} {...open}>報名和候補都會留著。下次打開，再用 LINE 登入就好。</Confirm>;

/** The plain address, for someone in no group or in several */
export function Root() {
  const {groups, application} = useHere();
  const [asks, setAsks] = useState(false);
  const [applies, setApplies] = useState(false);

  return (
    <div className={LONG_PAGE}>
      <header className={`${BAR} pb-2`}><div className={`${TOP} justify-between`}><h1 className="text-xl font-black">這次一起</h1><MeMenu onAsk={() => setAsks(true)} /></div></header>
      {groups.length ? (
        <main className="pt-3">
          <h2 className={HEAD}>要看哪個團體？</h2>
          <div className={CARDS}>{groups.map((g) => <GroupRow key={g.grp} group={g} />)}{application && <ApplicationRow application={application} />}</div>
        </main>
      ) : (
        <main>
          <Empty
            action={application ? <div className="mx-auto max-w-96"><ApplicationRow application={application} /></div> : <Button variant="tertiary" onPress={() => setApplies(true)}>申請開新團體</Button>}
            emoji="hand"
            text="請朋友傳團體的連結給你，打開就能加入。"
            title="你還沒有團體"
          />
        </main>
      )}
      <LogoutDialog isOpen={asks} onOpenChange={setAsks} />
      <GroupSheet isOpen={applies} onOpenChange={setApplies} />
    </div>
  );
}

const START = {tab: "all" as "all" | "mine", view: "list" as View, isFree: false, day: undefined as number | undefined};
/** How each group was last looked at, so coming back from an event finds the same list */
const looks = new Map<number, typeof START>();

const names = (events: Mine[]) => events.map((e) => `「${e.title}」`).join("、");

/** Someone who runs an event, or is in one that is about to start, cannot walk away from it */
function LeaveDialog({group, events, proposals, now, onLeave, ...open}: SheetProps & {group: Group; events: Mine[]; /** Still waiting for a yes */ proposals: number; now: number; onLeave: () => void}) {
  const hosts = events.filter((e) => e.isHost);
  const late = events.filter((e) => e.party && !e.party.waits && !canLeave(e, now));
  const count = events.filter((e) => e.party).length;

  if (group.mine?.role === "admin") return <Confirm isPlain title="要先移交管理員" yes="去移交" onYes={() => go(`/g/${group.grp}/manage`, "settings")} {...open}>你是「{group.grp_name}」的管理員。把管理員移交給別人後，才能退出。</Confirm>;
  if (hosts.length) return <Confirm no="知道了" title="你還是主揪" {...open}>{names(hosts)}還沒結束。要請管理員或小幫手換主揪，或取消活動，才能退出團體。</Confirm>;
  if (late.length) return <Confirm no="知道了" title="現在還不能退出" {...open}>{names(late)}的退出期限已經過了。請先找主揪把你移出，或等活動結束再退出團體。</Confirm>;

  return <Confirm title={`要退出「${group.grp_name}」嗎？`} yes="退出團體" onYes={onLeave} {...open}>{count > 0 && `報名和候補的 ${count} 個活動會一起退出，帶來的朋友也是。`}{proposals > 0 && `還在審核的 ${proposals} 個提案會一起刪除。`}之後想再加入，要用團體的連結。</Confirm>;
}

/** The group, which opens the list of all of them, and the menu */
const TopRow = ({group, onOpen, onPost}: {group: Group; onOpen: (what: "logout" | "leave" | "rename" | "groups") => void; onPost?: () => void}) => (
  <div className={`${TOP} justify-between`}>
    <h1 className="min-w-0 text-xl leading-tight font-black">
      <button aria-label={`${group.grp_name}，切換團體`} className="flex w-full items-center gap-2.5 text-left" type="button" onClick={() => onOpen("groups")}>
        <GroupMark mark={group.mark} photo={group.photo} />
        <span className="min-w-0 wrap-anywhere">{group.grp_name}</span>
        <ChevronDown className="size-4 shrink-0" />
      </button>
    </h1>
    <MeMenu group={group} onAsk={onOpen} onPost={onPost} />
  </div>
);

/** The site owner closed this group for a while */
function Stopped({group}: {group: Group}) {
  const {me} = useHere();
  const [open, setOpen] = useState<string>();
  const sheet = (what: string) => ({isOpen: open === what, onOpenChange: (is: boolean) => setOpen(after(what, is))});

  return (
    <div className={LONG_PAGE}>
      <header className={`${BAR} pb-2`}><TopRow group={group} onOpen={setOpen} /></header>
      <main>
        <Empty
          action={me.owner ? <Button onPress={() => go("/owner", "groups")}>去站長頁恢復</Button> : undefined}
          emoji="sleeping" text={`活動和名單都還在，恢復後就看得到。${me.owner ? "" : `有問題請聯繫${group.runs ? "站長" : "管理員"}。`}`} title="這個團體暫時停用"
        />
      </main>
      <LogoutDialog {...sheet("logout")} />
      <GroupSheet now={group} {...sheet("groups")} />
    </div>
  );
}

/** One group and its events */
export const GroupPage = ({group}: {group: Group}) => (group.stopped ? <Stopped group={group} /> : <Events group={group} />);

function Events({group}: {group: Group}) {
  const {data, me} = useHere();
  const now = useNow();
  const {all, proposals, isReady, isLoadingError} = useEvents(group.grp);
  const [look, setLook] = useState(() => looks.get(group.grp) ?? START);
  const set = (to: Partial<typeof START>) => {
    const next = {...look, ...to};
    looks.set(group.grp, next);
    setLook(next);
  };
  const [open, setOpen] = useState<"logout" | "leave" | "rename" | "groups" | "full" | "each">();
  const sheet = (what: typeof open) => ({isOpen: open === what, onOpenChange: (is: boolean) => setOpen(after(what, is))});
  const work = useWork();
  const leave = () => void work.run(async () => {
    const isHere = staying();
    await data.send("leave", {grp: group.grp}, data.groups, data.eventsOf(group.grp), data.mineOf(group.grp, me.id));
    if (isHere()) goInstead("/");
  });
  if (isLoadingError) return <Failed />;

  const live = all.filter((e) => !isOver(e, now));
  const isMine = (e: Mine) => !!e.party || e.isHost;
  const mine = proposals.filter((e) => e.isHost);
  /** What counts for the limit of one member */
  const own = [...mine.filter((e) => !e.declined), ...live.filter((e) => e.isHost)].sort((a, b) => a.start_at - b.start_at);
  const {tab} = group.mine ? look : START;
  // The month also shows what was
  const shown = look.view === "month" ? all.filter((e) => !e.canceled) : live;
  const events = (tab === "all" ? shown : [...shown.filter(isMine), ...mine].sort((a, b) => a.start_at - b.start_at || a.id - b.id)).filter((e) => (!look.isFree || (!isOver(e, now) && freeFor(e) > 0)));
  const post = () => (group.live + group.pending >= CONFIG.maxLive ? setOpen("full") : !group.runs && own.length >= group.own_max ? setOpen("each") : go(`/g/${group.grp}/new`));

  const body = () => {
    if (!isReady) return <EventsLoading />;
    if (look.view === "month") return <Suspense fallback={<EventsLoading />}><Month day={look.day ?? dayStart(now)} events={events} now={now} onPick={(day) => set({day})} /></Suspense>;
    if (events.length) return <EventList events={events} now={now} />;
    if (tab === "mine" && !live.some(isMine) && !mine.length) return <Empty action={<Button onPress={() => set({tab: "all"})}>看全部活動</Button>} emoji="hand" text="報名、候補和你開的活動，都會出現在這裡。" title="你還沒有活動" />;
    if (live.length) return <Empty action={<Button onPress={() => set({tab: "all", isFree: false})}>看全部活動</Button>} emoji="chair" text="可以點進活動排候補。" title="目前都滿了" />;

    return <Empty action={group.canPost ? <Button onPress={post}><Plus />開團</Button> : undefined} emoji="calendar" text={group.canPost ? "開一團，再分享到 LINE 群組。" : "有新活動時會出現在這裡。"} title="還沒有活動" />;
  };

  return (
    <div className={LONG_PAGE}>
      <header className={`${BAR} pb-2`}>
        <TopRow group={group} onOpen={setOpen} onPost={group.canPost ? post : undefined} />
        {group.mine && <Tabs className="mt-3" selectedKey={tab} onSelectionChange={(k) => set({tab: k as "all" | "mine"})}>
          <Tabs.ListContainer>
            <Tabs.List aria-label="活動範圍">
              <Tabs.Tab id="all">全部活動<Tabs.Indicator /></Tabs.Tab>
              <Tabs.Tab id="mine">我的<Tabs.Indicator /></Tabs.Tab>
            </Tabs.List>
          </Tabs.ListContainer>
        </Tabs>}
      </header>
      {!group.mine && <p className="mt-2 flex items-center gap-3 rounded-[22px] bg-(--pouf-panel-warning) p-3.5 pl-4.5 text-[14px] leading-5 font-bold"><span className="min-w-0 flex-1">你用站長身分進來，不是這個團體的成員</span><Button className="shrink-0" size="sm" variant="secondary" onPress={() => go("/owner", "groups")}>回站長頁</Button></p>}
      {(!isReady || all.length > 0 || (tab === "mine" && mine.length > 0)) && <Filters isFree={look.isFree} view={look.view} onFree={(isFree) => set({isFree})} onView={(view) => set({view})} />}
      <main>
        <Said error={work.error} />
        {body()}
        {look.view === "list" && live.length < all.length && <div className="pt-6 text-center"><Button variant="tertiary" onPress={() => go(`/g/${group.grp}/ended`)}>看已結束的活動</Button></div>}
      </main>
      <LogoutDialog {...sheet("logout")} />
      {group.mine && (
        <>
          <LeaveDialog events={live} group={group} now={now} proposals={mine.filter((e) => !e.declined).length} onLeave={leave} {...sheet("leave")} />
          <RenameSheet grp={group.grp} now={group.mine.name} {...sheet("rename")} />
        </>
      )}
      <Sheet footer={<Button fullWidth variant="tertiary" onPress={() => setOpen(undefined)}>知道了</Button>} title="現在不能開團" {...sheet("full")}>
        <p className="text-[15px] leading-6">這個團體已經有 {CONFIG.maxLive} 個還沒結束的活動，最多就是這樣。等有活動結束或取消，就能再開。</p>
      </Sheet>
      <Sheet footer={<Button fullWidth variant="tertiary" onPress={() => setOpen(undefined)}>知道了</Button>} title="現在不能開團" {...sheet("each")}>
        <p className="text-[15px] leading-6">每個人最多同時有 {group.own_max} 個還沒結束的活動，審核中的也算。你現在有這些：</p>
        {own.map((e) => <EventCard key={e.id} event={e} />)}
      </Sheet>
      <GroupSheet now={group} {...sheet("groups")} />
    </div>
  );
}
