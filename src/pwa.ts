// The installable web app: service worker, updates and the install prompt.
// Only the web build (`npm run build:web`) uses this, never the desktop app.

import { create } from "zustand";
import { toast } from "@/store/ui";

export const isWebApp = import.meta.env.MODE === "web";

interface InstallEvent extends Event {
  prompt: () => Promise<unknown>;
}

/** Android and desktop Chrome hand over a prompt to show later. iOS never does. */
export const useInstall = create<{ event: InstallEvent | null }>(() => ({ event: null }));

export const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export async function promptInstall() {
  const { event } = useInstall.getState();
  useInstall.setState({ event: null }); // a prompt can only be used once
  await event?.prompt();
}

function offerUpdate(worker: ServiceWorker) {
  toast({
    title: "A new version of STUDIÉ is ready",
    duration: 60_000,
    action: {
      label: "Update",
      onClick: () => {
        navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
        worker.postMessage("skip-waiting");
      },
    },
  });
}

export function startWebApp() {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    useInstall.setState({ event: e as InstallEvent });
  });
  window.addEventListener("appinstalled", () => useInstall.setState({ event: null }));
  if (!isWebApp || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker
    .register("./sw.js")
    .then((reg) => {
      if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const next = reg.installing;
        next?.addEventListener("statechange", () => {
          if (next.state === "installed" && navigator.serviceWorker.controller) offerUpdate(next);
        });
      });
      // Installed apps can stay open for days, so look again when they come back.
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") reg.update().catch(() => undefined);
      });
    })
    .catch((e) => console.error("[studie] offline support failed to start", e));
}
