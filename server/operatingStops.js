// Heures d'arrêt d'un relevé Operating Time = durée des pannes de la même machine le même jour.
// La valeur enregistrée dans operating_time est figée au moment de la saisie : une panne déclarée
// ou corrigée ensuite n'y apparaît pas. On la recalcule donc à la lecture, sans modifier la base.
const day = value => String(value || "").slice(0, 10);

export function withLiveStops(entries, pannes) {
  const minutes = new Map();
  for (const panne of pannes) {
    const key = `${panne.machine}|${day(panne.date_panne)}`;
    minutes.set(key, (minutes.get(key) || 0) + Math.max(0, Number(panne.downtime) || 0));
  }
  return entries.map(entry => {
    const key = `${entry.machine}|${day(entry.date_jour)}`;
    if (minutes.has(key)) return { ...entry, heures_arret: minutes.get(key) / 60 };
    // Sans panne ce jour-là : 0 pour une saisie web, valeur conservée pour un arrêt importé (Excel, historique).
    return entry.source === "web" ? { ...entry, heures_arret: 0 } : entry;
  });
}
