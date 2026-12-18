// Signal de confirmation après chaque enregistrement réussi (PC et mobile) :
// carte propre au module (icône, couleur, titre) + son spécial du module.
// Branché une seule fois sur window.fetch : tous les modules en profitent sans modification.
import { describeConfirmation, requestPath } from "./saveConfirmModel.js";
import { playNotificationSound, unlockAudio } from "../notifications/sounds.js";
import "./saveConfirm.css";

const lang = () => { try { return localStorage.getItem("engineering_language") === "en" ? "en" : "fr"; } catch { return "fr"; } };

// Icônes (tracés lucide).
const ICONS = {
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-4"/>',
  factory: '<path d="M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M17 18h1M12 18h1M7 18h1"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  gauge: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
  package: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>',
  sliders: '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4"/>',
  sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 3v4M21 5h-4"/>',
  sheet: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M8 13h2M14 13h2M8 17h2M14 17h2"/>',
  check: '<circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/>',
  trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6"/>'
};
const svg = (name, cls) => '<svg class="' + cls + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.check) + "</svg>";

let node = null, hideTimer = null, lastShown = 0;
const DURATION = 1900;

function ensureNode() {
  if (node && document.body.contains(node)) return node;
  node = document.createElement("div");
  node.className = "apx-saveSig";
  node.setAttribute("role", "status");
  node.setAttribute("aria-live", "polite");
  node.innerHTML = '<div class="apx-saveSig-card"><div class="apx-saveSig-badge"><span class="apx-saveSig-ring"></span><span class="apx-saveSig-icon"></span><span class="apx-saveSig-tick"></span></div><div class="apx-saveSig-module"></div><div class="apx-saveSig-title"></div><div class="apx-saveSig-bar"><span></span></div></div>';
  node.addEventListener("click", () => node.classList.remove("show"));
  document.body.appendChild(node);
  return node;
}

export function showSaveConfirmation(info) {
  if (typeof document === "undefined" || !info) return;
  const now = Date.now();
  // Un même enregistrement peut faire plusieurs requêtes (WO + pièces, import par lots) : un seul signal.
  if (now - lastShown < 1200) return;
  lastShown = now;
  const el = ensureNode();
  el.dataset.kind = info.kind;
  el.dataset.module = info.module;
  el.style.setProperty("--sig-c1", info.kind === "delete" ? "#f08a8a" : info.c1);
  el.style.setProperty("--sig-c2", info.kind === "delete" ? "#c2414b" : info.c2);
  el.querySelector(".apx-saveSig-icon").innerHTML = svg(info.kind === "delete" ? "trash" : info.icon, "apx-saveSig-svg");
  el.querySelector(".apx-saveSig-tick").innerHTML = info.kind === "delete" ? "" : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 12.5 4 4 8-9"/></svg>';
  el.querySelector(".apx-saveSig-module").textContent = info.moduleLabel;
  el.querySelector(".apx-saveSig-title").textContent = info.title;
  el.style.setProperty("--sig-duration", DURATION + "ms");
  el.classList.remove("show");
  void el.offsetWidth; // relance les animations
  el.classList.add("show");
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => el.classList.remove("show"), DURATION);
  try { playNotificationSound("save:" + info.sound); } catch { /* son indisponible */ }
  try { navigator.vibrate?.(info.kind === "delete" ? [30, 50, 30] : 40); } catch { /* pas de vibreur */ }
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
        const info = describeConfirmation(method, requestPath(input), init?.body, lang());
        if (info) showSaveConfirmation(info);
      }
    } catch { /* la confirmation ne doit jamais casser une requête */ }
    return response;
  };
}
