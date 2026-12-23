// Planches A4 d'étiquettes QR (machines et pièces), ouvertes dans une fenêtre dédiée :
// dimensions fixes en millimètres, QR toujours carré et net, une page A4 = un bloc (pas de coupure).
import { translateText } from "../i18nLookup.js";
import { uiLang } from "../projects/projectI18n.js";
import { openPrintWindow, loadCompany, esc } from "../print/printDocs.js";

const PAGE = { w: 210, h: 297, margin: 8, gap: 3 };
// Tailles proposées : colonnes × lignes par page A4.
export const LABEL_SIZES = {
  xs: { label: "Mini · 40 par page", cols: 5, rows: 8 },
  small: { label: "Petite · 24 par page", cols: 4, rows: 6 },
  medium: { label: "Moyenne · 12 par page", cols: 3, rows: 4 },
  large: { label: "Grande · 6 par page", cols: 2, rows: 3 },
  xl: { label: "Très grande · 2 par page", cols: 1, rows: 2 }
};

/* Dimensions d'une étiquette et de son QR (mm) pour une taille donnée. */
export function labelGeometry(size, kind = "machine") {
  const s = LABEL_SIZES[size] || LABEL_SIZES.medium;
  const w = (PAGE.w - 2 * PAGE.margin - (s.cols - 1) * PAGE.gap) / s.cols;
  const h = (PAGE.h - 2 * PAGE.margin - (s.rows - 1) * PAGE.gap) / s.rows;
  const scale = Math.min(w / 62, h / 66); // 1 = étiquette moyenne
  const pad = Math.max(1.4, 2.6 * scale);
  const head = kind === "machine" ? Math.max(4.5, 7.5 * scale) : Math.max(3.5, 5.5 * scale);
  const text = (kind === "machine" ? 13.5 : 11) * scale;
  const qr = Math.max(14, Math.min(w - 2 * pad, h - 2 * pad - head - text));
  return { ...s, w, h, pad, head, qr, scale, perPage: s.cols * s.rows };
}
export const sizeHint = (size, kind) => { const g = labelGeometry(size, kind); return "QR " + (g.qr / 10).toFixed(1).replace(".", ",") + " cm"; };

const css = (g, kind) => {
  const f = v => (v * g.scale).toFixed(2) + "pt";
  return `
  @page{size:A4 portrait;margin:0}
  *{box-sizing:border-box}
  html,body{margin:0;background:#e9edf2;font-family:"Segoe UI",Roboto,Arial,sans-serif;color:#0f1b2d;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .toolbar{position:sticky;top:0;z-index:5;display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;padding:10px;background:#0f1b2d;color:#fff;font-size:13px}
  .toolbar button{border:0;border-radius:8px;padding:8px 16px;font-weight:600;cursor:pointer;background:#2f6bff;color:#fff}.toolbar button.alt{background:#fff;color:#0f1b2d}
  .page{width:210mm;height:297mm;margin:12px auto;padding:${PAGE.margin}mm;background:#fff;box-shadow:0 4px 24px rgba(15,27,45,.12);overflow:hidden;
    display:grid;grid-template-columns:repeat(${g.cols},${g.w.toFixed(2)}mm);grid-template-rows:repeat(${g.rows},${g.h.toFixed(2)}mm);gap:${PAGE.gap}mm}
  .lbl{position:relative;display:flex;flex-direction:column;align-items:center;width:${g.w.toFixed(2)}mm;height:${g.h.toFixed(2)}mm;padding:${g.pad.toFixed(2)}mm;
    border:0.35mm solid #1f2a3a;border-radius:${Math.max(1.5, 3 * g.scale).toFixed(2)}mm;overflow:hidden;background:#fff}
  .lbl.blank{border:0.25mm dashed #d5dbe3}
  .hd{display:flex;align-items:center;justify-content:space-between;gap:1.5mm;width:100%;height:${g.head.toFixed(2)}mm;flex:0 0 auto;padding-bottom:${(0.8 * g.scale).toFixed(2)}mm;border-bottom:0.25mm solid #d5dbe3}
  .hd .brand{display:flex;align-items:center;gap:1.2mm;min-width:0;height:100%}
  .hd img{max-height:100%;max-width:${(18 * g.scale).toFixed(2)}mm;object-fit:contain}
  .hd .co{font-size:${f(6.5)};font-weight:700;color:#334155;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .hd .mono{height:100%;aspect-ratio:1;border-radius:1mm;background:#0f4c81;color:#fff;display:grid;place-items:center;font-weight:800;font-size:${f(7)}}
  .hd .unit{flex:0 0 auto;padding:${(0.5 * g.scale).toFixed(2)}mm ${(1.6 * g.scale).toFixed(2)}mm;border-radius:99px;background:#0f1b2d;color:#fff;font-size:${f(7)};font-weight:800;letter-spacing:.2pt}
  .hd .kind{font-size:${f(6)};font-weight:800;letter-spacing:.8pt;color:#64748b;text-transform:uppercase}
  .qr{flex:1 1 auto;display:flex;align-items:center;justify-content:center;width:100%;min-height:0}
  .qr img{width:${g.qr.toFixed(2)}mm;height:${g.qr.toFixed(2)}mm;image-rendering:pixelated;display:block}
  .tx{width:100%;text-align:center;flex:0 0 auto;line-height:1.15}
  .code{font-size:${f(kind === "machine" ? 13 : 11.5)};font-weight:800;letter-spacing:.3pt;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .name{font-size:${f(7.5)};font-weight:600;color:#1f2a3a;display:-webkit-box;-webkit-line-clamp:${g.scale < .75 ? 1 : 2};-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
  .meta{font-size:${f(6.5)};color:#5b6b80;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  ${g.scale < .7 ? ".hd .co{display:none}.meta{display:none}" : ""}
  @media print{html,body{background:#fff}.toolbar{display:none}.page{margin:0;box-shadow:none;break-after:page;page-break-after:always}.page:last-child{break-after:auto;page-break-after:auto}}`;
};

