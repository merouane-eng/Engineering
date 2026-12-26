import React from "react";
import { AlertTriangle, CheckCircle2, ChevronRight, Lightbulb } from "lucide-react";
import { usePager, Pager } from "../table/Pager.jsx";
import { equipeLabel, motifLabel } from "./trsModel.js";
import { dateCourte, duree, nombre, pct } from "./format.js";

const NOMS = { disponibilite: "Disponibilité", performance: "Performance", qualite: "Qualité" };
// Un motif de perte appelle une vérification précise.
const ACTIONS = {
  panne: "Regardez les WO de cette période et la cause qui revient.", format: "Préparez outillage, articles et réglages avant l’arrêt de la machine.", reglage: "Notez les réglages validés par produit pour les reprendre directement.",
  matiere: "Vérifiez la livraison des articles avant le début du poste.", personnel: "Vérifiez l’effectif prévu par équipe.", qualite: "Prévoyez le contrôle qualité avant la fin du lot.", utilites: "Voyez avec les utilités les coupures de la période.",
  micro: "Observez la machine : bourrages, capteurs et alimentation.", autre: "Précisez le motif dans les saisies pour pouvoir agir.",
  cadence: "Comparez la vitesse réglée à la cadence nominale et cherchez les micro-arrêts non saisis.", rebut: "Cherchez à quel moment du lot sortent les rebuts : démarrage, réglage ou fin."
};

function Phrase({ c }) {
  const cle = c.motif || c.genre;
  if (c.id === "perte") return <><strong><span>Première perte :</span> <span>{c.genre === "arret" ? motifLabel(c.motif) : c.genre === "cadence" ? "Perte de cadence" : "Rebuts"}</span>, <span>{duree(c.minutes)}</span></strong>
    <p><span>Sans elle, le TRS serait de</span> <b>{pct(c.gain)}</b> <span>au lieu de</span> <b>{pct(c.trs)}</b>. <span>{ACTIONS[cle]}</span></p></>;
  if (c.id === "machine") return <><strong><span>Machine la plus en difficulté :</span> <span data-i18n-skip="">{c.machine}</span>, <span>{pct(c.trs)}</span></strong>
    <p>{c.motif ? <><span>Son premier motif d’arrêt :</span> <b>{motifLabel(c.motif)}</b>.</> : <span>Elle perd surtout en cadence ou en rebuts, pas en arrêts.</span>}</p></>;
  if (c.id === "pannes") return <><strong><span data-i18n-skip="">{c.machine}</span> : <span>{nombre(c.nombre)}</span> <span>panne(s) pendant la production</span>, <span>{duree(c.minutes)}</span></strong>
    <p>{c.retard ? <><b>{nombre(c.retard)}</b> <span>PM en retard sur cette machine : à faire en priorité.</span></> : <span>Pannes répétées : revoyez la fréquence des PM ou cherchez la cause racine.</span>}</p></>;
  if (c.id === "equipe") return <><strong><span>Écart entre équipes :</span> <span>{nombre((c.trsHaut - c.trsBas) * 100, 1)} pts</span></strong>
    <p><b>{equipeLabel(c.haut)}</b> <span>{pct(c.trsHaut)}</span>, <b>{equipeLabel(c.bas)}</b> <span>{pct(c.trsBas)}</span>. <span>Comparez les produits et les arrêts des deux équipes.</span></p></>;
  if (c.id === "tendance") return <><strong><span>{c.ecart > 0 ? "Le TRS progresse de" : "Le TRS recule de"}</span> <span>{nombre(Math.abs(c.ecart) * 100, 1)} pts</span></strong>
    <p><span>Par rapport à la période précédente. Cela vient surtout de :</span> <b>{NOMS[c.facteur]}</b>.</p></>;
  return <><strong><span>Pour atteindre</span> <span>{nombre(c.objectif, 1)} %</span></strong><p><span>Il faut récupérer</span> <b>{duree(c.minutes)}</b> <span>de temps utile sur la période.</span></p></>;
}

export function Constats({ items }) {
  if (!items.length) return null;
  return <article className="trs-card trs-constats"><h2><Lightbulb aria-hidden="true" /> <span>Ce que disent les chiffres</span></h2><p>Analyse automatique des saisies, des pannes et des PM de la période.</p>
    <ol>{items.map((c, i) => <li key={c.id + i}><Phrase c={c} /></li>)}</ol></article>;
}

const MESSAGES = {
  performance: v => <><span>Performance au-dessus de 100 % : vérifiez la cadence et la quantité.</span> <b>{pct(v.valeur)}</b></>,
  depasse: () => <span>Les arrêts dépassent le temps d’ouverture, pannes et PM comprises.</span>,
  sans_marche: () => <span>Une quantité est saisie alors que les pannes et arrêts couvrent tout le poste.</span>,
  wo_sans_duree: v => <><b data-i18n-skip="">{v.titre}</b> <span>n’a pas encore de durée d’arrêt : le TRS sera corrigé dès qu’elle sera saisie dans le WO.</span></>,
  double_panne: () => <span>Une panne saisie à la main s’ajoute à un WO synchronisé : supprimez la ligne si c’est la même.</span>,
  double_pm: () => <span>Une PM saisie à la main s’ajoute à une PM synchronisée : supprimez la ligne si c’est la même.</span>,
  chevauche: () => <span>Deux saisies de cette machine se chevauchent : corrigez l’heure de début, sinon une panne peut compter deux fois.</span>,
  operating: v => <><span>Temps de marche différent d’Operating Time :</span> <b>{duree(v.marche)}</b> <span>dans les saisies</span>, <b>{duree(v.minutes)}</b> <span>dans Operating Time</span></>,
  manquante: v => <><span>La machine a tourné sans saisie de production :</span> <b>{duree(v.minutes)}</b> <span>dans Operating Time</span></>
};

export function Controles({ items, peutSaisir, filtre, onModifier, onAjouter }) {
  const page = usePager(items, { resetKey: filtre });
  if (!items.length) return <div className="trs-empty"><CheckCircle2 aria-hidden="true" /><strong>Rien à vérifier sur cette période</strong><span>Les saisies sont cohérentes avec les pannes, les PM et Operating Time.</span></div>;
  return <><ul className="trs-checks">{page.visible.map((v, i) => { const date = v.date || v.row.date_jour; return <li key={v.id + (v.row?.id || v.machine + date) + i}>
    <AlertTriangle aria-hidden="true" /><div><strong><span data-i18n-skip="">{v.machine || v.row.machine_tag}</span> · <span>{dateCourte(date)}</span>{v.row && <> · <span>{equipeLabel(v.row.equipe)}</span></>}</strong><p>{MESSAGES[v.id](v)}</p></div>
    {peutSaisir && <button type="button" onClick={() => v.row ? onModifier(v.row) : onAjouter({ machine_tag: v.machine, date_jour: v.date })}>{v.row ? "Ouvrir la saisie" : "Saisir ce jour"} <ChevronRight aria-hidden="true" /></button>}
  </li>; })}</ul><Pager state={page} unit="point(s)" /></>;
}
