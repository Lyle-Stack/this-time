import type {ReactNode} from "react";

import {Button, SearchField, Spinner} from "@heroui/react";
import {useEffect, useState} from "react";

import {CONFIG} from "../config.ts";

/** Looks only after the typing has stopped for a while; Enter looks at once, and an empty field shows everything at once */
export function useFind() {
  const [text, setText] = useState("");
  const [asked, setAsked] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setAsked(text), text.trim() ? CONFIG.searchWait : 0);

    return () => clearTimeout(timer);
  }, [text]);

  const word = asked.trim().toLowerCase();

  return {text, setText, word, isWaiting: text.trim().toLowerCase() !== word, now: () => setAsked(text), has: (...parts: string[]) => !word || parts.join(" ").toLowerCase().includes(word)};
}

export function Find({by, find}: {by: string; find: ReturnType<typeof useFind>}) {
  return (
    <div>
      <SearchField fullWidth aria-label={`找${by}`} value={find.text} onChange={find.setText} onSubmit={find.now}>
        <SearchField.Group><SearchField.SearchIcon /><SearchField.Input placeholder={`找${by}`} /><SearchField.ClearButton /></SearchField.Group>
      </SearchField>
      <p className="mt-2 flex items-center gap-2 px-1 text-[14px] text-muted empty:hidden" role="status">{find.isWaiting && <><Spinner size="sm" />搜尋中</>}</p>
    </div>
  );
}

/** The first part of a long list, and a button for the next part. Give it a key that changes with the search. */
export function Paged<T>({items, children}: {items: T[]; children: (part: T[]) => ReactNode}) {
  const [shown, setShown] = useState<number>(CONFIG.pageSize);
  const next = Math.min(CONFIG.pageSize, items.length - shown);

  return (
    <>
      {children(items.slice(0, shown))}
      {next > 0 && <div className="flex flex-col items-center gap-2 pt-3"><Button variant="tertiary" onPress={() => setShown((n) => n + CONFIG.pageSize)}>再看 {next} 個</Button><span className="text-[13.5px] text-muted">{shown}/{items.length}</span></div>}
    </>
  );
}
