/* ============================================================
   Enregistrement du Service Worker — SOPHAL APEX PWA
   ============================================================ */

// Le service worker généré s'active tout seul, mais la page ouverte garde l'ancien code
// tant qu'elle n'est pas rechargée. Dès que la nouvelle version prend la main :
// rechargement immédiat si rien n'a été saisi, sinon on demande pour ne pas perdre la saisie.
const CHECK_EVERY_MS = 5 * 60 * 1000;

export function registerSW() {
  if (!("serviceWorker" in navigator)) {
    console.warn("[PWA] Service Workers non supportés par ce navigateur.");
    return;
  }
  const sw = navigator.serviceWorker;
  let hadController = Boolean(sw.controller), touched = false, reloading = false;
  const markTouched = () => { touched = true; };
  window.addEventListener("input", markTouched, true);
  window.addEventListener("change", markTouched, true);

  sw.addEventListener("controllerchange", () => {
    // Toute première installation : la page est déjà à jour.
    if (!hadController) { hadController = true; return; }
    if (reloading) return;
    if (touched && !confirm("Une nouvelle version de l'application est disponible. Recharger maintenant ?")) return;
    reloading = true;
    window.location.reload();
  });

  window.addEventListener("load", () => {
    sw.register("/sw.js", { scope: "/" })
      .then(registration => {
        // Application laissée ouverte : on cherche une mise à jour au retour sur la page.
        let last = Date.now();
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState !== "visible" || Date.now() - last < CHECK_EVERY_MS) return;
          last = Date.now();
          registration.update().catch(() => {});
        });
      })
      .catch(error => {
        console.error("[PWA] Erreur d'enregistrement du Service Worker :", error);
      });
  });
}

export function unregisterSW() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.ready.then(registration => {
      registration.unregister().then(success => {
        console.log("[PWA] Service Worker désenregistré :", success);
      });
    });
  }
}