import type {Member} from "./data.ts";

import {Radio, RadioGroup} from "@heroui/react";

import {CONFIG} from "../config.ts";

import {Find, Paged, useFind} from "./find.tsx";
import {ROLE} from "./groups.tsx";
import {Person} from "./parts.tsx";

const RANK = {admin: 0, helper: 1, member: 2};
/** The admin first, then the helpers, then everybody by the day they came */
export const byRank = (members: Member[]) => [...members].sort((a, b) => RANK[a.role] - RANK[b.role] || a.joined - b.joined);

/** One person out of the list, for handing something over */
export function Choose({label, people, value, onChange}: {label: string; people: Member[]; value?: Member; onChange: (m: Member) => void}) {
  const find = useFind();
  const list = people.filter((m) => find.has(m.name, m.line));

  return (
    <>
      {people.length > CONFIG.searchFrom && <Find by="稱呼或 LINE 名稱" find={find} />}
      {list.length === 0 && <p className="py-3 text-center text-[15px] text-muted">{people.length ? "找不到這個人" : "團體裡還沒有其他人"}</p>}
      <Paged key={find.word} items={list}>{(part) => (
        <RadioGroup aria-label={label} className="flex flex-col gap-3" value={value ? String(value.id) : null} onChange={(id) => onChange(people.find((m) => String(m.id) === id)!)}>
          {part.map((m) => (
            <Radio key={m.id} className="m-0 w-full rounded-[22px] bg-(--pouf-control) p-3.5 pb-4.5 shadow-(--pouf-row)" value={String(m.id)}>
              <Radio.Content className="w-full items-center gap-3"><Radio.Control><Radio.Indicator /></Radio.Control><span className="min-w-0 font-[500]"><Person chip={m.role === "member" ? undefined : ROLE[m.role]} line={m.line} name={m.name} picture={m.picture} /></span></Radio.Content>
            </Radio>
          ))}
        </RadioGroup>
      )}</Paged>
    </>
  );
}
