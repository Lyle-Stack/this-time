import type {Line} from "./line.ts";

import {Button} from "@heroui/react";
import {useEffect, useState} from "react";

import {AboutSheet} from "./about.tsx";
import {Inside} from "./inside.tsx";
import {Invited} from "./join.tsx";
import {openLine} from "./line.ts";
import {Emoji, Failed, Loading, Middle} from "./parts.tsx";
import {pageOf, usePath} from "./route.ts";
import {forget, signIn, signOut} from "./session.ts";
import {Visitor} from "./visitor.tsx";

type State = {at: "loading" | "failed"} | {at: "login" | "in"; line: Line};

const open = async (): Promise<State> => {
  const line = await openLine();

  return {at: (await signIn(line)) ? "in" : "login", line};
};

function Welcome({onLogin, openOutside}: {onLogin: () => void; openOutside: (url: string) => void}) {
  const [isAbout, setAbout] = useState(false);

  return (
    <Middle>
      <Emoji className="size-24" name="calendar" />
      <h1 className="mt-5 text-[26px] font-black">這次一起</h1>
      <p className="mt-1.5 max-w-72 text-[15px] text-balance text-muted">一起報名活動、看名單和排候補。</p>
      <Button fullWidth className="mt-8 max-w-80" size="lg" onPress={onLogin}>用 LINE 登入</Button>
      <p className="mt-3 text-[13.5px] text-muted">會取得你的 LINE 名稱和照片</p>
      <Button className="mt-6" size="sm" variant="ghost" onPress={() => setAbout(true)}>關於和授權</Button>
      <AboutSheet isOpen={isAbout} openOutside={openOutside} onOpenChange={setAbout} />
    </Middle>
  );
}

export function App() {
  const [state, setState] = useState<State>({at: "loading"});
  // LINE may still change the address before it has started
  const page = pageOf(usePath());
  const fail = (e: unknown) => {
    console.error(e);
    setState({at: "failed"});
  };
  useEffect(() => void open().then(setState, fail), []);

  if (state.at === "loading") return <Loading />;
  if (!("line" in state)) return <Failed />;
  const {line} = state;
  const leave = () => setState({at: "login", line});
  if (state.at === "in") return <Inside line={line} onExpired={() => {forget(); leave();}} onSignOut={() => void signOut(line).then(leave, fail)} />;

  if (page.at === "join") return <Invited key={page.code} code={page.code} onLogin={line.login} />;

  return page.at === "event" ? <Visitor key={page.code} code={page.code} onLogin={line} /> : <Welcome openOutside={line.openOutside} onLogin={line.login} />;
}
