import type {Application, Data, Group, MeRow} from "./data.ts";
import type {Line} from "./line.ts";
import type {Page} from "./route.ts";
import type {ComponentType} from "react";

import {useLiveQuery} from "@tanstack/react-db";
import {createContext, lazy, Suspense, useContext, useEffect, useLayoutEffect, useState} from "react";

import {goneAt} from "../days.ts";

import {asMember, asVisit, createData, useAt, useKept} from "./data.ts";
import {EventPage} from "./event.tsx";
import {Ended} from "./events.tsx";
import {GroupPage, Root} from "./home.tsx";
import {Invited} from "./join.tsx";
import {Failed, FORM_TITLE, Loading, Opening, Safe} from "./parts.tsx";
import {goInstead, pageOf, usePath} from "./route.ts";
import {Visitor} from "./visitor.tsx";

/** A page that few people open. It loads when it is needed, or before: then it is there at once, while lazy() alone shows what stands in for it for 300 ms, loaded or not. */
function later<P extends object>(get: () => Promise<ComponentType<P>>) {
  let ready: ComponentType<P> | undefined;
  const load = async () => {
    ready = await get();

    return {default: ready};
  };
  const Lazy = lazy(load);
  function Later(props: P) {
    const [Page] = useState<ComponentType<P>>(() => ready ?? Lazy);

    return <Page {...props} />;
  }

  return Object.assign(Later, {load});
}
const Create = later(() => import("./create.tsx").then((m) => m.Create));
const Manage = later(() => import("./manage.tsx").then((m) => m.Manage));
const Owner = later(() => import("./owner.tsx").then((m) => m.Owner));

/** What stands there until a page has come */
function Coming({page}: {page: Page}) {
  switch (page.at) {
    case "owner": return <Opening hasTabs back="/" title="站長" />;
    case "manage": return <Opening hasTabs back={`/g/${page.grp}`} title="管理團體" />;
    case "new": return <Opening back={`/g/${page.grp}`} title={FORM_TITLE.new} />;
    case "edit": case "again": return <Opening back={`/g/${page.grp}/e/${page.code}`} title={FORM_TITLE[page.at]} />;
    case "event": return <Opening back={`/g/${page.grp}`} />;
    default: return <Loading />;
  }
}

interface Here {
  line: Line;
  data: Data;
  me: MeRow;
  /** The ones this person is in */
  groups: Group[];
  /** The new group this person asked for, waiting or declined */
  application?: Application;
  onSignOut: () => void;
}
const Context = createContext<Here | null>(null);
/** Who is signed in and what is theirs; only for pages below Inside */
export const useHere = () => useContext(Context)!;

/** Shows another page without a step back to this one */
function Instead({to}: {to: string}) {
  // Before anything is drawn, so that nobody sees a page that is not there
  useLayoutEffect(() => goInstead(to), [to]);

  return null;
}

/** A page of one group */
function InGroup({group, page}: {group: Group; page: Extract<Page, {grp: number}>}) {
  const home = `/g/${group.grp}`;
  // The page of the group says that it is stopped
  if (group.stopped && page.at !== "group") return <Instead to={home} />;

  switch (page.at) {
    case "group": return <GroupPage key={group.grp} group={group} />;
    case "manage": return group.runs ? <Manage key={group.grp} group={group} /> : <Instead to={home} />;
    case "ended": return <Ended key={group.grp} group={group} />;
    case "event": return <EventPage key={page.code} code={page.code} group={group} />;
    // Whoever may not do it hears that from the server; the way here is only shown to those who may
    case "new": return group.canPost ? <Create key={group.grp} group={group} mode="new" /> : <Instead to={home} />;
    default: return page.at === "again" && !(group.runs && group.canPost) ? <Instead to={`${home}/e/${page.code}`} /> : <Create key={`${page.at} ${page.code}`} code={page.code} group={group} mode={page.at} />;
  }
}

/** The site owner may look into every group that is not stopped */
function Visit({page}: {page: Extract<Page, {grp: number}>}) {
  const {data} = useHere();
  const {data: rows, isReady, isLoadingError} = useLiveQuery({query: (q) => q.from({row: data.owned})});
  const [group] = useKept(rows.filter((g) => g.id === page.grp).map(asVisit), (g) => g.grp);
  if (isLoadingError) return <Failed />;
  if (!isReady) return <Coming page={page} />;

  return group && !group.stopped ? <InGroup group={group} page={page} /> : <Instead to="/owner" />;
}

/** Every page for someone who is signed in */
export function Inside({line, onExpired, onSignOut}: {line: Line; onExpired: () => void; onSignOut: () => void}) {
  const [data] = useState(() => createData(onExpired));
  const path = usePath();
  const page = pageOf(path);
  const me = useLiveQuery({query: (q) => q.from({row: data.me})});
  const groups = useLiveQuery({query: (q) => q.from({row: data.groups}).orderBy(({row}) => row.id)});
  const applications = useLiveQuery({query: (q) => q.from({row: data.applications})});
  const isOwner = !!me.data[0]?.owner;
  const mine = useKept(groups.data.map((g) => asMember(g, isOwner)), (g) => g.grp);
  const application = useAt((now) => applications.data.find((a) => !a.declined || goneAt(a.declined) > now));
  const all = [me, groups, applications];
  const isUnknown = me.isReady && !me.data[0];
  // Once the first page stands there, the ones this person may open next come without a wait
  const [posts, runs] = [mine.some((g) => g.canPost), mine.some((g) => g.runs)];
  useEffect(() => {
    const soon = setTimeout(() => {
      // Without a network the page asks again when it is opened
      for (const page of [posts && Create, runs && Manage, isOwner && Owner]) if (page) page.load().catch(() => {});
    }, 1500);

    return () => clearTimeout(soon);
  }, [posts, runs, isOwner]);
  // The database knows nobody like this any more
  useEffect(() => {if (isUnknown) onExpired();}, [isUnknown]);

  if (all.some((q) => q.isLoadingError)) return <Failed />;
  if (isUnknown || !all.every((q) => q.isReady)) return <Loading />;
  const here = {line, data, me: me.data[0], groups: mine, application, onSignOut};

  const show = () => {
    if (page.at === "join") return <Invited key={page.code} code={page.code} />;
    if (page.at === "owner") return here.me.owner ? <Owner /> : <Instead to="/" />;
    if (page.at === "root") return here.groups.length === 1 ? <Instead to={`/g/${here.groups[0].grp}`} /> : <Root />;
    const group = here.groups.find((g) => g.grp === page.grp);
    if (group) return <InGroup group={group} page={page} />;
    if (here.me.owner) return <Visit page={page} />;

    // Not in it, or not any more
    return page.at === "event" ? <Visitor key={page.code} code={page.code} /> : <Instead to={"code" in page ? `/g/${page.grp}/e/${page.code}` : "/"} />;
  };

  return <Context value={here}><Safe path={path}><Suspense fallback={<Coming page={page} />}>{show()}</Suspense></Safe></Context>;
}
