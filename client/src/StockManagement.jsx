import React, { useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Boxes, Package, Warehouse, MapPin, FolderTree, ClipboardList, History,
  Plus, Search, RefreshCw, Save, X, CheckCircle2, CircleAlert, Printer,
  ArrowDownToLine, ArrowUpFromLine, QrCode, ShieldCheck, Clock3
} from "lucide-react";

const tabs = [
  ["pieces", "Pièces de rechange", Package],
  ["warehouses", "Entrepôts", Warehouse],
  ["locations", "Emplacements", MapPin],
  ["categories", "Catégories", FolderTree],
  ["requests", "Demandes & bons", ClipboardList],
  ["history", "Historique", History]
];

const emptyForms = {
  piece: { reference: "", designation: "", categorie_id: "", fabricant: "", ref_fabricant: "", modele: "", unite: "Pièce", stock_min: 0, prix_vente: 0, criticite: "Moyenne", units: [], machine_tags: [] },
  warehouse: { code: "", nom: "", description: "", units: [], responsable_nom: "" },
  location: { magasin_id: "", code: "", nom: "" },
  category: { nom: "", parent_id: "" },
  entry: { piece_id: "", magasin_id: "", emplacement_id: "", quantite: 1, prix_vente: 0, motif: "Entrée de stock" }
};

const money = value => new Intl.NumberFormat("fr-DZ", { maximumFractionDigits: 2 }).format(Number(value || 0)) + " DA";
const qty = value => new Intl.NumberFormat("fr-DZ", { maximumFractionDigits: 3 }).format(Number(value || 0));

