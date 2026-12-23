// Sélection des machines critiques d'Operating Time : règles pures, testées dans tests/criticalModel.test.mjs.
const fold = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export const criticalTags = machines => new Set(machines.filter(m => m.critique).map(m => m.tag));

/** Machines ajoutées ou retirées par rapport à ce qui est enregistré, et localisations concernées. */
export function criticalChanges(machines, selected) {
  const changed = machines.filter(m => Boolean(m.critique) !== selected.has(m.tag));
  return { count: changed.length, units: [...new Set(changed.map(m => m.unite))] };
}

/** Nombre de machines critiques et total, par localisation. */
export function countsByUnit(machines, selected) {
  const counts = new Map();
  for (const m of machines) {
    if (!m.unite) continue;
    const c = counts.get(m.unite) || { total: 0, critical: 0 };
    c.total++;
    if (selected.has(m.tag)) c.critical++;
    counts.set(m.unite, c);
  }
  return counts;
}

/** Recherche sans accents, mot par mot, sur le tag, le nom et le service. */
export function filterMachines(machines, { unit, query = "", view = "all", selected }) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return machines.filter(m => {
    if (m.unite !== unit) return false;
    if (view === "critical" && !selected.has(m.tag)) return false;
    if (view === "other" && selected.has(m.tag)) return false;
    const text = fold(`${m.tag} ${m.designation} ${m.departement}`);
    return words.every(word => text.includes(word));
  });
}
