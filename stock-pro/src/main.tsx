import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import AppErrorBoundary from "./AppErrorBoundary";
import "./styles.css";

const root = document.getElementById("root");
if (root) {
  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <AppErrorBoundary>
        <App />
      </AppErrorBoundary>
    </React.StrictMode>
  );
}

// Stock Pro notifications use a worker scoped to this app's path.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  void navigator.serviceWorker.register(import.meta.env.BASE_URL + "sw.js")
    .catch(error => console.warn("Stock notifications:", error));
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
