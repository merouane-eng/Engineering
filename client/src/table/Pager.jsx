import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PAGE_SIZE, pageOf, pageNumbers } from "./paging.js";

/*
 * Pagination commune à tous les tableaux et listes de l'application
 * (demande de Merouane, 26 déc 2026) : 20 lignes par page, Précédent / Suivant.
 * Remplace l'ancien « Affichage réduit / Afficher tout ».
 * Seul l'affichage est découpé : filtres, recherche, tri, impression, exports et
 * indicateurs restent calculés sur la liste complète.
 *
 * resetKey : valeur des filtres. Quand elle change, retour à la page 1. Une ligne
 * supprimée ou une actualisation garde donc la page en cours.
 */
export function usePager(rows, { size = PAGE_SIZE, resetKey = "" } = {}) {
  const [page, setPage] = useState(1);
  const [key, setKey] = useState(resetKey);
  if (key !== resetKey) { setKey(resetKey); setPage(1); }
  const info = pageOf(rows, key === resetKey ? page : 1, size);
  return { ...info, go: setPage };
}

/* Barre à placer juste après le tableau. Absente quand tout tient sur une page. */
export function Pager({ state, unit = "ligne(s)", className = "" }) {
  const bar = useRef(null), moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    // Le début du tableau revient à l'écran s'il est au-dessus.
    let target = bar.current?.previousElementSibling;
    while (target && !target.getClientRects().length) target = target.previousElementSibling;
    if (target && target.getBoundingClientRect().top < 60) target.scrollIntoView({ block: "start" });
  }, [state.page]);
  if (state.pages <= 1) return null;
  const go = page => { moved.current = true; state.go(page); };
  return <div role="navigation" ref={bar} className={"pg-bar" + (className ? " " + className : "")} aria-label="Pages du tableau">
    <span className="pg-info" role="status"><strong>{state.from}–{state.to}</strong> <span>sur</span> <strong>{state.total}</strong> <span>{unit}</span></span>
    <div className="pg-nav">
      <button type="button" className="pg-step" disabled={state.page <= 1} onClick={() => go(state.page - 1)}><ChevronLeft aria-hidden="true" /><span>Précédent</span></button>
      <span className="pg-nums">{pageNumbers(state.page, state.pages).map((n, i) => n
        ? <button type="button" key={n} className={n === state.page ? "pg-num active" : "pg-num"} aria-current={n === state.page ? "page" : undefined} onClick={() => go(n)}>{n}</button>
        : <i key={"gap" + i} aria-hidden="true">…</i>)}</span>
      <span className="pg-of">Page {state.page} / {state.pages}</span>
      <button type="button" className="pg-step" disabled={state.page >= state.pages} onClick={() => go(state.page + 1)}><span>Suivant</span><ChevronRight aria-hidden="true" /></button>
    </div>
  </div>;
}

/* Version sans hook, pour un tableau affiché sous condition :
   <Paged rows={liste}>{(lignes, debut) => <table>…</table>}</Paged> */
export function Paged({ rows, size, resetKey, unit, children }) {
  const state = usePager(rows, { size, resetKey });
  return <>{children(state.visible, state.from - 1)}<Pager state={state} unit={unit} /></>;
}
