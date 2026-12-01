import React from "react";
import {createPortal} from "react-dom";
import {Printer} from "lucide-react";
import {stockRequestLines} from "./stockProModel.js";
import "./stockIssueSlip.css";

const label = row => row && [row.code, row.name].filter(Boolean).join(" · ");

export default function StockIssueSlip({request, data, settings, locale}) {
  const issued = request.status === "Distribuée";
  const brand = settings?.branding;
  const company = settings?.company;
  const equipment = request.equipmentLabel || label(data.equipment.find(row => row.id === request.equipment));
  const warehouse = label(data.warehouses.find(row => row.id === request.warehouse));
  const format = new Intl.NumberFormat(locale, {maximumFractionDigits: 3});
  const meta = [
    ["Date de demande", request.date], ["Magasin", warehouse], ["Équipement", equipment],
    ["Ordre de travail", request.workOrder], ["Demandé par", request.requestedBy],
    ["Approbation", [request.approvedBy, request.approvedDate].filter(Boolean).join(" · ")],
    ["Sortie", [request.issuedBy, request.issuedDate].filter(Boolean).join(" · ")]
  ].filter(([, value]) => value);
  return <>
    <button type="button" className="secondary stock-button" onClick={() => window.print()}>
      <Printer size={16} aria-hidden="true" /> Imprimer le bon de sortie
    </button>
    {createPortal(<article className="stock-request-print-sheet" style={{"--slip-primary": brand?.primary || "#315FAE"}}>
      <header>
        <img src={brand?.logo || "/engineering-logo.svg"} alt="" />
        <div>
          <strong>{brand?.displayName || company?.name || "Engineering"}</strong>
          {company?.address && <small>{company.address}</small>}
        </div>
        <span>TEST</span>
      </header>
      <h1>Bon de sortie pièces</h1>
      <p><strong>{request.reference}</strong> · {issued ? "Sortie enregistrée" : "Approuvée · En attente de distribution"}</p>
      <dl>{meta.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      {request.note && <p>{request.note}</p>}
      <table>
        <thead><tr><th scope="col">Référence</th><th scope="col">Désignation</th>
          <th scope="col">{issued ? "Quantité sortie" : "Quantité approuvée"}</th><th scope="col">Unité</th></tr></thead>
        <tbody>{stockRequestLines(request).map(line => {
          const item = data.items.find(row => row.id === line.item);
          return <tr key={line.item}><td>{item?.code || "—"}</td><td>{item?.name || "—"}</td>
            <td>{format.format(line.qty)}</td><td>{item?.unit || "—"}</td></tr>;
        })}</tbody>
      </table>
      <footer><span>Visa magasin</span><span>Réceptionnaire</span></footer>
    </article>, document.body)}
  </>;
}
