import type {ReactNode} from "react";

import {ChevronLeft} from "@gravity-ui/icons";
import {AlertDialog, Button, Drawer} from "@heroui/react";
import {useEffect, useRef, useState} from "react";

export interface SheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

/** For a page where one of several sheets is open. Closing means this one alone: a save may land late, when another one is open by then. */
export const after = <T,>(what: T, is: boolean) => (now: T | undefined) => (is ? what : now === what ? undefined : now);

/** What was pressed may be gone a moment later, such as the row of somebody just removed. The focus then falls out of the sheet, and Escape no longer closes it. So the sheet takes it back. */
function useKeptFocus(isOpen: boolean) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    // A frame later: a menu or question that closes gives the focus back by itself, and goes first
    const watch = new MutationObserver(() => requestAnimationFrame(() => {
      if (document.activeElement === document.body) heading.current?.closest<HTMLElement>("[role=dialog]")?.focus({preventScroll: true});
    }));
    watch.observe(document.body, {childList: true, subtree: true});

    return () => watch.disconnect();
  }, [isOpen]);

  return heading;
}

/** Every panel that slides up from the bottom. With onSubmit it is a form. */
export function Sheet({isOpen, onOpenChange, title, isTitleHidden, children, footer, onBack, onSubmit}: SheetProps & {onBack?: () => void; title: string; /** The title is only read aloud: the text below says it already */ isTitleHidden?: boolean; children: ReactNode; footer?: ReactNode; onSubmit?: () => void}) {
  const heading = useKeptFocus(isOpen);
  const inside = (
    <>
      <Drawer.Header className={isTitleHidden ? "sr-only" : onBack && "flex-row items-center gap-2"}>{onBack && <Button isIconOnly aria-label="返回" size="sm" variant="tertiary" onPress={onBack}><ChevronLeft /></Button>}<Drawer.Heading ref={heading}>{title}</Drawer.Heading></Drawer.Header>
      <Drawer.Body className="-mx-2 flex flex-col gap-4 px-2 pt-1 pb-5 text-foreground *:shrink-0">{children}</Drawer.Body>
      {footer && <Drawer.Footer className="flex-col gap-2.5">{footer}</Drawer.Footer>}
    </>
  );

  return (
    <Drawer.Backdrop isOpen={isOpen} onOpenChange={onOpenChange}>
      <Drawer.Content placement="bottom">
        <Drawer.Dialog className="sheet">
          <Drawer.Handle />
          {onSubmit ? <form className="contents" onSubmit={(e) => {e.preventDefault(); onSubmit();}}>{inside}</form> : inside}
        </Drawer.Dialog>
      </Drawer.Content>
    </Drawer.Backdrop>
  );
}

/** For a sheet that loads something: it is only there while it is open, and until it has slid away. So every opening looks anew. */
export function While({isOpen, children}: {isOpen: boolean; children: ReactNode}) {
  const [isThere, setThere] = useState(isOpen);
  if (isOpen && !isThere) setThere(true);
  useEffect(() => {
    if (isOpen) return;
    const timer = setTimeout(() => setThere(false), 400);

    return () => clearTimeout(timer);
  }, [isOpen]);

  return isOpen || isThere ? children : null;
}

/** Asks once more. The button that does it always stands on the left: what opened this is mostly on the right, so a fast second press never lands on it. */
export function Confirm({button, isOpen, onOpenChange, title, children, yes, no = "先不要", isPlain, onYes}: {/** Nothing is lost by it */ isPlain?: boolean; button?: ReactNode; isOpen?: boolean; onOpenChange?: (open: boolean) => void; title: string; children: ReactNode; /** Without it there is nothing to decide */ yes?: string; no?: string; onYes?: () => void}) {
  const dialog = (
    <AlertDialog.Backdrop isOpen={isOpen} onOpenChange={onOpenChange}>
      <AlertDialog.Container placement="center">
        <AlertDialog.Dialog className="max-w-[340px]">
          <AlertDialog.Header><AlertDialog.Icon status="warning" /><AlertDialog.Heading className="wrap-anywhere">{title}</AlertDialog.Heading></AlertDialog.Header>
          <AlertDialog.Body className="wrap-anywhere">{children}</AlertDialog.Body>
          <AlertDialog.Footer className={yes ? "justify-between" : "justify-end"}>{yes && <Button slot="close" variant={isPlain ? "primary" : "danger"} onPress={onYes}>{yes}</Button>}<Button slot="close" variant="tertiary">{no}</Button></AlertDialog.Footer>
        </AlertDialog.Dialog>
      </AlertDialog.Container>
    </AlertDialog.Backdrop>
  );

  return button ? <AlertDialog>{button}{dialog}</AlertDialog> : dialog;
}
