import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Download, Printer, X } from "lucide-react";
import "./stockQrPrint.css";

const layout = {pageWidth: 210, pageHeight: 297, margin: 12, gap: 4, columns: 3, rows: 4, labelHeight: 62, qrSize: 35};
const labelsPerPage = layout.columns * layout.rows;

const translations = {
  fr: {
    title: "Aperçu des étiquettes QR", close: "Fermer", print: "Imprimer", download: "Télécharger le PDF",
    preparing: "Préparation du PDF…", retry: "Réessayer", previous: "Page précédente", next: "Page suivante",
    pdfError: "Le PDF n’a pas pu être préparé.", printError: "L’impression est indisponible. Téléchargez le PDF.",
    count: (labels, pages) => `${labels} étiquette${labels > 1 ? "s" : ""} · ${pages} page${pages > 1 ? "s" : ""} A4`
  },
  en: {
    title: "QR label preview", close: "Close", print: "Print", download: "Download PDF",
    preparing: "Preparing PDF…", retry: "Try again", previous: "Previous page", next: "Next page",
    pdfError: "The PDF could not be prepared.", printError: "Printing is unavailable. Download the PDF.",
    count: (labels, pages) => `${labels} label${labels > 1 ? "s" : ""} · ${pages} A4 page${pages > 1 ? "s" : ""}`
  }
};

function LabelPage({labels}) {
  return <div className="stock-qr-sheet-page">
    {labels.map(({id, tag, designation, site, location, qr}) => <div className="stock-qr-sheet-label" key={id}>
      <strong>{tag}</strong>
      <svg aria-hidden="true" viewBox={`0 0 ${qr.size} ${qr.size}`} shapeRendering="crispEdges">
        <rect width={qr.size} height={qr.size} fill="#fff" />
        <path d={qr.path} fill="#000" />
      </svg>
      {designation && <span>{designation}</span>}
      {(site || location) && <small>{[site, location].filter(Boolean).join(" · ")}</small>}
    </div>)}
  </div>;
}

export default function StockQrPrint({labels, locale, onClose}) {
  const dialog = useRef(null);
  const [page, setPage] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [pdfUrl, setPdfUrl] = useState("");
  const [pdfError, setPdfError] = useState(false);
  const [printError, setPrintError] = useState(false);
  const copy = translations[locale === "en-GB" ? "en" : "fr"];
  const pages = Math.ceil(labels.length / labelsPerPage);
  const getLabels = index => labels.slice(index * labelsPerPage, (index + 1) * labelsPerPage);
  const singleTag = labels.length === 1 ? String(labels[0].tag || "").replace(/[^a-z0-9_-]+/gi, "-").slice(0, 70) : "";
  const filename = singleTag ? `etiquette-qr-${singleTag}.pdf` : "etiquettes-qr-engineering.pdf";

  useEffect(() => {
    const panel = dialog.current;
    const focused = document.activeElement;
    document.body.classList.add("stock-qr-print-active");
    panel.showModal();
    return () => {
      panel.close();
      document.body.classList.remove("stock-qr-print-active");
      if (focused instanceof HTMLElement && focused.isConnected) focused.focus();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let objectUrl;
    setPdfUrl("");
    setPdfError(false);
    import("./stockQrPdf.js").then(({buildStockQrPdf}) => {
      if (cancelled) return;
      objectUrl = URL.createObjectURL(buildStockQrPdf(labels, layout));
      setPdfUrl(objectUrl);
    }).catch(() => {
      if (!cancelled) setPdfError(true);
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [labels, attempt]);

  function print() {
    setPrintError(false);
    try {
      window.print();
    } catch {
      setPrintError(true);
    }
  }

  return createPortal(<div id="stock-qr-print-preview" style={{
    "--stock-qr-label-height": layout.labelHeight + "mm",
    "--stock-qr-code-size": layout.qrSize + "mm",
    "--stock-qr-gap": layout.gap + "mm",
    "--stock-qr-columns": layout.columns
  }}>
    <dialog className="stock-qr-dialog" ref={dialog} aria-labelledby="stock-qr-print-title"
      onCancel={event => {event.preventDefault();onClose();}}>
      <header className="stock-qr-dialog-header">
        <div><h2 id="stock-qr-print-title">{copy.title}</h2><p>{copy.count(labels.length, pages)}</p></div>
        <button type="button" className="secondary stock-button" onClick={onClose}><X size={17} aria-hidden="true" /> {copy.close}</button>
      </header>
      <div className="stock-qr-preview">
        <LabelPage labels={getLabels(page)} />
      </div>
      {pages > 1 && <div className="stock-qr-pagination">
        <button type="button" className="secondary stock-button" aria-label={copy.previous}
          disabled={page === 0} onClick={() => setPage(value => value - 1)}><ChevronLeft size={18} aria-hidden="true" /></button>
        <span aria-live="polite">{page + 1} / {pages}</span>
        <button type="button" className="secondary stock-button" aria-label={copy.next}
          disabled={page === pages - 1} onClick={() => setPage(value => value + 1)}><ChevronRight size={18} aria-hidden="true" /></button>
      </div>}
      {pdfError && <p className="stock-qr-error" role="alert">{copy.pdfError}</p>}
      {printError && <p className="stock-qr-error" role="alert">{copy.printError}</p>}
      <footer className="stock-qr-dialog-actions">
        {pdfUrl
          ? <a className="secondary stock-button stock-qr-download" href={pdfUrl} download={filename}><Download size={17} aria-hidden="true" /> {copy.download}</a>
          : pdfError
            ? <button type="button" className="secondary stock-button" onClick={() => setAttempt(value => value + 1)}>{copy.retry}</button>
            : <span role="status">{copy.preparing}</span>}
        <button type="button" className="primary stock-button" onClick={print} disabled={typeof window.print !== "function"}>
          <Printer size={17} aria-hidden="true" /> {copy.print}
        </button>
      </footer>
    </dialog>
    <div className="stock-qr-paper" aria-hidden="true">
      {Array.from({length: pages}, (_, index) => <LabelPage key={index} labels={getLabels(index)} />)}
    </div>
  </div>, document.body);
}
