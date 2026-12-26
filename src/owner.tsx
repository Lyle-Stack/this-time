import type {Asked, Member, Owned} from "./data.ts";
import type {SheetProps} from "./sheet.tsx";

import {Ellipsis} from "@gravity-ui/icons";
import {Button, Dropdown, Label, Spinner, Tabs} from "@heroui/react";
import {useLiveQuery} from "@tanstack/react-db";
import {useEffect, useState} from "react";

import {CONFIG} from "../config.ts";
import {goneAt, timeText} from "../days.ts";

import {byRank, Choose} from "./choose.tsx";
import {useFresh, useNow, useWork} from "./data.ts";
import {Find, Paged, useFind} from "./find.tsx";
import {useHere} from "./inside.tsx";
import {Again, Decide} from "./manage.tsx";
import {Back, BAR, CARD, CARDS, Empty, Failed, GroupMark, HEAD, Loading, PAGE, Person, Said, StateChip, TOP} from "./parts.tsx";
import {go, goBack, told} from "./route.ts";
import {after, Confirm, Sheet, While} from "./sheet.tsx";

type Act = "admin" | "stop" | "go";

function AdminSheet({group: g, onDone, ...sheet}: SheetProps & {group: Owned; onDone: (m: Member) => void}) {
  const {data} = useHere();
  const list = data.membersOf(g.id);
  const {data: members, isReady, isLoadingError} = useLiveQuery({query: (q) => q.from({row: list})});
  const [picked, setPicked] = useState<Member>();
  useFresh(list);
  const done = () => {
    sheet.onOpenChange(false);
    onDone(picked!);
    setPicked(undefined);
  };

  return (
    <Sheet footer={<Confirm button={<Button fullWidth isDisabled={!picked}>更換</Button>} title={`要把「${g.grp_name}」的管理員換成「${picked?.name}」嗎？`} yes="更換" onYes={done}>「{g.admin_name}」會變成一般成員。</Confirm>} title="更換管理員" {...sheet}>
      <p className="text-[15px] leading-6 wrap-anywhere">「{g.grp_name}」現在的管理員是 <b className="font-black">{g.admin_name}</b>。要換成誰？</p>
      {isLoadingError ? <Said error="現在連不上，請等一下再打開。" /> : isReady ? <Choose label="新的管理員" people={byRank(members).filter((m) => m.role !== "admin")} value={picked} onChange={setPicked} /> : <Spinner aria-label="載入中" className="mx-auto my-6" />}
    </Sheet>
  );
}