export function StockRequestPicker({ unit, machine, api, onChange, label = "Demande de pièces depuis le magasin" }) {
  const [data, setData] = useState({ pieces: [], warehouses: [], balances: [], compatibility: [] });
  const [warehouseId, setWarehouseId] = useState("");
  const [pieceId, setPieceId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api("/api/stock/context").then(value => {
      if (!active) return;
      setData(value);
      const available = (value.warehouses || []).filter(w => (w.units || []).includes(unit));
      const nextWarehouse = available.some(w => String(w.id) === String(warehouseId)) ? warehouseId : String(available[0]?.id || "");
      setWarehouseId(nextWarehouse);
      setPieceId(""); setItems([]);
      onChange?.({ magasin_id: Number(nextWarehouse), items: [] });
    }).catch(err => active && setError(err.message));
    return () => { active = false; };
  }, [api, unit]);

  const warehouses = (data.warehouses || []).filter(w => (w.units || []).includes(unit));
  const balances = data.balances || [];
  const availablePieces = (data.pieces || []).map(piece => {
    const balance = balances.filter(row => String(row.piece_id) === String(piece.id) && String(row.magasin_id) === String(warehouseId))
      .reduce((sum, row) => sum + Number(row.qte_physique || 0) - Number(row.qte_reservee || 0), 0);
    const compatible = !machine || (data.compatibility || []).some(row => String(row.piece_id) === String(piece.id) && String(row.machine_tag) === String(machine));
    return { ...piece, available: balance, compatible };
  }).filter(piece => piece.available > 0 && (piece.units || []).includes(unit)).sort((a,b) => Number(b.compatible) - Number(a.compatible) || String(a.reference).localeCompare(String(b.reference)));
  const selected = availablePieces.find(piece => String(piece.id) === String(pieceId));
  const isCompatible = !machine || (data.compatibility || []).some(row =>
    String(row.piece_id) === String(pieceId) && String(row.machine_tag) === String(machine));
  const add = () => {
    if (!selected || Number(quantity) <= 0) return;
    const next = [...items.filter(item => String(item.piece_id) !== String(selected.id)), {
      piece_id: Number(selected.id), reference: selected.reference, designation: selected.designation,
      quantite: Number(quantity), available: selected.available
    }];
    setItems(next); setPieceId(""); setQuantity(1); onChange?.({ magasin_id: Number(warehouseId), items: next });
  };
  const remove = id => {
    const next = items.filter(item => String(item.piece_id) !== String(id));
    setItems(next); onChange?.({ magasin_id: Number(warehouseId), items: next });
  };
  return <section className="sp-picker">
    <style>{`.sp-picker{margin-top:12px;border:1px solid #e4ebf3;border-radius:11px;padding:13px;background:#fff}.sp-sectionHead{display:flex;justify-content:space-between;gap:10px;margin-bottom:12px}.sp-sectionHead strong{display:block;font-size:12px;color:#304968}.sp-sectionHead small{display:block;font-size:9px;color:#8190a4;margin-top:3px}.sp-chip{font-size:9px;color:#2464b4;background:#edf4ff;padding:5px 8px;border-radius:20px;height:max-content}.sp-pickerGrid{display:grid;grid-template-columns:1.2fr 2fr .6fr auto;gap:8px;align-items:end}.sp-picker label{display:flex;flex-direction:column;gap:6px;font-size:10px;font-weight:750;color:#657992}.sp-picker input,.sp-picker select{width:100%;box-sizing:border-box;border:1px solid #dce5ef;border-radius:8px;padding:9px;background:#fbfcfe;color:#233c5c;font:inherit;font-size:11px;min-height:37px}.sp-picked{display:grid;gap:6px;margin-top:10px}.sp-picked>div{display:flex;align-items:center;gap:10px;padding:8px 9px;border:1px solid #e5ebf3;border-radius:8px}.sp-picked>div span{flex:1}.sp-picked strong{display:block;font-size:10px}.sp-picked small{display:block;color:#8795a8;font-size:9px}.sp-picked button{border:0;background:transparent;color:#b44;cursor:pointer}.sp-muted{font-size:10px;color:#8291a5}.sp-picker .sp-primary{display:inline-flex;align-items:center;justify-content:center;gap:7px;border:0;border-radius:8px;background:#2468c6;color:white;padding:10px 13px;font-size:11px;font-weight:800;cursor:pointer}.sp-picker .sp-primary:disabled{opacity:.5;cursor:not-allowed}.sp-picker .sp-error{padding:9px;background:#fff0f0;color:#b43e3e;border-radius:8px;font-size:10px}.sp-warning{display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:9px;margin:10px 0;font-size:11px;background:#fff7e8;color:#99600b}.sp-picker .sp-primary{display:inline-flex;align-items:center;justify-content:center;gap:7px;border:0;border-radius:8px;background:#2468c6;color:white;padding:10px 13px;font-size:11px;font-weight:800;cursor:pointer}.sp-picker .sp-primary:disabled{opacity:.5;cursor:not-allowed}.sp-picker .sp-error{padding:9px;background:#fff0f0;color:#b43e3e;border-radius:8px;font-size:10px}@media(max-width:600px){.sp-pickerGrid{grid-template-columns:1fr}}`}</style>
    <div className="sp-sectionHead"><div><strong>{label}</strong><small>La demande sera liée à l'intervention. Le stock sera débité après la sortie magasin.</small></div><span className="sp-chip">Stock magasin</span></div>
    {error && <div className="sp-error">{error}</div>}
    <div className="sp-pickerGrid">
      <label>Entrepôt<select value={warehouseId} onChange={e => { setWarehouseId(e.target.value); setPieceId(""); setItems([]); onChange?.({ magasin_id: Number(e.target.value), items: [] }); }}>
        <option value="">Choisir l'entrepôt</option>{warehouses.map(w => <option key={w.id} value={w.id}>{w.nom} · {w.code}</option>)}
      </select></label>
      <label>Pièce disponible<select value={pieceId} onChange={e => setPieceId(e.target.value)} disabled={!warehouseId}>
        <option value="">Choisir une pièce</option>{availablePieces.map(p => <option key={p.id} value={p.id}>{p.reference} — {p.designation} · dispo {qty(p.available)} · {p.compatible ? "compatible" : "non déclarée"}</option>)}
      </select></label>
      <label>Quantité<input type="number" min="0.001" step="0.001" value={quantity} onChange={e => setQuantity(e.target.value)} /></label>
      <button type="button" className="sp-primary" onClick={add} disabled={!selected || Number(quantity) <= 0}><Plus size={15}/> Ajouter</button>
    </div>
    {selected && !isCompatible && <div className="sp-warning"><CircleAlert size={15}/> Attention : cette pièce n'est pas encore déclarée compatible avec {machine}. Vous pouvez quand même envoyer la demande.</div>}
    {selected && Number(quantity) > selected.available && <div className="sp-warning"><CircleAlert size={15}/> Quantité demandée supérieure au stock disponible ({qty(selected.available)}). La demande peut être envoyée, mais la sortie devra être ajustée.</div>}
    {items.length > 0 && <div className="sp-picked">
      {items.map(item => <div key={item.piece_id}><span><strong>{item.reference} — {item.designation}</strong><small>Disponible : {qty(item.available)}</small></span><b>× {qty(item.quantite)}</b><button type="button" onClick={() => remove(item.piece_id)} aria-label="Retirer"><X size={14}/></button></div>)}
    </div>}
    {!warehouses.length && <p className="sp-muted">Aucun entrepôt n'est associé à cette unité.</p>}
  </section>;
}

export default function StockManagement({ user, api, onNavigate }) {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState("pieces");
  const [query, setQuery] = useState("");
  const [formType, setFormType] = useState("");
  const [form, setForm] = useState({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [selectedVoucher, setSelectedVoucher] = useState(null);
  const [focusedPieceId, setFocusedPieceId] = useState(new URLSearchParams(window.location.search).get("piece") || "");
  const [freeRequestOpen, setFreeRequestOpen] = useState(false);
  const [freeUnit, setFreeUnit] = useState("");
  const [freeComment, setFreeComment] = useState("");
  const [freeRequest, setFreeRequest] = useState({ magasin_id: "", items: [] });

  const load = async () => {
    setError("");
    try { setData(await api("/api/stock/context")); }
    catch (e) { setError(e.message || "Chargement du stock impossible"); }
  };
  useEffect(() => { load(); }, []);
  useEffect(() => { if (data?.units?.length && !freeUnit) setFreeUnit(data.units[0]); }, [data, freeUnit]);

  const permissions = data?.permissions || {};
  const visiblePieces = useMemo(() => (data?.pieces || []).filter(p =>
    (!focusedPieceId || String(p.id) === String(focusedPieceId)) &&
    [p.reference, p.designation, p.fabricant, p.ref_fabricant, p.categorie_nom].join(" ").toLowerCase().includes(query.toLowerCase())
  ), [data, query, focusedPieceId]);
  const openForm = (type, value = null) => {
    setError(""); setNotice(""); setFormType(type);
    setForm(value ? { ...value, units: value.units || [], machine_tags: value.machine_tags || [] } : { ...emptyForms[type] });
  };
  const save = async event => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const routes = { piece: "/api/stock/pieces", warehouse: "/api/stock/warehouses", location: "/api/stock/locations", category: "/api/stock/categories", entry: "/api/stock/entries" };
      await api(formType === "piece" && form.id ? "/api/stock/pieces/" + form.id : routes[formType], { method: formType === "piece" && form.id ? "PATCH" : "POST", body: JSON.stringify(form) });
      setFormType(""); setNotice("Enregistrement effectué."); await load();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };
  const action = async (path, body = {}) => {
    setBusy(true); setError(""); setNotice("");
    try { await api(path, { method: "POST", body: JSON.stringify(body) }); setNotice("Opération effectuée."); await load(); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };
  const balanceFor = (pieceId, warehouseId) => (data?.balances || []).filter(row =>
    String(row.piece_id) === String(pieceId) && String(row.magasin_id) === String(warehouseId)
  ).reduce((sum, row) => sum + Number(row.qte_physique || 0), 0);
  const availableFor = (pieceId, warehouseId) => (data?.balances || []).filter(row =>
    String(row.piece_id) === String(pieceId) && String(row.magasin_id) === String(warehouseId)
  ).reduce((sum, row) => sum + Number(row.qte_physique || 0) - Number(row.qte_reservee || 0), 0);
  const printVoucher = voucher => { setSelectedVoucher(voucher); setTimeout(() => window.print(), 80); };
  const units = data?.units || [];

  return <div className="stockMaster">
    <style>{`
      .stockMaster{color:var(--text-primary,#1d3557);padding:4px 0 30px}.stockMaster .sp-hero{display:flex;align-items:center;justify-content:space-between;gap:18px;padding:24px 27px;border-radius:18px;background:linear-gradient(115deg,#102b54,#174b87 65%,#2874bd);color:white;margin-bottom:16px}.stockMaster .sp-hero h1{font-size:24px;margin:7px 0 4px;color:white}.stockMaster .sp-hero p{margin:0;color:#d7e7fb;font-size:12px}.stockMaster .sp-hero small{font-size:9px;letter-spacing:1.5px;color:#b9d7ff;font-weight:800}.stockMaster .sp-heroIcon{width:55px;height:55px;display:grid;place-items:center;border:1px solid #ffffff3a;border-radius:15px;background:#ffffff18}.stockMaster .sp-heroIcon svg{width:27px;height:27px}
      .stockMaster .sp-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:15px}.stockMaster .sp-kpi{background:var(--panel,#fff);border:1px solid var(--border,#e5ebf3);border-radius:13px;padding:13px 15px}.stockMaster .sp-kpi span{display:block;color:var(--muted,#7b8ba1);font-size:10px;font-weight:700}.stockMaster .sp-kpi strong{display:block;font-size:23px;margin-top:5px;color:var(--text-primary,#243b5a)}
      .stockMaster .sp-tabs{display:flex;gap:6px;flex-wrap:wrap;padding:6px;background:var(--panel,#fff);border:1px solid var(--border,#e5ebf3);border-radius:12px;margin-bottom:13px}.stockMaster .sp-tabs button{display:flex;align-items:center;gap:7px;padding:9px 12px;border:0;border-radius:8px;background:transparent;color:var(--muted,#6e8098);font-size:11px;font-weight:750;cursor:pointer}.stockMaster .sp-tabs button.active{background:#eaf2ff;color:#245da9}.stockMaster .sp-tabs svg{width:15px;height:15px}
      .stockMaster .sp-toolbar{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:12px 0}.stockMaster .sp-search{display:flex;align-items:center;gap:8px;max-width:380px;flex:1;border:1px solid var(--border,#e3eaf2);background:var(--panel,#fff);border-radius:9px;padding:0 10px;height:38px}.stockMaster .sp-search input{border:0;outline:0;background:transparent;color:inherit;width:100%;font:inherit;font-size:11px}.stockMaster .sp-btn{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--border,#dce5ef);border-radius:8px;background:var(--panel,#fff);color:var(--text-primary,#36506e);padding:9px 12px;font-size:11px;font-weight:750;cursor:pointer}.stockMaster .sp-primary{display:inline-flex;align-items:center;justify-content:center;gap:7px;border:0;border-radius:8px;background:#2468c6;color:white;padding:10px 13px;font-size:11px;font-weight:800;cursor:pointer}.stockMaster button:disabled{opacity:.5;cursor:not-allowed}
      .stockMaster .sp-tableWrap{overflow:auto;border:1px solid var(--border,#e5ebf3);border-radius:12px;background:var(--panel,#fff)}.stockMaster table{width:100%;border-collapse:collapse;min-width:720px}.stockMaster th,.stockMaster td{text-align:left;padding:11px 12px;border-bottom:1px solid var(--border,#edf1f6);font-size:11px}.stockMaster th{background:var(--surface-secondary,#f6f8fb);color:var(--muted,#6e8098);font-size:9px;text-transform:uppercase;letter-spacing:.5px}.stockMaster td strong{color:var(--text-primary,#2c4564)}.stockMaster td small{display:block;color:var(--muted,#8795a8);margin-top:3px}.stockMaster .sp-empty{padding:28px;text-align:center;color:var(--muted,#8492a6);font-size:12px}
      .stockMaster .sp-status{display:inline-flex;padding:4px 7px;border-radius:20px;background:#edf3fa;color:#58708d;font-size:9px;font-weight:800}.stockMaster .sp-status.ok{background:#e8f7ef;color:#16834e}.stockMaster .sp-status.wait{background:#fff4df;color:#a96b11}.stockMaster .sp-status.no{background:#fff0f0;color:#b43e3e}
      .stockMaster .sp-notice,.stockMaster .sp-error,.stockMaster .sp-warning{display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:9px;margin:10px 0;font-size:11px}.stockMaster .sp-notice{background:#eaf8f0;color:#18794b}.stockMaster .sp-error{background:#fff0f0;color:#b43e3e}.stockMaster .sp-warning{background:#fff7e8;color:#99600b}
      .stockMaster .sp-modalBack{position:fixed;inset:0;z-index:80;background:#07182dcc;display:grid;place-items:center;padding:16px}.stockMaster .sp-modal{width:min(720px,100%);max-height:90vh;overflow:auto;background:var(--panel,#fff);color:var(--text-primary,#213b5b);border-radius:15px;padding:18px;box-shadow:0 20px 70px #07182d55}.stockMaster .sp-modalHead{display:flex;align-items:center;justify-content:space-between;margin-bottom:15px}.stockMaster .sp-modalHead h3{margin:0;font-size:15px}.stockMaster .sp-modalHead button{border:0;background:transparent;color:inherit;cursor:pointer}.stockMaster .sp-formGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.stockMaster .sp-formGrid label,.stockMaster .sp-picker label{display:flex;flex-direction:column;gap:6px;font-size:10px;font-weight:750;color:var(--muted,#657992)}.stockMaster .sp-formGrid input,.stockMaster .sp-formGrid select,.stockMaster .sp-formGrid textarea,.stockMaster .sp-picker input,.stockMaster .sp-picker select{width:100%;box-sizing:border-box;border:1px solid var(--border,#dce5ef);border-radius:8px;padding:9px;background:var(--surface-secondary,#fbfcfe);color:var(--text-primary,#233c5c);font:inherit;font-size:11px;min-height:37px}.stockMaster .sp-formGrid .full{grid-column:1/-1}.stockMaster .sp-modalActions{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}.stockMaster .sp-unitChoices{display:flex;gap:8px;flex-wrap:wrap}.stockMaster .sp-unitChoices label{display:flex;flex-direction:row;align-items:center;gap:5px;padding:6px 8px;background:var(--surface-secondary,#f5f7fa);border-radius:7px}
      .stockMaster .sp-pieceCell{display:flex;align-items:center;gap:10px}.stockMaster .sp-qrMini{width:38px;height:38px;background:white;padding:3px;border:1px solid #e1e7ef;border-radius:6px}.stockMaster .sp-qrCard{display:flex;align-items:center;gap:15px;padding:14px;border:1px solid var(--border,#e5ebf3);border-radius:10px;background:var(--panel,#fff)}.stockMaster .sp-qrCard svg{width:105px;height:105px}.stockMaster .sp-requestList{display:grid;gap:10px}.stockMaster .sp-request{padding:13px;border:1px solid var(--border,#e5ebf3);border-radius:11px;background:var(--panel,#fff)}.stockMaster .sp-requestHead{display:flex;align-items:center;justify-content:space-between;gap:10px}.stockMaster .sp-request h3{font-size:12px;margin:0}.stockMaster .sp-request p{font-size:10px;color:var(--muted,#8291a5);margin:5px 0}.stockMaster .sp-requestActions{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}.stockMaster .sp-requestActions button{border:1px solid var(--border,#dce5ef);background:var(--panel,#fff);border-radius:7px;padding:7px 9px;color:var(--text-primary,#38516e);font-size:10px;font-weight:750;cursor:pointer}
      .stockMaster .sp-picker{margin-top:12px;border:1px solid var(--border,#e4ebf3);border-radius:11px;padding:13px;background:var(--panel,#fff)}.stockMaster .sp-sectionHead{display:flex;justify-content:space-between;gap:10px;margin-bottom:12px}.stockMaster .sp-sectionHead strong{display:block;font-size:12px;color:var(--text-primary,#304968)}.stockMaster .sp-sectionHead small{display:block;font-size:9px;color:var(--muted,#8190a4);margin-top:3px}.stockMaster .sp-chip{font-size:9px;color:#2464b4;background:#edf4ff;padding:5px 8px;border-radius:20px;height:max-content}.stockMaster .sp-pickerGrid{display:grid;grid-template-columns:1.2fr 2fr .6fr auto;gap:8px;align-items:end}.stockMaster .sp-picked{display:grid;gap:6px;margin-top:10px}.stockMaster .sp-picked>div{display:flex;align-items:center;gap:10px;padding:8px 9px;border:1px solid var(--border,#e5ebf3);border-radius:8px}.stockMaster .sp-picked>div span{flex:1}.stockMaster .sp-picked strong{display:block;font-size:10px}.stockMaster .sp-picked small{display:block;color:var(--muted,#8795a8);font-size:9px}.stockMaster .sp-picked button{border:0;background:transparent;color:#b44;cursor:pointer}.stockMaster .sp-muted{font-size:10px;color:var(--muted,#8291a5)}
      .stockMaster .sp-printOnly{display:none}@media print{body *{visibility:hidden!important}.stockMaster .sp-printOnly,.stockMaster .sp-printOnly *{visibility:visible!important}.stockMaster .sp-printOnly{display:block!important;position:absolute;left:0;top:0;width:100%;padding:24px;color:#111;background:white}.stockMaster .sp-printOnly table{min-width:0}.stockMaster .sp-printOnly th,.stockMaster .sp-printOnly td{color:#111;border:1px solid #bbb}.stockMaster .sp-printOnly h1{font-size:20px}}
      @media(max-width:900px){.stockMaster .sp-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.stockMaster .sp-pickerGrid{grid-template-columns:1fr 1fr}.stockMaster .sp-pickerGrid button{min-height:37px}}
      @media(max-width:600px){.stockMaster .sp-hero{padding:19px}.stockMaster .sp-hero h1{font-size:20px}.stockMaster .sp-kpis{gap:7px}.stockMaster .sp-kpi{padding:10px}.stockMaster .sp-kpi strong{font-size:19px}.stockMaster .sp-tabs button{padding:8px}.stockMaster .sp-formGrid{grid-template-columns:1fr}.stockMaster .sp-formGrid .full{grid-column:auto}.stockMaster .sp-pickerGrid{grid-template-columns:1fr}.stockMaster .sp-toolbar{align-items:stretch;flex-direction:column}}
    `}</style>
    <section className="sp-hero"><div><small>ENGINEERING · MAGASIN & MAINTENANCE</small><h1>Gestion des pièces de rechange</h1><p>Référentiel, stock par entrepôt, demandes, bons de sortie et traçabilité WO / PM.</p></div><div className="sp-heroIcon"><Boxes/></div></section>
    {error && <div className="sp-error"><CircleAlert size={15}/>{error}</div>}
    {notice && <div className="sp-notice"><CheckCircle2 size={15}/>{notice}</div>}
    <section className="sp-kpis">
      <div className="sp-kpi"><span>Références pièces</span><strong>{data?.pieces?.length ?? "—"}</strong></div>
      <div className="sp-kpi"><span>Entrepôts accessibles</span><strong>{data?.warehouses?.length ?? "—"}</strong></div>
      <div className="sp-kpi"><span>Demandes en attente</span><strong>{(data?.demands || []).filter(d => d.statut === "En attente").length}</strong></div>
      <div className="sp-kpi"><span>Bons de sortie</span><strong>{data?.vouchers?.length ?? "—"}</strong></div>
      <div className="sp-kpi"><span>Coût des sorties</span><strong>{money((data?.vouchers || []).reduce((sum, voucher) => sum + Number(voucher.cout_total || 0), 0))}</strong></div>
    </section>
    <nav className="sp-tabs">{tabs.map(([id, label, Icon]) => <button key={id} className={tab === id ? "active" : ""} onClick={() => { setTab(id); setQuery(""); }}><Icon/>{label}</button>)}</nav>
    {tab === "pieces" && <>
      <div className="sp-toolbar"><div className="sp-search"><Search size={15}/><input placeholder="Rechercher code, désignation, fabricant..." value={query} onChange={e => setQuery(e.target.value)}/></div>{permissions.manageCatalog && <button className="sp-primary" onClick={() => openForm("piece")}><Plus size={15}/> Nouvelle pièce</button>}</div>
      <div className="sp-tableWrap"><table><thead><tr><th>Code / QR</th><th>Désignation</th><th>Catégorie</th><th>Entrepôts & stock</th><th>Prix de vente</th><th>Compatibilité</th><th></th></tr></thead><tbody>
        {visiblePieces.map(piece => <tr key={piece.id}><td><div className="sp-pieceCell"><QRCodeSVG className="sp-qrMini" value={window.location.origin + "/?piece=" + piece.id} size={38}/><span><strong>{piece.code_qr || piece.reference}</strong><small>{piece.reference}</small></span></div></td><td><strong>{piece.designation}</strong><small>{piece.fabricant || "Fabricant non renseigné"} · {piece.ref_fabricant || "—"}</small></td><td>{piece.categorie_nom || "Sans catégorie"}<small>{(piece.units || []).join(" · ")}</small></td><td>{(data?.warehouses || []).map(w => { const rows = (data?.balances || []).filter(row => String(row.piece_id) === String(piece.id) && String(row.magasin_id) === String(w.id)); const n = rows.reduce((sum,row)=>sum+Number(row.qte_physique||0),0); const spots = rows.map(row => data.locations.find(loc=>String(loc.id)===String(row.emplacement_id))?.code).filter(Boolean); return n > 0 ? <small key={w.id}>{w.nom}: <b>{qty(n)}</b>{spots.length ? " · "+spots.join(", ") : ""}</small> : null; })}</td><td>{money(piece.prix_vente)}</td><td>{(data?.compatibility || []).filter(c => String(c.piece_id) === String(piece.id)).length} équipement(s)</td><td>{permissions.manageCatalog && <button className="sp-btn" onClick={() => openForm("piece", { ...piece, machine_tags: (data?.compatibility || []).filter(c => String(c.piece_id) === String(piece.id)).map(c => c.machine_tag) })}>Modifier</button>}</td></tr>)}
        {!visiblePieces.length && <tr><td colSpan="7" className="sp-empty">Aucune pièce disponible dans votre périmètre.</td></tr>}
      </tbody></table></div>
      {permissions.manageCatalog && <div className="sp-toolbar"><button className="sp-btn" onClick={() => openForm("entry")}><ArrowDownToLine size={15}/> Entrée de stock</button></div>}
    </>}
    {tab === "warehouses" && <>
      <div className="sp-toolbar"><span>Entrepôts visibles selon les unités affectées à votre compte.</span>{permissions.manageWarehouses && <button className="sp-primary" onClick={() => openForm("warehouse")}><Plus size={15}/> Créer un entrepôt</button>}</div>
      <div className="sp-tableWrap"><table><thead><tr><th>Code</th><th>Entrepôt</th><th>Unités associées</th><th>Responsable</th><th>État</th></tr></thead><tbody>
        {(data?.warehouses || []).map(w => <tr key={w.id}><td><strong>{w.code}</strong></td><td>{w.nom}<small>{w.description || ""}</small></td><td>{(w.units || []).map(u => <span className="sp-status" key={u}>{u}</span>)}</td><td>{w.responsable_nom || "—"}</td><td><span className={"sp-status " + (w.statut === "Actif" ? "ok" : "no")}>{w.statut}</span></td></tr>)}
        {!data?.warehouses?.length && <tr><td colSpan="5" className="sp-empty">Aucun entrepôt accessible.</td></tr>}
      </tbody></table></div>
    </>}
    {tab === "locations" && <>
      <div className="sp-toolbar"><span>Emplacements organisés par entrepôt.</span>{permissions.manageWarehouses && <button className="sp-primary" onClick={() => openForm("location")}><Plus size={15}/> Nouvel emplacement</button>}</div>
      <div className="sp-tableWrap"><table><thead><tr><th>Entrepôt</th><th>Code</th><th>Emplacement</th><th>État</th></tr></thead><tbody>
        {(data?.locations || []).map(l => <tr key={l.id}><td>{data.warehouses.find(w => String(w.id) === String(l.magasin_id))?.nom || "—"}</td><td><strong>{l.code}</strong></td><td>{l.nom}</td><td><span className="sp-status ok">Actif</span></td></tr>)}
        {!data?.locations?.length && <tr><td colSpan="4" className="sp-empty">Aucun emplacement.</td></tr>}
      </tbody></table></div>
    </>}
    {tab === "categories" && <>
      <div className="sp-toolbar"><span>Classification simple des pièces de rechange.</span>{permissions.manageCategories && <button className="sp-primary" onClick={() => openForm("category")}><Plus size={15}/> Nouvelle catégorie</button>}</div>
      <div className="sp-tableWrap"><table><thead><tr><th>Catégorie</th><th>Catégorie parente</th><th>Nombre de pièces</th></tr></thead><tbody>
        {(data?.categories || []).map(c => <tr key={c.id}><td><strong>{c.nom}</strong></td><td>{data.categories.find(p => String(p.id) === String(c.parent_id))?.nom || "—"}</td><td>{data.pieces.filter(p => String(p.categorie_id) === String(c.id)).length}</td></tr>)}
        {!data?.categories?.length && <tr><td colSpan="3" className="sp-empty">Aucune catégorie créée.</td></tr>}
      </tbody></table></div>
    </>}
    {tab === "requests" && <>
      <div className="sp-toolbar"><span>Demandes, approbations et bons de sortie générés.</span><span><button className="sp-btn" onClick={load}><RefreshCw size={14}/> Actualiser</button> <button className="sp-primary" onClick={() => { setFreeRequest({ magasin_id: "", items: [] }); setFreeComment(""); setFreeUnit(data?.units?.[0] || ""); setFreeRequestOpen(true); }}><Plus size={14}/> Demande libre</button></span></div>
      <div className="sp-requestList">{(data?.demands || []).map(d => {
        const lines = (data?.demandLines || []).filter(l => String(l.demande_id) === String(d.id));
        const status = d.statut === "En attente" ? "wait" : d.statut === "Rejetée" ? "no" : "ok";
        const voucher = (data?.vouchers || []).find(v => String(v.demande_id) === String(d.id));
        return <article className="sp-request" key={d.id}><div className="sp-requestHead"><h3>{d.numero} · {d.wo ? "WO " + d.wo : d.pm_programmee_id ? "PM #" + d.pm_programmee_id : "Demande libre"}</h3><span className={"sp-status " + status}>{d.statut}</span></div><p>{d.demandeur_nom} · {d.unite || "—"} · {new Date(d.cree_le).toLocaleString("fr-DZ")}</p><div className="sp-tableWrap"><table><thead><tr><th>Pièce</th><th>Entrepôt</th><th>Demandée</th><th>Sortie</th></tr></thead><tbody>{lines.map(l => <tr key={l.id}><td>{data.pieces.find(p => String(p.id) === String(l.piece_id))?.reference || l.piece_id} — {data.pieces.find(p => String(p.id) === String(l.piece_id))?.designation || ""}</td><td>{data.warehouses.find(w => String(w.id) === String(l.magasin_id))?.nom || "—"}</td><td>{qty(l.qte_demandee)}</td><td>{qty(l.qte_sortie)}</td></tr>)}</tbody></table></div>
          {voucher && <p><strong>Bon {voucher.numero}</strong> · Coût des pièces : <strong>{money(voucher.cout_total)}</strong></p>}
        <div className="sp-requestActions">
            {d.statut === "En attente" && permissions.canApprove && <><button onClick={() => action("/api/stock/requests/" + d.id + "/approve")}>Approuver</button><button onClick={() => { const reason = window.prompt("Motif du rejet"); if (reason) action("/api/stock/requests/" + d.id + "/reject", { motif: reason }); }}>Refuser</button></>}
            {d.statut === "Validée" && permissions.canIssue && <button className="sp-primary" disabled={busy} onClick={() => action("/api/stock/requests/" + d.id + "/issue")}>Confirmer la sortie magasin</button>}
            {voucher && <button onClick={() => printVoucher(voucher)}>Bon {voucher.numero} · Imprimer</button>}
          </div>
        </article>;
      })}{!data?.demands?.length && <div className="sp-empty">Aucune demande dans votre périmètre.</div>}</div>
    </>}
    {tab === "history" && <>
      <div className="sp-toolbar"><div className="sp-search"><Search size={15}/><input placeholder="WO, PM, référence, utilisateur..." value={query} onChange={e => setQuery(e.target.value)}/></div><button className="sp-btn" onClick={load}><RefreshCw size={14}/> Actualiser</button></div>
      <div className="sp-tableWrap"><table><thead><tr><th>Date</th><th>Type</th><th>Pièce</th><th>Entrepôt</th><th>Quantité</th><th>WO / PM</th><th>Utilisateur</th></tr></thead><tbody>
        {(data?.movements || []).filter(m => JSON.stringify(m).toLowerCase().includes(query.toLowerCase())).map(m => <tr key={m.id}><td>{new Date(m.cree_le).toLocaleString("fr-DZ")}</td><td>{m.type}</td><td>{data.pieces.find(p => String(p.id) === String(m.piece_id))?.reference || m.piece_id}</td><td>{data.warehouses.find(w => String(w.id) === String(m.magasin_id))?.nom || "—"}</td><td>{qty(m.quantite)}</td><td>{m.wo || (m.pm_programmee_id ? "PM #" + m.pm_programmee_id : "—")}</td><td>{m.utilisateur_nom || "—"}</td></tr>)}
        {!data?.movements?.length && <tr><td colSpan="7" className="sp-empty">Aucun mouvement enregistré.</td></tr>}
      </tbody></table></div>
    </>}
    {formType && <div className="sp-modalBack"><form className="sp-modal" onSubmit={save}>
      <div className="sp-modalHead"><h3>{({piece:"Nouvelle pièce de rechange",warehouse:"Créer un entrepôt",location:"Créer un emplacement",category:"Créer une catégorie",entry:"Entrée de stock"})[formType]}</h3><button type="button" onClick={() => setFormType("")}><X/></button></div>
      {formType === "piece" && <div className="sp-formGrid">
        <label>Code / Référence *<input required value={form.reference} onChange={e => setForm({...form,reference:e.target.value})}/></label>
        <label>Désignation *<input required value={form.designation} onChange={e => setForm({...form,designation:e.target.value})}/></label>
        <label>Catégorie<select value={form.categorie_id} onChange={e => setForm({...form,categorie_id:e.target.value})}><option value="">Sans catégorie</option>{(data?.categories || []).map(c => <option key={c.id} value={c.id}>{c.nom}</option>)}</select></label>
        <label>Fabricant<input value={form.fabricant} onChange={e => setForm({...form,fabricant:e.target.value})}/></label>
        <label>Référence fabricant<input value={form.ref_fabricant} onChange={e => setForm({...form,ref_fabricant:e.target.value})}/></label>
        <label>Modèle<input value={form.modele} onChange={e => setForm({...form,modele:e.target.value})}/></label>
        <label>Unité de mesure<select value={form.unite} onChange={e => setForm({...form,unite:e.target.value})}>{["Pièce","Kit","Mètre","Litre","Kg","Boîte"].map(v => <option key={v}>{v}</option>)}</select></label>
        <label>Stock minimum<input type="number" min="0" step="0.001" value={form.stock_min} onChange={e => setForm({...form,stock_min:Number(e.target.value)})}/></label>
        <label>Prix de vente unitaire (DA)<input type="number" min="0" step="0.01" value={form.prix_vente} onChange={e => setForm({...form,prix_vente:Number(e.target.value)})}/></label>
        <label>Criticité<select value={form.criticite} onChange={e => setForm({...form,criticite:e.target.value})}>{["Haute","Moyenne","Basse"].map(v => <option key={v}>{v}</option>)}</select></label>
        <div className="full"><strong>Unités concernées *</strong><div className="sp-unitChoices">{units.map(u => <label key={u}><input type="checkbox" checked={form.units.includes(u)} onChange={e => setForm({...form,units:e.target.checked?[...form.units,u]:form.units.filter(x=>x!==u)})}/>{u}</label>)}</div></div>
        <div className="full"><strong>Équipements compatibles</strong><div className="sp-unitChoices">{(data?.machines || []).map(m => <label key={m.tag}><input type="checkbox" checked={form.machine_tags.includes(m.tag)} onChange={e => setForm({...form,machine_tags:e.target.checked?[...form.machine_tags,m.tag]:form.machine_tags.filter(t=>t!==m.tag)})}/>{m.tag}</label>)}</div><small>La compatibilité non déclarée affichera un avertissement, sans bloquer la demande.</small></div>
      </div>}
      {formType === "warehouse" && <div className="sp-formGrid">
        <label>Code entrepôt *<input required value={form.code} onChange={e => setForm({...form,code:e.target.value})}/></label>
        <label>Nom *<input required value={form.nom} onChange={e => setForm({...form,nom:e.target.value})}/></label>
        <label>Responsable magasin<input value={form.responsable_nom} onChange={e => setForm({...form,responsable_nom:e.target.value})}/></label>
        <label className="full">Description<textarea value={form.description} onChange={e => setForm({...form,description:e.target.value})}/></label>
        <div className="full"><strong>Unités associées</strong><div className="sp-unitChoices">{units.map(u => <label key={u}><input type="checkbox" checked={form.units.includes(u)} onChange={e => setForm({...form,units:e.target.checked?[...form.units,u]:form.units.filter(x=>x!==u)})}/>{u}</label>)}</div></div>
      </div>}
      {formType === "location" && <div className="sp-formGrid"><label>Entrepôt *<select required value={form.magasin_id} onChange={e => setForm({...form,magasin_id:e.target.value})}><option value="">Choisir...</option>{(data?.warehouses || []).map(w => <option key={w.id} value={w.id}>{w.nom}</option>)}</select></label><label>Code *<input required value={form.code} onChange={e => setForm({...form,code:e.target.value})}/></label><label>Nom emplacement *<input required value={form.nom} onChange={e => setForm({...form,nom:e.target.value})}/></label></div>}
      {formType === "category" && <div className="sp-formGrid"><label>Nom catégorie *<input required value={form.nom} onChange={e => setForm({...form,nom:e.target.value})}/></label><label>Catégorie parente<select value={form.parent_id} onChange={e => setForm({...form,parent_id:e.target.value})}><option value="">Aucune</option>{(data?.categories || []).map(c => <option key={c.id} value={c.id}>{c.nom}</option>)}</select></label></div>}
      {formType === "entry" && <div className="sp-formGrid"><label>Pièce *<select required value={form.piece_id} onChange={e => setForm({...form,piece_id:e.target.value})}><option value="">Choisir...</option>{(data?.pieces || []).map(p => <option key={p.id} value={p.id}>{p.reference} — {p.designation}</option>)}</select></label><label>Entrepôt *<select required value={form.magasin_id} onChange={e => setForm({...form,magasin_id:e.target.value})}><option value="">Choisir...</option>{(data?.warehouses || []).map(w => <option key={w.id} value={w.id}>{w.nom}</option>)}</select></label><label>Emplacement<select value={form.emplacement_id} onChange={e => setForm({...form,emplacement_id:e.target.value})}><option value="">Non défini</option>{(data?.locations || []).filter(l => String(l.magasin_id)===String(form.magasin_id)).map(l => <option key={l.id} value={l.id}>{l.code} — {l.nom}</option>)}</select></label><label>Quantité *<input required type="number" min="0.001" step="0.001" value={form.quantite} onChange={e => setForm({...form,quantite:Number(e.target.value)})}/></label><label>Prix de vente unitaire (DA)<input type="number" min="0" step="0.01" value={form.prix_vente} onChange={e => setForm({...form,prix_vente:Number(e.target.value)})}/></label><label>Motif<input value={form.motif} onChange={e => setForm({...form,motif:e.target.value})}/></label></div>}
      {error && <div className="sp-error">{error}</div>}
      <div className="sp-modalActions"><button type="button" className="sp-btn" onClick={() => setFormType("")}>Annuler</button><button type="submit" className="sp-primary" disabled={busy}><Save size={14}/>{busy?"Enregistrement…":"Enregistrer"}</button></div>
    </form></div>}
    {focusedPieceId && <div className="sp-notice"><QrCode size={15}/> Pièce ouverte depuis son QR Code. <button className="sp-btn" onClick={() => { setFocusedPieceId(""); const url = new URL(window.location.href); url.searchParams.delete("piece"); window.history.replaceState({}, "", url.toString()); }}>Afficher tout le catalogue</button></div>}
    {freeRequestOpen && <div className="sp-modalBack"><form className="sp-modal" onSubmit={async e => { e.preventDefault(); if (!freeRequest.magasin_id || !freeRequest.items.length) return; setBusy(true); setError(""); try { await api("/api/stock/requests", { method: "POST", body: JSON.stringify({ unite: freeUnit, magasin_id: Number(freeRequest.magasin_id), items: freeRequest.items.map(item => ({ piece_id: item.piece_id, quantite: item.quantite })), commentaire: freeComment }) }); setFreeRequestOpen(false); setNotice("Demande libre envoyée au superviseur."); await load(); } catch (err) { setError(err.message); } finally { setBusy(false); } }}>
      <div className="sp-modalHead"><h3>Nouvelle demande libre</h3><button type="button" onClick={() => setFreeRequestOpen(false)}><X/></button></div>
      <div className="sp-formGrid"><label>Unité concernée<select required value={freeUnit} onChange={e => { setFreeUnit(e.target.value); setFreeRequest({ magasin_id: "", items: [] }); }}><option value="">Choisir...</option>{units.map(u => <option key={u} value={u}>{u}</option>)}</select></label><label className="full">Commentaire<textarea value={freeComment} onChange={e => setFreeComment(e.target.value)} /></label></div>
      <StockRequestPicker unit={freeUnit} api={api} onChange={setFreeRequest} label="Pièces demandées" />
      <div className="sp-modalActions"><button type="button" className="sp-btn" onClick={() => setFreeRequestOpen(false)}>Annuler</button><button className="sp-primary" type="submit" disabled={busy || !freeRequest.items.length}>Envoyer la demande</button></div>
    </form></div>}
    {selectedVoucher && <div className="sp-printOnly"><h1>Bon de sortie · {selectedVoucher.numero}</h1><p>Demande {selectedVoucher.demande_id} · WO {selectedVoucher.wo || "—"} · PM {selectedVoucher.pm_programmee_id || "—"}</p><p>Demandeur: {selectedVoucher.demandeur_nom} · Approbateur: {selectedVoucher.approbateur_nom} · Magasinier: {selectedVoucher.magasinier_nom}</p><p>Date: {new Date(selectedVoucher.date_sortie).toLocaleString("fr-DZ")}</p><table><thead><tr><th>Référence</th><th>Désignation</th><th>Quantité</th><th>Prix unitaire</th><th>Coût</th></tr></thead><tbody>{(data?.voucherLines || []).filter(l=>String(l.bon_sortie_id)===String(selectedVoucher.id)).map(l=><tr key={l.id}><td>{l.reference_piece}</td><td>{l.designation}</td><td>{qty(l.quantite)}</td><td>{money(l.prix_vente_unitaire)}</td><td>{money(l.cout_ligne)}</td></tr>)}</tbody></table><h3>Total: {money(selectedVoucher.cout_total)}</h3></div>}
  </div>;
}
