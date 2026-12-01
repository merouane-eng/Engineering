import React, {useState} from "react";
import {useLanguage} from "./i18n.jsx";
import {readStockParts, readStockRequests} from "./stockRelationsApi.js";
import {StockRelationsAccess, useStockRelationsData} from "./StockRelationsSession.jsx";
import "./stockCompatibility.css";

const requestStatuses = {
  pending: "En attente", approved: "Approuvée", rejected: "Rejetée", prepared: "Préparée",
  issued: "Sortie", fulfilled: "Terminée", completed: "Terminée", cancelled: "Annulée", canceled: "Annulée",
  submitted: "Soumise", partially_issued: "Sortie partielle"
};

const requestPriorities = {low: "Faible", normal: "Normale", high: "Haute", urgent: "Urgente", critical: "Critique"};

function searchText(value) {
  return String(value ?? "").normalize("NFKD").replace(/\p{M}/gu, "").replace(/[\u2010-\u2015\u2212]/g, "-").trim().toLowerCase();
}

function matches(query, ...fields) {
  return searchText(fields.flat().join(" ")).includes(searchText(query));
}

function PartsTable({data, query}) {
  const products = new Map(data.products.map(product => [product.id, product]));
  const tagsByProduct = new Map();
  for (const row of data.compatibility) {
    if (!row.product_id || !row.equipment_tag) continue;
    if (!tagsByProduct.has(row.product_id)) tagsByProduct.set(row.product_id, new Set());
    tagsByProduct.get(row.product_id).add(row.equipment_tag);
  }
  const rows = data.details.map(part => {
    const product = products.get(part.product_id);
    return {
      id: part.id, name: product?.name, sku: product?.sku, reference: part.part_number,
      manufacturer: part.manufacturer, oem: part.manufacturer_reference,
      tags: [...(tagsByProduct.get(part.product_id) || [])]
    };
  }).filter(part => matches(query, part.name, part.sku, part.reference, part.manufacturer, part.oem, part.tags));
  if (!rows.length) return <p role="status">{query ? "Aucune pièce ne correspond à la recherche." : "Aucune pièce de rechange accessible dans cette entreprise."}</p>;
  return <div className="stock-compatibility-table"><table>
    <caption>Catalogue Gestion Stock Pro</caption>
    <thead><tr><th scope="col">Désignation</th><th scope="col">SKU / référence</th><th scope="col">Fabricant / OEM</th><th scope="col">Équipements compatibles</th></tr></thead>
    <tbody>{rows.map(part => <tr key={part.id}>
      <td>{part.name || part.reference || "Désignation indisponible"}</td>
      <td>{[...new Set([part.sku, part.reference].filter(Boolean))].join(" · ") || "—"}</td>
      <td>{[part.manufacturer, part.oem].filter(Boolean).join(" · ") || "—"}</td>
      <td>{part.tags.join(", ") || "—"}</td>
    </tr>)}</tbody>
  </table></div>;
}

function RequestsTable({data, query}) {
  const {language} = useLanguage();
  const locale = language === "en" ? "en-GB" : "fr-FR";
  const quantity = new Intl.NumberFormat(locale, {maximumFractionDigits: 3});
  const products = new Map(data.products.map(product => [product.id, product]));
  const warehouses = new Map(data.warehouses.map(warehouse => [warehouse.id, warehouse.name]));
  const itemsByRequest = new Map();
  for (const item of data.items) {
    if (!itemsByRequest.has(item.request_id)) itemsByRequest.set(item.request_id, []);
    itemsByRequest.get(item.request_id).push(item);
  }
  const requests = data.headers.map(header => ({
    ...header,
    statusName: requestStatuses[header.status] || header.status,
    items: (itemsByRequest.get(header.id) ?? []).map(item => ({
      ...item,
      name: [products.get(item.product_id)?.sku, products.get(item.product_id)?.name].filter(Boolean).join(" · "),
      warehouse: warehouses.get(item.warehouse_id)
    }))
  })).filter(row => matches(query, row.request_number, row.equipment_tag, row.work_order_reference, row.statusName, row.items.map(item => item.name)))
    .sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")));
  if (!requests.length) return <p role="status">{query ? "Aucune demande ne correspond à la recherche." : "Aucune demande de pièces accessible dans cette entreprise."}</p>;
  return <div className="stock-compatibility-table"><table>
    <caption>Suivi des demandes Gestion Stock Pro</caption>
    <thead><tr><th scope="col">N° demande</th><th scope="col">Équipement / OT</th><th scope="col">Statut</th><th scope="col">Pièces et quantités</th></tr></thead>
    <tbody>{requests.map(row => <tr key={row.id}>
      <td><strong>{row.request_number}</strong>{row.created_at && <small>{new Date(row.created_at).toLocaleDateString(locale)}</small>}</td>
      <td>{row.equipment_tag || "—"}{row.work_order_reference && <small>{row.work_order_reference}</small>}</td>
      <td>{row.statusName || "—"}
        {row.priority && <small>{requestPriorities[row.priority] || row.priority}</small>}
        {row.required_date && <small>{new Date(row.required_date).toLocaleDateString(locale, {timeZone: "UTC"})}</small>}
      </td>
      <td>{row.items.length ? <ul className="stock-request-lines">{row.items.map(item => <li key={item.id}>
        <strong>{item.name || "Référence indisponible"}</strong>
        {item.warehouse && <small>{item.warehouse}</small>}
        <small><span>Demandé</span> {item.requested_quantity == null ? "—" : quantity.format(item.requested_quantity)} · <span>Approuvé</span> {item.approved_quantity == null ? "—" : quantity.format(item.approved_quantity)} · <span>Sorti</span> {item.issued_quantity == null ? "—" : quantity.format(item.issued_quantity)}</small>
      </li>)}</ul> : "Aucune ligne accessible"}</td>
    </tr>)}</tbody>
  </table></div>;
}

export default function StockRelationsPage({requests = false}) {
  const load = requests ? readStockRequests : readStockParts;
  const {company, data, error, refresh} = useStockRelationsData(true, load);
  const [query, setQuery] = useState("");
  return <section className="stock-relations-page">
    <header className="pageTitle">
      <div>
        <h2>{requests ? "Demandes de pièces" : "Pièces de rechange"}</h2>
        <p>Gestion Stock Pro · Consultation en direct</p>
      </div>
    </header>
    <div className="stock-relations-card">
      <StockRelationsAccess />
      {company && <>
        <div className="stock-compatibility-actions">
          <label>{requests ? "Rechercher une demande" : "Rechercher une pièce"}
            <input type="search" value={query} onChange={event => setQuery(event.target.value)} />
          </label>
          <button type="button" onClick={refresh}>Actualiser</button>
          {requests && <a href="https://gestion-stock-pro.pages.dev/" target="_blank" rel="noreferrer">Créer une demande dans Gestion Stock Pro</a>}
        </div>
        {!data && !error && <p role="status">Chargement des données Gestion Stock Pro…</p>}
        {error && <p className="formError" role="alert">{error}</p>}
        {data && (requests ? <RequestsTable data={data} query={query} /> : <PartsTable data={data} query={query} />)}
      </>}
    </div>
  </section>;
}