const machineLabel = (it, company, logo) => `<div class="lbl">
  <div class="hd"><span class="brand">${logo ? `<img src="${esc(logo)}" alt=""/>` : `<span class="mono">${esc((company.nom || "E").slice(0, 1).toUpperCase())}</span>`}<span class="co">${esc(company.nom || "")}</span></span>${it.unit ? `<span class="unit">${esc(it.unit)}</span>` : ""}</div>
  <div class="qr"><img src="${it.qr}" alt=""/></div>
  <div class="tx"><div class="code">${esc(it.code)}</div>${it.name ? `<div class="name">${esc(it.name)}</div>` : ""}${it.meta ? `<div class="meta">${esc(it.meta)}</div>` : ""}</div></div>`;
const partLabel = it => `<div class="lbl">
  <div class="hd"><span class="kind">${esc(translateText("Pièce de rechange"))}</span></div>
  <div class="qr"><img src="${it.qr}" alt=""/></div>
  <div class="tx"><div class="code">${esc(it.code)}</div>${it.name ? `<div class="name">${esc(it.name)}</div>` : ""}${it.meta ? `<div class="meta">${esc(it.meta)}</div>` : ""}</div></div>`;

/* items : [{code, name, meta, unit, qr (data URL)}] ou qrFor(item) → data URL ; copies : exemplaires par étiquette ;
   skip : emplacements déjà utilisés au début de la première planche (planche entamée). */
export async function printQrLabels({ kind = "machine", items, qrFor, size = "medium", copies = 1, skip = 0, title }) {
  const w = openPrintWindow(title || "Étiquettes QR");
  if (!w) { window.alert("Autorisez les fenêtres pop-up pour imprimer les étiquettes."); return; }
  try {
    const g = labelGeometry(size, kind);
    // La fenêtre est ouverte avant tout calcul (sinon le navigateur bloque la pop-up).
    if (qrFor) { const codes = await Promise.all(items.map(it => qrFor(it))); items = items.map((it, i) => ({ ...it, qr: codes[i] })); }
    const company = kind === "machine" ? await loadCompany() : {};
    const n = Math.max(1, Math.min(20, Math.round(Number(copies) || 1)));
    const cells = [...Array(Math.max(0, Math.min(g.perPage - 1, Math.round(Number(skip) || 0)))).fill(null), ...items.flatMap(it => Array(n).fill(it))];
    const pages = [];
    for (let i = 0; i < cells.length; i += g.perPage) pages.push(cells.slice(i, i + g.perPage));
    const body = pages.map(p => `<section class="page">${p.map(it => !it ? `<div class="lbl blank"></div>` : kind === "machine" ? machineLabel(it, company, company.logo) : partLabel(it)).join("")}</section>`).join("");
    const label = items.length + " étiquette(s)" + (n > 1 ? " × " + n : "") + " · " + pages.length + " page(s) A4 · " + (LABEL_SIZES[size]?.label || "");
    const heading = translateText(title || "Étiquettes QR");
    w.document.open();
    w.document.write(`<!doctype html><html lang="${uiLang()}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(heading)}</title><style>${css(g, kind)}</style></head><body>
      <div class="toolbar"><span>${esc(translateText(label))}</span><button type="button" onclick="window.print()">${esc(translateText("Imprimer / PDF"))}</button><button type="button" class="alt" onclick="window.close()">${esc(translateText("Fermer"))}</button></div>
      ${body}
      <script>window.addEventListener("load",function(){Promise.all([].slice.call(document.images).map(function(i){return i.complete?0:new Promise(function(r){i.onload=i.onerror=r;});})).then(function(){setTimeout(function(){window.print();},300);});});</` + `script></body></html>`);
    w.document.close();
  } catch (e) { if (!w.closed) { w.document.open(); w.document.write(`<body style="font-family:Arial;padding:40px;color:#b42318">${esc(e.message || e)}</body>`); w.document.close(); } }
}
