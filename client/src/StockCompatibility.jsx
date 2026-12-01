import React, {useCallback, useEffect, useId, useRef} from "react";
import {Link2, X} from "lucide-react";
import {joinCompatibleParts, resolveStockCompatibility} from "./stockRelations.js";
import {readStockCompatibilities, readStockEquipment, readStockProducts} from "./stockRelationsApi.js";
import {StockRelationsAccess, useStockRelationsData} from "./StockRelationsSession.jsx";
import {useLanguage} from "./i18n.jsx";
import "./stockCompatibility.css";

export default function StockCompatibility({machine, api, onClose, onCatalogue}) {
  const {language} = useLanguage();
  const quantityFormat = new Intl.NumberFormat(language === "en" ? "en-GB" : "fr-FR", {maximumFractionDigits: 3});
  const title = useId();
  const dialog = useRef(null);
  const machineId = machine?.id;
  const tag = machine?.tag;

  useEffect(() => {
    const element = dialog.current;
    if (machineId && !element.open) element.showModal();
    if (!machineId && element.open) element.close();
  }, [machineId]);

  const load = useCallback(async (company, session, signal) => {
    const local = await api("/api/machines/" + encodeURIComponent(machineId) + "/stock-compatibility", {signal});
    if (!local.matchable) return {status: "ambiguous", localParts: []};
    const [equipment, compatibility] = await Promise.all([
      readStockEquipment(company, session, signal),
      readStockCompatibilities(company, session, signal)
    ]);
    const match = resolveStockCompatibility(tag, equipment, compatibility);
    if (match.status !== "matched") return {...match, localParts: local.parts};
    const products = await readStockProducts(company, match.rows.map(row => row.product_id), session, signal);
    return {
      ...match,
      parts: joinCompatibleParts(match.rows, products, local.parts),
      localParts: local.parts
    };
  }, [api, machineId, tag]);
  const {company, data, error, refresh} = useStockRelationsData(Boolean(machineId), load);

  return <dialog className="stock-compatibility" ref={dialog} aria-labelledby={title} onClose={onClose}>
    {machine && <>
      <header className="stock-compatibility-heading">
        <div><h2 id={title}><Link2 size={19} aria-hidden="true"/> Compatibilités pièces</h2>
          <p>{[tag, machine.designation].filter(Boolean).join(" · ")}</p></div>
        <button type="button" aria-label="Fermer" onClick={() => dialog.current.close()}><X size={19}/></button>
      </header>
      <StockRelationsAccess />
      {company && <div className="stock-compatibility-results">
        {!data && !error && <p role="status">Recherche des pièces compatibles…</p>}
        {error && <div>
          <p className="formError" role="alert">{error}</p>
          <button type="button" onClick={refresh}>Réessayer</button>
        </div>}
        {data?.status === "missing" && <p role="status">Aucun équipement accessible avec ce tag dans cette entreprise.</p>}
        {data?.status === "ambiguous" && <p role="status">Le tag correspond à plusieurs équipements. Vérifie le tag avant de relier les pièces.</p>}
        {data?.status === "matched" && <>
          <div className="stock-compatibility-match">
            <strong>Équipement lié · {data.equipment.equipment_tag}</strong>
            <span>{data.equipment.name}</span>
            <button type="button" onClick={refresh}>Actualiser</button>
          </div>
          {data.parts.length ? <div className="stock-compatibility-table">
            <table>
              <caption>Pièces compatibles déclarées dans Gestion Stock Pro</caption>
              <thead><tr><th scope="col">Pièce</th><th scope="col">Référence</th><th scope="col">Qté par équipement</th><th scope="col">Référentiel Engineering</th></tr></thead>
              <tbody>{data.parts.map(part => <tr key={part.id}>
                <td><strong>{part.name}</strong>{part.critical && <span className="stock-compatibility-critical">Critique</span>}{part.inactive && <small>Article inactif</small>}</td>
                <td>{part.reference || "—"}{part.oemReference && <small>OEM {part.oemReference}</small>}</td>
                <td>{part.quantity == null ? "—" : quantityFormat.format(part.quantity)}{part.unit && <small>{part.unit}</small>}</td>
                <td>{part.engineeringLink ? part.engineeringLink.name || "Pièce liée" :
                  part.ambiguous ? "Référence ambiguë" : "Aucun lien référencé"}</td>
              </tr>)}</tbody>
            </table>
          </div> : <p role="status">Aucune compatibilité déclarée et visible pour ce tag dans Gestion Stock Pro.</p>}
        </>}
        {data?.localParts.length > 0 && <section className="stock-compatibility-local">
          <h3>Pièces déjà liées dans Engineering</h3>
          <ul>{data.localParts.map(part => <li key={part.id}>{[part.reference, part.name].filter(Boolean).join(" · ")}</li>)}</ul>
        </section>}
        {data && <button type="button" onClick={() => {
          dialog.current.close();
          onCatalogue();
        }}>Ouvrir le catalogue de pièces</button>}
      </div>}
    </>}
  </dialog>;
}
