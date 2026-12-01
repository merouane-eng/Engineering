import React, { useRef, useState } from "react";
import { FileSpreadsheet, Upload } from "lucide-react";
import { parseStockProjectReport, planStockProjectImport } from "./stockProjectImport.js";

const MAX_FILES = 15;
const MAX_SIZE = 2 * 1024 * 1024;

export default function StockProjectTransfer({projects, onImport, locale}) {
  const [batches, setBatches] = useState([]);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const [reading, setReading] = useState(false);
  const fileInput = useRef(null);
  const selection = planStockProjectImport(projects, batches);

  async function read(event) {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    setBatches([]);
    setError("");
    setResult("");
    setReading(true);
    try {
      if (files.length > MAX_FILES) throw new Error(`Choisis au maximum ${MAX_FILES} rapports par import.`);
      if (files.some(file => !/\.xlsx$/i.test(file.name) || file.size > MAX_SIZE)) {
        throw new Error("Choisis des rapports Excel .xlsx de 2 Mo maximum.");
      }
      const {default: readWorkbook} = await import("read-excel-file/browser");
      const decoded = [];
      for (const file of files) {
        try {
          decoded.push({...parseStockProjectReport(await readWorkbook(file)), filename: file.name});
        } catch (failure) {
          throw new Error(file.name + " · " + failure.message);
        }
      }
      setBatches(decoded);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setReading(false);
      event.target.value = "";
    }
  }

  async function confirmImport() {
    setError("");
    try {
      const {imported, skipped} = await onImport(batches);
      if (!imported) throw new Error("Tous les codes projet sont déjà présents.");
      setResult(`${imported} projet${imported > 1 ? "s" : ""} importé${imported > 1 ? "s" : ""}.` +
        (skipped.length ? " Codes déjà présents : " + skipped.join(", ") + "." : ""));
      setBatches([]);
    } catch (failure) {
      setError(failure.message);
    }
  }

  const format = new Intl.NumberFormat(locale);
  return <section className="stock-pro-card stock-transfer" aria-labelledby="stock-project-transfer">
    <div className="stock-pro-card-head">
      <div><h4 id="stock-project-transfer">Importer les rapports Gestion Stock Pro</h4>
        <p>Les feuilles Synthèse, Tâches, Jalons et Risques alimentent le portefeuille d’essai de ce compte.</p></div>
      <button type="button" className="secondary stock-button" disabled={reading} onClick={() => fileInput.current.click()}>
        <FileSpreadsheet size={17} aria-hidden="true" /> Choisir des rapports Excel
      </button>
      <input ref={fileInput} type="file" accept=".xlsx" multiple disabled={reading} hidden onChange={read} aria-label="Rapports Excel Gestion Stock Pro" />
    </div>
    {reading && <p role="status">Lecture des rapports…</p>}
    {error && <p className="formError" role="alert">{error}</p>}
    {result && <p className="stock-pro-message" role="status">{result}</p>}
    {batches.length > 0 && <div className="stock-transfer-review">
      <div className="stock-pro-card-head">
        <h4>Aperçu avant import</h4>
        <span>{format.format(selection.accepted.length)} nouveau(x) projet(s)</span>
      </div>
      <ul>{selection.accepted.map(batch => <li key={batch.project.code}>
        <strong>{batch.project.code} · {batch.project.name}</strong>
        <span>{batch.tasks.length} tâche(s) · {batch.milestones.length} jalon(s) · {batch.risks.length} risque(s)</span>
      </li>)}</ul>
      {selection.skipped.length > 0 && <p>Codes déjà présents : {selection.skipped.join(", ")}.</p>}
      <div className="stock-pro-tabs">
        <button type="button" className="primary stock-button" disabled={!selection.accepted.length} onClick={confirmImport}>
          <Upload size={16} aria-hidden="true" /> Importer dans TEST
        </button>
        <button type="button" className="secondary stock-button" onClick={() => setBatches([])}>Annuler</button>
      </div>
    </div>}
  </section>;
}
