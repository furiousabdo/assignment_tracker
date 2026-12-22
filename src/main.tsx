import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@/styles/index.css";
import { App } from "./App";
import { WindowFrame } from "@/features/WindowFrame";
import { isTauri } from "@/data/driver";
import { installBackButton } from "@/lib/back";
import { trackViewport } from "@/lib/phone";
import { startWebApp } from "@/pwa";

if (!isTauri()) {
  trackViewport();
  installBackButton();
  startWebApp();
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
    <WindowFrame />
  </StrictMode>,
);
