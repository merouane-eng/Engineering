// Rythme de la cloche : chaque vérification fait travailler le serveur (quota CPU Vercel).
export const BELL_INTERVAL_MS = 5 * 60000;
export const BELL_RETURN_MIN_MS = 60000;
export const shouldRefreshOnReturn = (lastLoad, now = Date.now()) => now - lastLoad >= BELL_RETURN_MIN_MS;
