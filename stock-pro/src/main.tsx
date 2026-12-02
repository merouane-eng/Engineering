import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import EngineeringEquipment from "./EngineeringEquipment";
import EngineeringStockShell from "./EngineeringStockShell";
import AppErrorBoundary from "./AppErrorBoundary";
import { supportsStockProTest } from "../../client/src/stockProAvailability.js";
import { isSupabaseConfigured } from "./lib/supabase";
import "./styles.css";
import "./engineeringStockShell.css";

const params = new URLSearchParams(window.location.search);
const equipmentView = params.has("equipment") || params.get("view") === "equipment";
const root = document.getElementById("root");
if (root) {
  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <AppErrorBoundary>
        {supportsStockProTest(window.location.hostname) ? (isSupabaseConfigured ? <App /> : (equipmentView ? <EngineeringEquipment /> : <EngineeringStockShell />)) :
          <main><p>Gestion Stock Pro est disponible sur Engineering TEST.</p><a href="/">Retour à Engineering</a></main>}
      </AppErrorBoundary>
    </React.StrictMode>
  );
}

if ("serviceWorker" in navigator && import.meta.env.PROD && isSupabaseConfigured) {
  const registerStockWorker = () => navigator.serviceWorker.register(import.meta.env.BASE_URL + "sw.js")
    .catch(error => console.warn("Stock notifications:", error));
  if (document.readyState === "complete") void registerStockWorker();
  else window.addEventListener("load", () => { void registerStockWorker(); }, {once: true});
}

// Keep the installed Android PWA in portrait whenever the browser supports
// the Screen Orientation API. Some browsers require a user gesture before lock().
if (typeof window !== "undefined" && "orientation" in screen) {
  const orientation = screen.orientation as ScreenOrientation & {
    lock?: (value: "portrait-primary") => Promise<void>;
  };
  const lockPortrait = async () => {
    const isInstalledApp =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;

    if (!isInstalledApp || !orientation.lock) return;

    try {
      await orientation.lock("portrait-primary");
    } catch (error) {
      // Retry on the next user interaction; browser/platform policy may block
      // an automatic lock during initial page load.
      console.info("Portrait orientation lock will retry after user interaction.", error);
    }
  };

  window.addEventListener("load", () => { void lockPortrait(); });
  window.addEventListener("pageshow", () => { void lockPortrait(); });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void lockPortrait();
  });
  document.addEventListener("pointerdown", () => { void lockPortrait(); }, { passive: true });
  document.addEventListener("touchstart", () => { void lockPortrait(); }, { passive: true });
}
