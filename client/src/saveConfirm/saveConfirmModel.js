// Règles pures (testables sans navigateur) : quelles requêtes API sont un « enregistrement ».
// Une écriture réussie (POST/PUT/PATCH/DELETE vers /api/...) déclenche la confirmation,
// sauf les appels techniques ou de simple consultation listés ci-dessous.
const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const IGNORED = [
  /^\/api\/auth\/(login|logout)$/,           // connexion / déconnexion
  /^\/api\/notifications(\/|$)/,             // cloche : lu, abonnement push
  /^\/api\/control-center\/presence$/,       // présence en arrière-plan
  /^\/api\/impression\/details$/,            // lecture pour impression
  /\/preview$/,                              // aperçus (Excel, restauration)
  /^\/api\/ai\/assistant$/,                  // questions à l'IA (pas d'enregistrement)
  /^\/api\/ai\/ouverture$/,
  /^\/api\/ai\/copilot\/chat$/,
  /^\/api\/ai\/causes\/ia$/,
  /^\/api\/ai\/rapport$/,
  /^\/api\/ai\/analyses$/,
  /^\/api\/ai\/parametres\/test$/,
  /^\/api\/ai\/copilot\/diagnostics(\/[^/]+\/(continuer|checklist|rapport))?$/
];

export function requestPath(input) {
  try {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input?.url || "";
    const base = typeof window !== "undefined" && window.location ? window.location.origin : "http://localhost";
    const url = new URL(raw, base);
    if (typeof window !== "undefined" && window.location && url.origin !== window.location.origin) return "";
    return url.pathname;
  } catch { return ""; }
}

// Renvoie null (pas de confirmation), "save" ou "delete".
export function confirmationKind(method, path, body) {
  const verb = String(method || "GET").toUpperCase();
  if (!WRITE_METHODS.has(verb)) return null;
  if (!path || !path.startsWith("/api/")) return null;
  if (IGNORED.some(rule => rule.test(path))) return null;
  // Analyse d'un fichier sans l'appliquer (ex. import Skill matrix apply:false).
  if (typeof body === "string" && /"apply"\s*:\s*false/.test(body)) return null;
  if (verb === "DELETE" || /\/supprimer$/.test(path)) return "delete";
  return "save";
}
