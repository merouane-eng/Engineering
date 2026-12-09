/* Operating Time — machines critiques.
 * Un administrateur choisit, par localisation, les machines critiques.
 * Tant qu'aucune machine d'une localisation n'est cochée, toutes ses machines
 * restent proposées à la saisie (aucune saisie existante n'est bloquée). */

export function criticalUnits(machines, criticalTags) {
  const tags = criticalTags instanceof Set ? criticalTags : new Set(criticalTags || []);
  return new Set((machines || []).filter(m => tags.has(m.tag)).map(m => m.unite).filter(Boolean));
}

export function filterCriticalMachines(machines, criticalTags) {
  const tags = criticalTags instanceof Set ? criticalTags : new Set(criticalTags || []);
  const units = criticalUnits(machines, tags);
  return (machines || []).filter(m => !units.has(m.unite) || tags.has(m.tag));
}

export function machineAllowedForEntry(machine, unitMachines, criticalTags) {
  const tags = criticalTags instanceof Set ? criticalTags : new Set(criticalTags || []);
  const units = criticalUnits(unitMachines, tags);
  return !units.has(machine.unite) || tags.has(machine.tag);
}

// Filtre PostgREST in.(...) avec valeurs entre guillemets.
export function postgrestInList(values) {
  return "(" + values.map(v => '"' + String(v).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"').join(",") + ")";
}
