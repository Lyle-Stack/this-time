import type {SheetProps} from "./sheet.tsx";

import {Button} from "@heroui/react";

import {SOURCE} from "../config.ts";

import {Sheet} from "./sheet.tsx";

/** Whose work this is and what others may do with it. The license asks every copy to keep this, see NOTICE. */
export const AboutSheet = ({openOutside, ...sheet}: SheetProps & {openOutside: (url: string) => void}) => (
  <Sheet
    footer={
      <>
        <Button fullWidth onPress={() => openOutside(SOURCE)}>看原始碼</Button>
        <Button fullWidth variant="tertiary" onPress={() => openOutside("https://www.gnu.org/licenses/agpl-3.0.html")}>看授權全文</Button>
      </>
    }
    title="關於和授權"
    {...sheet}
  >
    <p className="text-[16px] font-black">這次一起 © 2026 Lyle-Stack</p>
    <p className="text-[15px] leading-6">這是自由軟體，用 AGPL-3.0 授權。你可以使用、修改和散布，但要保留作者的名字，並用同一種授權公開原始碼。</p>
    <p className="text-[15px] leading-6 text-muted">軟體依現況提供，不附任何擔保。</p>
  </Sheet>
);
