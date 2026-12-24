import React, { useEffect, useState } from "react";
import "./parts.css";

/* Choix des pièces consommées pour une panne ou une PM.
   Deux listes : historique de la machine et référentiel de la machine,
   plus la saisie manuelle d'une nouvelle pièce (ajoutée automatiquement à
   l'historique et au référentiel après l'enregistrement). */
const EMPTY = { choice: "", nom_piece: "", reference_piece: "", quantite: 1 };

export default function PartsPicker({ api, machine, value, onChange, compact = false }) {
  const [data, setData] = useState({ historique: [], referentiel: [] });
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState(EMPTY);
  const [error, setError] = useState("");

  useEffect(() => {
    setDraft(EMPTY); setError("");
    if (!machine) { setData({ historique: [], referentiel: [] }); return; }
    let alive = true;
    setLoading(true);
    api("/api/machine-pieces/choix?machine=" + encodeURIComponent(machine))
      .then(result => { if (alive) setData({ historique: result.historique || [], referentiel: result.referentiel || [] }); })
      .catch(err => { if (alive) { setData({ historique: [], referentiel: [] }); setError(err.message); } })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [machine]);

  const isNew = draft.choice === "new";
  const isNone = draft.choice === "none";
  const choose = choice => {
    setError("");
    if (choice === "none") { onChange([]); return setDraft({ ...EMPTY, choice }); }
    if (choice === "new" || choice === "") return setDraft({ ...EMPTY, choice });
    const [list, index] = choice.split(":");
    const item = (list === "h" ? data.historique : data.referentiel)[Number(index)];
    if (item) setDraft({ choice, piece_id: item.piece_id || null, nom_piece: item.nom, reference_piece: item.reference || "", quantite: 1 });
  };
  const add = () => {
    const nom = String(draft.nom_piece || "").trim();
    if (!nom) { setError("Choisir une pièce ou saisir son nom."); return; }
    if (!Number.isInteger(Number(draft.quantite || 1))) { setError("La quantité doit être un nombre entier (sans virgule)."); return; }
    setError("");
    onChange([...(value || []), { piece_id: draft.piece_id || null, nom_piece: nom,
      reference_piece: String(draft.reference_piece || "").trim(), quantite: Math.max(1, Number(draft.quantite || 1)), nouvelle: isNew }]);
    setDraft(EMPTY);
  };
  const label = item => (item.reference ? item.reference + " — " : "") + item.nom;

  return <div className={"partsPicker" + (compact ? " compact" : "")}>
    {!machine && <div className="pp-hint">Sélectionnez d'abord une machine pour voir son historique et son référentiel de pièces.</div>}
    {machine && <>
      <div className="pp-row">
        <label className="pp-choice">Pièce de rechange
          <select value={draft.choice} onChange={e => choose(e.target.value)} disabled={loading}>
            <option value="">{loading ? "Chargement…" : "Choisir une pièce…"}</option>
            <option value="none">Aucune pièce utilisée</option>
            <optgroup label={"Historique de la machine (" + data.historique.length + ")"}>
              {data.historique.length ? data.historique.map((item, index) => <option key={"h" + index} value={"h:" + index}>
                {label(item)}{item.derniere_utilisation ? " · dernière fois " + item.derniere_utilisation : ""}{item.utilisations > 1 ? " · " + item.utilisations + " fois" : ""}
              </option>) : <option disabled value="">Aucune pièce dans l'historique</option>}
            </optgroup>
            <optgroup label={"Référentiel de la machine (" + data.referentiel.length + ")"}>
              {data.referentiel.length ? data.referentiel.map((item, index) => <option key={"r" + index} value={"r:" + index}>{label(item)}</option>)
                : <option disabled value="">Aucune pièce dans le référentiel</option>}
            </optgroup>
            <option value="new">＋ Nouvelle pièce (saisie manuelle)</option>
          </select>
        </label>
        <label>Nom de la pièce<input value={draft.nom_piece} disabled={isNone || (!isNew && Boolean(draft.choice))} placeholder={isNew ? "Désignation" : "—"}
          onChange={e => setDraft({ ...draft, choice: draft.choice || "new", nom_piece: e.target.value })} /></label>
        <label>Référence<input value={draft.reference_piece} disabled={isNone || (!isNew && Boolean(draft.choice))} placeholder={isNew ? "Référence (facultatif)" : "—"}
          onChange={e => setDraft({ ...draft, choice: draft.choice || "new", reference_piece: e.target.value })} /></label>
        <label className="pp-qty">Quantité<input type="number" min="1" step="1" inputMode="numeric" disabled={isNone} value={draft.quantite} onChange={e => setDraft({ ...draft, quantite: e.target.value })} /></label>
        <button className="secondary pp-add" type="button" disabled={isNone} onClick={add}>＋ Ajouter</button>
      </div>
      {isNone && <div className="pp-hint">Aucune pièce de rechange ne sera enregistrée.</div>}
      {isNew && <div className="pp-hint">La nouvelle pièce sera ajoutée automatiquement à l'historique et au référentiel de {machine} à l'enregistrement.</div>}
    </>}
    {error && <div className="pp-error">{error}</div>}
    {(value || []).length > 0 ? <div className="pp-list">{value.map((piece, index) => <div key={index} className="pp-item">
      <div><strong>{piece.nom_piece}</strong><span>{piece.reference_piece || "Sans référence"} · Qté {piece.quantite}{piece.nouvelle ? " · nouvelle" : ""}</span></div>
      <button type="button" className="dangerText" onClick={() => onChange(value.filter((_, i) => i !== index))}>Retirer</button>
    </div>)}</div> : machine && <div className="pp-empty">Aucune pièce ajoutée : la panne sera enregistrée sans pièce de rechange.</div>}
  </div>;
}
