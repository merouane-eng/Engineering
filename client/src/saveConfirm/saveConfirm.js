// Confirmation visuelle + sonore après chaque enregistrement réussi (PC et mobile).
// Branchée une seule fois sur window.fetch : tous les modules en profitent sans modification.
import { confirmationKind, requestPath } from "./saveConfirmModel.js";
import { playNotificationSound, unlockAudio } from "../notifications/sounds.js";
import "./saveConfirm.css";

const TEXT = {
  fr: { save: "Enregistré", delete: "Supprimé" },
  en: { save: "Saved", delete: "Deleted" }
};
const lang = () => { try { return localStorage.getItem("engineering_language") === "en" ? "en" : "fr"; } catch { return "fr"; } };

let node = null, hideTimer = null, lastShown = 0;

function ensureNode() {
  if (node && document.body.contains(node)) return node;
  node = document.createElement("div");
  node.className = "apx-saveOk";
  node.setAttribute("role", "status");
  node.setAttribute("aria-live", "polite");
  node.innerHTML = '<div class="apx-saveOk-card"><svg class="apx-saveOk-icon" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-16"/></svg><strong class="apx-saveOk-title">OK</strong><span class="apx-saveOk-text"></span></div>';
  document.body.appendChild(node);
  return node;
}

export function showSaveConfirmation(kind = "save") {
  if (typeof document === "undefined") return;
  const now = Date.now();
  // Un même enregistrement peut faire plusieurs requêtes (WO + pièces, import par lots) : un seul signal.
  if (now - lastShown < 1200) return;
  lastShown = now;
  const el = ensureNode();
  el.dataset.kind = kind;
  el.querySelector(".apx-saveOk-text").textContent = (TEXT[lang()] || TEXT.fr)[kind] || TEXT.fr.save;
  el.classList.remove("show");
  void el.offsetWidth; // relance l'animation
  el.classList.add("show");
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => el.classList.remove("show"), 1300);
  try { playNotificationSound(kind === "delete" ? "deleted" : "saved"); } catch { /* son indisponible */ }
  try { navigator.vibrate?.(40); } catch { /* pas de vibreur */ }
}

export function installSaveConfirmation() {
  if (typeof window === "undefined" || window.__apxSaveConfirm || typeof window.fetch !== "function") return;
  window.__apxSaveConfirm = true;
  // Mobile (iOS surtout) : le son n'est autorisé qu'après un geste de l'utilisateur.
  const unlock = () => unlockAudio();
  ["pointerdown", "touchstart", "keydown"].forEach(type => window.addEventListener(type, unlock, { capture: true, passive: true }));
  const original = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const response = await original(input, init);
    try {
      if (response.ok) {
        const method = init?.method || (typeof input === "object" && input?.method) || "GET";
        const kind = confirmationKind(method, requestPath(input), init?.body);
        if (kind) showSaveConfirmation(kind);
      }
    } catch { /* la confirmation ne doit jamais casser une requête */ }
    return response;
  };
}
