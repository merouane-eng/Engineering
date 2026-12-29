// Activité de l'utilisateur : les vérifications automatiques s'arrêtent quand l'application est cachée
// ou quand personne n'y touche (chaque vérification fait travailler le serveur : quota CPU Vercel).
export const IDLE_AFTER_MS = 10 * 60000;
let lastInput = Date.now();
const wakeups = new Set();
export const isVisible = () => typeof document === "undefined" || document.visibilityState === "visible";
export const isIdle = (now = Date.now()) => now - lastInput >= IDLE_AFTER_MS;
export function noteActivity(now = Date.now()) {
  const wasIdle = isIdle(now);
  lastInput = now;
  if (wasIdle) wakeups.forEach(fn => fn());
}
if (typeof window !== "undefined" && window.addEventListener)
  for (const type of ["pointerdown", "keydown", "wheel", "touchstart"]) window.addEventListener(type, () => noteActivity(), { passive: true, capture: true });

/** Répète fn toutes les everyMs si l'application est visible et utilisée ; au retour, si le dernier appel est ancien. */
export function pollWhileActive(fn, everyMs, { returnMinMs = everyMs / 2, immediate = true } = {}) {
  let last = 0;
  const run = () => { last = Date.now(); fn(); };
  const delay = () => typeof everyMs === "function" ? everyMs() : everyMs;
  const minimum = () => typeof everyMs === "function" ? everyMs() / 2 : returnMinMs;
  const back = () => { if (isVisible() && Date.now() - last >= minimum()) run(); };
  let timer;
  const plan = () => { timer = setTimeout(() => { if (isVisible() && !isIdle()) run(); plan(); }, delay()); };
  if (immediate) run(); else last = Date.now();
  plan();
  wakeups.add(back);
  window.addEventListener("focus", back);
  document.addEventListener("visibilitychange", back);
  return () => { clearTimeout(timer); wakeups.delete(back); window.removeEventListener("focus", back); document.removeEventListener("visibilitychange", back); };
}
