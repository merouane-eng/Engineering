// Rythme de la cloche : chaque vérification fait travailler le serveur (quota CPU Vercel).
// Le serveur indique le rythme selon le rôle (technicien : PM seulement, qui changent une fois par jour).
export const BELL_INTERVAL_MS = 10 * 60000;
export const BELL_TECHNICIAN_MS = 30 * 60000;
export const bellInterval = value => { const n = Number(value); return Number.isFinite(n) && n >= 5 * 60000 && n <= 6 * 3600000 ? n : BELL_INTERVAL_MS; };
