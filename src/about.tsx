import type {SheetProps} from "./sheet.tsx";

import {Button} from "@heroui/react";

import {SOURCE} from "../config.ts";

import {Sheet} from "./sheet.tsx";

/** How the site works, whose work it is and what others may do with it. The license asks every copy to keep the name, see NOTICE. */
export function AboutSheet({openOutside, ...sheet}: SheetProps & {openOutside: (url: string) => void}) {
  const links = [["作者的網站", "https://since.joln.dev"], ["原始碼", SOURCE], ["授權全文", "https://www.gnu.org/licenses/agpl-3.0.html"]];

  return (
    <Sheet footer={<Button fullWidth onPress={() => openOutside(`${SOURCE}/blob/main/README.md`)}>看使用說明</Button>} title="使用說明和關於" {...sheet}>
      <p className="text-[15px] leading-6">怎麼報名、開團、收款和管理團體，使用說明裡都有圖片。它放在 GitHub 上，不用登入就能看。</p>
      <div className="flex flex-col gap-2 rounded-[22px] bg-(--pouf-panel-accent) p-4 text-[14px] leading-5.5">
        <p className="text-[15px] font-black">這次一起 © 2026 since.joln</p>
        <p>這是自由軟體，用 AGPL-3.0 授權。你可以使用、修改和散布，但要保留作者的名字，並用同一種授權公開原始碼。軟體依現況提供，不附任何擔保。</p>
        <div className="mt-1 flex flex-wrap gap-2">{links.map(([name, url]) => <Button key={name} size="sm" variant="tertiary" onPress={() => openOutside(url)}>{name}</Button>)}</div>
      </div>
    </Sheet>
  );
}
