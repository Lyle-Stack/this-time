import {I18nProvider} from "@heroui/react";
import {createRoot} from "react-dom/client";

import "./app.css";
import {App} from "./app.tsx";
import {Safe} from "./parts.tsx";

// A number counts once its field is left, and an iPhone does not leave a field for a button
addEventListener("click", (e) => {
  const field = document.activeElement?.closest(".number-field");
  if (field && !field.contains(e.target as Node)) (document.activeElement as HTMLElement).blur();
}, true);

createRoot(document.getElementById("root")!).render(<I18nProvider locale="zh-TW"><Safe><App /></Safe></I18nProvider>);
