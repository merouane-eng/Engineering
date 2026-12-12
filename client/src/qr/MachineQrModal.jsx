import React, { useEffect, useState } from "react";
import { qrDataUrl, machineUrl } from "./qrModel.js";
import { localisationName } from "../locationModel.js";
import { printLabels } from "./QrPrintPanel.jsx";
import "./qr.css";

/* QR code d'une machine : affichage, téléchargement PNG (avec nom et TAG), impression. */
export default function MachineQrModal({ machine, onClose }) {
  const [src, setSrc] = useState("");
  useEffect(() => { qrDataUrl(machine.tag).then(setSrc).catch(() => setSrc("")); }, [machine.tag]);

  const download = async () => {
    const img = new Image(); img.src = src; await img.decode();
    const canvas = document.createElement("canvas"); const W = 700, H = 860;
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(img, 50, 40, 600, 600);
    ctx.fillStyle = "#000"; ctx.textAlign = "center";
    ctx.font = "bold 54px Arial"; ctx.fillText(machine.tag, W / 2, 712);
    ctx.font = "30px Arial"; ctx.fillText(String(machine.designation || "").slice(0, 40), W / 2, 760);
    ctx.font = "24px Arial"; ctx.fillStyle = "#444"; ctx.fillText(localisationName(machine.unite, { withSite: true }), W / 2, 805);
    const link = document.createElement("a"); link.download = "QR_" + machine.tag + ".png"; link.href = canvas.toDataURL("image/png"); link.click();
  };

  return <div className="modalBack" onClick={e => e.target === e.currentTarget && onClose()}>
    <div className="modal qr-modal">
      <div className="modalHead"><h3>QR code — {machine.tag}</h3><button type="button" className="iconButton" onClick={onClose}>✕</button></div>
      <div className="qr-single">
        {src ? <img src={src} alt={"QR code " + machine.tag} /> : <div className="qr-wait">Génération…</div>}
        <strong>{machine.tag}</strong><span>{machine.designation || ""}</span><small>{localisationName(machine.unite, { withSite: true })}</small>
        <code>{machineUrl(machine.tag)}</code>
      </div>
      <div className="modalActions">
        <button type="button" onClick={onClose}>Fermer</button>
        <button type="button" className="secondary" disabled={!src} onClick={download}>Télécharger PNG</button>
        <button type="button" className="primary" disabled={!src} onClick={() => printLabels([machine], "large")}>Imprimer</button>
      </div>
    </div>
  </div>;
}