/** For the person who runs this site: who gets a group, and which groups there are */
export function Owner() {
  const {data} = useHere();
  const asked = useLiveQuery({query: (q) => q.from({row: data.asked}).orderBy(({row}) => row.sent)});
  const owned = useLiveQuery({query: (q) => q.from({row: data.owned}).orderBy(({row}) => row.id, "desc")});
  const [tab, setTab] = useState<"apply" | "groups">(() => (told() === "groups" ? "groups" : "apply"));
  const [said, setSaid] = useState<string>();
  const find = useFind();
  const work = useWork();
  const now = useNow();
  const [doing, setDoing] = useState<{act: Act; group: Owned}>();
  const [open, setOpen] = useState<Act>();
  useFresh(data.asked, data.owned);
  // What was done, or went wrong, is told at the top
  useEffect(() => {if (said || work.error) scrollTo({top: 0, behavior: "smooth"});}, [said, work.error]);

  if (asked.isLoadingError || owned.isLoadingError) return <Failed />;
  const isReady = asked.isReady && owned.isReady;
  const isFull = owned.data.length >= CONFIG.maxGroups;
  const waiting = asked.data.filter((a) => !a.declined);
  const declined = asked.data.filter((a) => a.declined && goneAt(a.declined) > now);
  const found = {apply: waiting.filter((a) => find.has(a.name, a.by.line)), groups: owned.data.filter((g) => find.has(g.grp_name, g.admin_name, g.admin_line))};
  const total = {apply: waiting.length, groups: owned.data.length}[tab];
  const act = (path: string, body: object, words: string, ...touched: Parameters<typeof data.send>[2][]) => void work.run(async () => {
    setSaid(undefined);
    await data.send(path, body, data.owned, data.groups, ...touched);
    setSaid(words);
  });
  const decide = (a: Asked, yes: boolean) => act("decide", {id: a.id, yes}, yes ? `「${a.name}」開好了，管理員是 ${a.by.line}` : `已婉拒「${a.name}」`, data.asked, data.applications);
  const ask = (what: Act, group: Owned) => {
    setDoing({act: what, group});
    setOpen(what);
  };
  const dialog = (what: Act) => ({isOpen: open === what, onOpenChange: (is: boolean) => setOpen(after(what, is))});
  const group = doing?.group;

  return (
    <div className={`${PAGE} flex flex-col`}>
      <header className={`${BAR} pb-2`}>
        <div className={TOP}><Back onPress={() => goBack("/")} /><h1 className="text-xl font-black">站長</h1></div>
        <Tabs className="mt-3" selectedKey={tab} onSelectionChange={(k) => {setTab(k as typeof tab); setSaid(undefined); work.clear(); find.setText("");}}>
          <Tabs.ListContainer><Tabs.List aria-label="站長">
            <Tabs.Tab id="apply">新團體申請 {waiting.length || ""}<Tabs.Indicator /></Tabs.Tab>
            <Tabs.Tab id="groups">團體 {owned.isReady ? owned.data.length : ""}<Tabs.Indicator /></Tabs.Tab>
          </Tabs.List></Tabs.ListContainer>
        </Tabs>
      </header>
      {!isReady ? <Loading /> : (
        <main className="flex flex-1 flex-col gap-4 pt-3 pb-[calc(2rem+var(--safe-b))]">
          <Said error={work.error}>{said}</Said>
          {isFull && <p className="rounded-[22px] bg-(--pouf-panel-warning) p-4 text-[14.5px] leading-[21px]"><b className="block text-[15px] font-black">已經有 {CONFIG.maxGroups} 個團體，不能再核准</b>停用的也算。這個上限只能在設定檔改。</p>}
          {total > CONFIG.searchFrom && <Find by={tab === "groups" ? "團體或管理員" : "團體或申請的人"} find={find} />}
          {total > 0 && found[tab].length === 0 && <p className={`${CARD} text-center text-[15px] text-muted`}>找不到這個團體</p>}
          {tab === "apply" && waiting.length === 0 && <Empty emoji="sparkles" text="有人申請開新團體時，會出現在這裡。" title="都處理完了" />}
          {tab === "apply" && (
            <Paged key={find.word} items={found.apply}>{(part) => (
              <ul className={`${CARDS} empty:hidden`}>{part.map((a) => (
                <li key={a.id} className={`${CARD} flex flex-col`}>
                  <h2 className="text-[18px] leading-snug font-black wrap-anywhere">{a.name}</h2>
                  <dl className="mt-2.5 flex flex-col gap-2.5 text-[15px] leading-[22px]">{[["這個團體做什麼", a.why], ["和你怎麼認識", a.who]].map(([k, v]) => <div key={k}><dt className="text-[13.5px] leading-5 text-muted">{k}</dt><dd className="font-[500] wrap-anywhere">{v}</dd></div>)}</dl>
                  <div className="mt-3.5"><Person {...a.by} /></div>
                  <p className="mt-2 text-[13.5px] text-muted">{timeText(a.sent)}</p>
                  <div className="mt-auto"><Decide isBusy={work.isBusy} isFull={isFull} who={a.name} onDecide={(yes) => decide(a, yes)} /></div>
                </li>
              ))}</ul>
            )}</Paged>
          )}
          {tab === "apply" && declined.length > 0 && (
            <section>
              <h2 className={HEAD}>已婉拒 {declined.length}</h2>
              <ul className={CARDS}>{declined.map((a) => (
                <Again key={a.id} declined={a.declined!} isOff={isFull || work.isBusy} onYes={() => decide(a, true)}>
                  <h3 className="text-[16px] leading-snug font-black wrap-anywhere">{a.name}</h3>
                  <Person {...a.by} />
                </Again>
              ))}</ul>
            </section>
          )}
          {tab === "groups" && (
            <>
              <p className="px-1 text-[14px] leading-5 text-muted">進入團體後，可以做管理員能做的所有事。全部最多 {CONFIG.maxGroups} 個團體，停用的也算。</p>
              <Paged key={find.word} items={found.groups}>{(part) => (
                <ul className={`${CARDS} empty:hidden`}>{part.map((g) => (
                  <li key={g.id} className={CARD}>
                    <div className="flex items-center gap-3">
                      <GroupMark mark={g.mark} photo={g.photo} />
                      <div className="min-w-0 flex-1"><p className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="text-[16px] leading-tight font-black wrap-anywhere">{g.grp_name}</b>{g.stopped && <StateChip tone="orange">已停用</StateChip>}</p><p className="mt-0.5 text-[13.5px] text-muted">{g.members} 位成員{g.live > 0 && `・${g.live} 個活動`}</p></div>
                      <Dropdown>
                        <Button isIconOnly aria-label={`${g.grp_name}的其他動作`} isDisabled={work.isBusy} size="sm" variant="ghost"><Ellipsis /></Button>
                        <Dropdown.Popover className="min-w-48" placement="bottom end">
                          <Dropdown.Menu aria-label={`${g.grp_name}的其他動作`} onAction={(k) => ask(k as Act, g)}>
                            <Dropdown.Item id="admin" textValue="更換管理員"><Label>更換管理員</Label></Dropdown.Item>
                            {g.stopped ? <Dropdown.Item key="go" id="go" textValue="恢復團體"><Label>恢復團體</Label></Dropdown.Item> : <Dropdown.Item key="stop" id="stop" textValue="停用團體" variant="danger"><Label>停用團體</Label></Dropdown.Item>}
                          </Dropdown.Menu>
                        </Dropdown.Popover>
                      </Dropdown>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-3 border-t-2 border-(--pouf-quiet-fill) pt-3"><Person chip="管理員" line={g.admin_line} name={g.admin_name} picture={g.admin_picture} />{!g.stopped && <Button className="shrink-0" size="sm" variant="secondary" onPress={() => go(`/g/${g.id}`)}>進入</Button>}</div>
                  </li>
                ))}</ul>
              )}</Paged>
            </>
          )}
        </main>
      )}
      {group && (
        <>
          <While isOpen={open === "admin"}><AdminSheet group={group} onDone={(m) => act("handover", {grp: group.id, member: m.id, replace: true, from: group.admin_name}, `「${group.grp_name}」的管理員現在是「${m.name}」`, data.membersOf(group.id))} {...dialog("admin")} /></While>
          <Confirm title={`要停用「${group.grp_name}」嗎？`} yes="停用" onYes={() => act("stop", {grp: group.id, on: true}, `「${group.grp_name}」停用了`)} {...dialog("stop")}>{group.members} 位成員都會看不到活動，也不能報名，包括管理員。資料會留著，隨時可以恢復。</Confirm>
          <Confirm isPlain title={`要恢復「${group.grp_name}」嗎？`} yes="恢復" onYes={() => act("stop", {grp: group.id, on: false}, `「${group.grp_name}」恢復了`)} {...dialog("go")}>成員馬上就能再看到活動和報名。</Confirm>
        </>
      )}
    </div>
  );
}
