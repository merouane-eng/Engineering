import React, { useEffect, useRef, useState } from "react";
import { Camera, ImageUp, ScanLine, X } from "lucide-react";
import { tagFromScan } from "./qrModel.js";

// Scanner intégré : caméra arrière, BarcodeDetector si disponible, sinon jsQR.
export default function QrScanner({ onResult, onClose }) {
  const video = useRef(null);
  const canvas = useRef(null);
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState("");
  const [manual, setManual] = useState("");
  const done = useRef(false);

  const handleText = text => {
    if (done.current) return;
    const tag = tagFromScan(text);
    if (!tag) { setInvalid(String(text).slice(0, 60)); return; }
    done.current = true;
    if (navigator.vibrate) navigator.vibrate(60);
    onResult(tag);
  };

  useEffect(() => {
    let stream, frame, stopped = false, detector = null, jsQR = null;
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setError("camera"); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (stopped) { stream.getTracks().forEach(t => t.stop()); return; }
        video.current.srcObject = stream;
        await video.current.play().catch(() => {});
        if ("BarcodeDetector" in window) {
          try { const formats = await window.BarcodeDetector.getSupportedFormats(); if (formats.includes("qr_code")) detector = new window.BarcodeDetector({ formats: ["qr_code"] }); } catch { detector = null; }
        }
        if (!detector) jsQR = (await import("jsqr")).default;
        const tick = async () => {
          if (stopped || done.current) return;
          const v = video.current;
          if (v && v.readyState >= 2 && v.videoWidth) {
            try {
              if (detector) {
                const codes = await detector.detect(v);
                if (codes[0]?.rawValue) handleText(codes[0].rawValue);
              } else {
                const c = canvas.current, scale = Math.min(1, 640 / v.videoWidth);
                c.width = Math.round(v.videoWidth * scale); c.height = Math.round(v.videoHeight * scale);
                const ctx = c.getContext("2d", { willReadFrequently: true });
                ctx.drawImage(v, 0, 0, c.width, c.height);
                const img = ctx.getImageData(0, 0, c.width, c.height);
                const code = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
                if (code?.data) handleText(code.data);
              }
            } catch { /* image suivante */ }
          }
          frame = requestAnimationFrame(tick);
        };
        tick();
      } catch { setError("camera"); }
    };
    start();
    return () => { stopped = true; cancelAnimationFrame(frame); stream?.getTracks().forEach(t => t.stop()); };
  }, []);

  const fromPhoto = async file => {
    if (!file) return;
    try {
      const jsQR = (await import("jsqr")).default;
      const bitmap = await createImageBitmap(file);
      const c = canvas.current, scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
      c.width = Math.round(bitmap.width * scale); c.height = Math.round(bitmap.height * scale);
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(bitmap, 0, 0, c.width, c.height);
      const img = ctx.getImageData(0, 0, c.width, c.height);
      const code = jsQR(img.data, img.width, img.height);
      if (code?.data) handleText(code.data); else setInvalid("photo");
    } catch { setInvalid("photo"); }
  };

  return <div className="qrScanBack" role="dialog" aria-modal="true" aria-label="Scanner un QR code">
    <div className="qrScan">
      <header><span><ScanLine/> <strong>Scanner un QR code machine</strong></span><button type="button" aria-label="Fermer" onClick={onClose}><X/></button></header>
      {!error ? <div className="qrScanView"><video ref={video} playsInline muted/><i className="qrScanFrame"/><small>Placez le QR code dans le cadre</small></div>
        : <div className="qrScanError"><Camera/><p>Caméra indisponible. Autorisez l'accès à la caméra dans le navigateur, ou prenez une photo du QR code.</p></div>}
      <canvas ref={canvas} hidden/>
      {invalid && <div className="qrScanInvalid">{invalid === "photo" ? "Aucun QR code lisible sur cette photo." : "Ce QR code n'est pas un QR machine SOPHAL APEX."}</div>}
      <div className="qrScanTools">
        <label className="qrScanPhoto"><ImageUp/> <span>Photo du QR code</span><input type="file" accept="image/*" capture="environment" onChange={e => fromPhoto(e.target.files?.[0])}/></label>
        <form onSubmit={e => { e.preventDefault(); handleText(manual); }}><input value={manual} onChange={e => setManual(e.target.value)} placeholder="Ou saisir le TAG machine"/><button type="submit">Ouvrir</button></form>
      </div>
    </div>
  </div>;
}
