import React, { useState } from "react";
import { ChevronDown, ChevronUp, ListCollapse } from "lucide-react";

/*
 * Affichage réduit des longues listes (demande de Merouane, 18 déc 2026).
 * Par défaut seules les `limit` premières lignes (les plus récentes, les listes
 * étant triées de la plus récente à la plus ancienne) sont rendues : le navigateur
 * ne construit plus des milliers de lignes au chargement du module.
 * « Afficher tout » rend la liste complète ; « Réduire » revient aux 10 lignes.
 * Les filtres, la recherche, l'impression et les indicateurs restent calculés
 * sur la liste complète : seul l'affichage est limité.
 */
export const ROW_LIMIT = 10;

export function useRowLimit(rows, limit = ROW_LIMIT) {
  const [expanded, setExpanded] = useState(false);
  const list = Array.isArray(rows) ? rows : [];
  const total = list.length;
  const limited = !expanded && total > limit;
  return {
    visible: limited ? list.slice(0, limit) : list,
    expanded,
    limited,
    total,
    limit,
    needed: total > limit,
    toggle: () => setExpanded(value => !value),
    collapse: () => setExpanded(false),
  };
}

/* Barre « Afficher tout / Réduire ». N'apparaît que si la liste dépasse la limite. */
export function RowLimitBar({ state, unit = "ligne(s)", className = "" }) {
  if (!state?.needed) return null;
  const shown = state.expanded ? state.total : state.limit;
  return <div className={"rl-bar" + (state.expanded ? " is-expanded" : "") + (className ? " " + className : "")} role="status">
    <span className="rl-info"><ListCollapse aria-hidden="true" /><span>{state.expanded ? "Liste complète" : "Affichage réduit"}</span><span className="rl-dot" aria-hidden="true">·</span><strong>{shown}</strong><span>sur</span><strong>{state.total}</strong><span>{unit}</span></span>
    <button type="button" className="rl-toggle" aria-expanded={state.expanded} onClick={state.toggle}>
      {state.expanded ? <><ChevronUp aria-hidden="true" /><span>Réduire</span></> : <><ChevronDown aria-hidden="true" /><span>Afficher tout</span><span className="rl-count">{state.total}</span></>}
    </button>
  </div>;
}
