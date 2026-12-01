import React, { useEffect, useId, useRef, useState } from "react";
import { Barcode, Search } from "lucide-react";
import { normAccess } from "./accessPolicy.js";
import { readStockEquipmentLink } from "./stockEquipmentLink.js";
import { supportsStockProTest } from "./stockProAvailability.js";

const noMatch = "Aucun article ou équipement accessible ne correspond à ce code.";

function findScanTarget(raw, data, inventory) {
  const equipmentId = readStockEquipmentLink(raw);
  const code = normAccess(raw);
  if (!code) return null;
  if (equipmentId && !supportsStockProTest(new URL(raw).hostname)) return null;
  const equipment = inventory.error ? null : inventory.equipment.find(row =>
    equipmentId ? String(row.id) === equipmentId : normAccess(row.tag) === code
  );
  if (equipment) return ["equipment", "", equipment.id];
  if (equipmentId) return null;
  const part = data.engineeringParts.find(row => normAccess(row.reference) === code);
  if (part) return ["items", part.reference];
  const item = data.items.find(row => [row.barcode, row.code].some(value => normAccess(value) === code));
  return item ? ["items", item.code, "", "simulation"] : null;
}

function cameraError(error) {
  switch (error?.name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
    case "SecurityError":
      return "Accès à la caméra refusé. Autorisez-le dans les réglages du navigateur.";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "Aucune caméra détectée sur cet appareil.";
    case "NotReadableError":
    case "TrackStartError":
      return "La caméra est indisponible ou utilisée par une autre application.";
    default:
      return "Impossible de démarrer ou de lire la caméra. Réessayez ou saisissez le code.";
  }
}

function releaseCamera(session) {
  if (!session) return;
  window.clearTimeout(session.timer);
  try { session.controls?.stop(); } catch {}
  session.stream?.getTracks().forEach(track => {
    track.removeEventListener("ended", session.onEnded);
    track.stop();
  });
  session.video.pause();
  session.video.srcObject = null;
  session.video.remove();
}

async function createNativeDetector() {
  const Detector = window.BarcodeDetector;
  if (typeof Detector !== "function") return null;
  try {
    const formats = await Detector.getSupportedFormats?.();
    if (Array.isArray(formats) && !formats.includes("qr_code")) return null;
    return new Detector();
  } catch {
    return null;
  }
}

export default function StockProScanner({data, navigate, inventory}) {
  const [code, setCode] = useState("");
  const [phase, setPhase] = useState("idle");
  const [error, setError] = useState("");
  const cameraArea = useRef(null);
  const camera = useRef(null);
  const current = useRef({data, navigate, inventory});
  current.current = {data, navigate, inventory};
  const inputHintId = useId();
  const cameraOpen = phase !== "idle";
  const cameraSupported = window.isSecureContext && typeof navigator.mediaDevices?.getUserMedia === "function";

  function stopCamera() {
    const session = camera.current;
    camera.current = null;
    releaseCamera(session);
    setPhase("idle");
  }

  useEffect(() => {
    const stopWhileHidden = () => {
      if (document.hidden && camera.current) stopCamera();
    };
    document.addEventListener("visibilitychange", stopWhileHidden);
    return () => {
      document.removeEventListener("visibilitychange", stopWhileHidden);
      const session = camera.current;
      camera.current = null;
      releaseCamera(session);
    };
  }, []);

  function openResult(value, fromCamera) {
    const raw = String(value ?? "").trim();
    const props = current.current;
    if (!raw || props.inventory.loading) return false;
    const target = findScanTarget(raw, props.data, props.inventory);
    if (!target) {
      if (!fromCamera || camera.current?.lastUnknown !== raw) {
        if (fromCamera && camera.current) camera.current.lastUnknown = raw;
        setCode(raw);
        setError(noMatch);
      }
      return false;
    }
    setError("");
    stopCamera();
    props.navigate(...target);
    return true;
  }

  async function startCamera() {
    if (!cameraSupported || camera.current || inventory.loading) return;
    const video = document.createElement("video");
    video.className = "stock-pro-video";
    video.muted = true;
    video.playsInline = true;
    video.setAttribute("aria-label", "Aperçu de la caméra");
    cameraArea.current.append(video);
    const session = {video};
    camera.current = session;
    setPhase("opening");
    setError("");
    const active = () => camera.current === session;
    const fail = reason => {
      if (!active()) return;
      stopCamera();
      setError(cameraError(reason));
    };

    async function useFallback() {
      const { BrowserMultiFormatReader } = await import("@zxing/browser");
      if (!active()) return;
      const reader = new BrowserMultiFormatReader();
      setPhase("scanning");
      const controls = reader.scan(video, (result, _reason, scanner) => {
        if (!active() || !result) return;
        session.controls = scanner;
        openResult(result.getText(), true);
      }, reason => { if (reason) fail(reason); });
      if (active()) session.controls = controls;
      else controls.stop();
    }

    async function useNative(detector) {
      let failures = 0;
      setPhase("scanning");
      const scan = async () => {
        if (!active()) return;
        if (video.readyState >= 2) {
          try {
            const results = await detector.detect(video);
            if (!active()) return;
            failures = 0;
            if (results.some(result => openResult(result.rawValue, true))) return;
          } catch (reason) {
            if (!active()) return;
            if (reason?.name === "NotSupportedError") {
              void useFallback().catch(fail);
              return;
            }
            if (++failures >= 3) {
              fail(reason);
              return;
            }
          }
        }
        session.timer = window.setTimeout(scan, 180);
      };
      await scan();
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {facingMode: {ideal: "environment"}}, audio: false
      });
      if (!active()) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      session.stream = stream;
      session.onEnded = () => fail({name: "NotReadableError"});
      stream.getVideoTracks().forEach(track => track.addEventListener("ended", session.onEnded));
      video.srcObject = stream;
      await video.play();
      if (!active()) return;
      const detector = await createNativeDetector();
      if (!active()) return;
      if (detector) await useNative(detector);
      else await useFallback();
    } catch (reason) {
      fail(reason);
    }
  }

  return <div className="stock-pro-card">
    {inventory.error && <p className="formError" role="alert">{inventory.error}</p>}
    {error && <p className="formError" role="alert">{error}</p>}
    <form className="stock-pro-toolbar" onSubmit={event => {event.preventDefault();openResult(code, false);}}>
      <label className="stock-pro-field"><span>Code-barres, référence ou tag</span>
        <input value={code} onChange={event => {setCode(event.target.value);setError("");}} required
          aria-describedby={inputHintId} autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="search" /></label>
      <button type="submit" className="primary stock-button" disabled={inventory.loading}>
        <Search size={17} aria-hidden="true" /> Rechercher
      </button>
      {cameraSupported && <button type="button" className="secondary stock-button" disabled={!cameraOpen && inventory.loading}
        onClick={cameraOpen ? stopCamera : startCamera}>
        <Barcode size={18} aria-hidden="true" /> {cameraOpen ? "Arrêter la caméra" : "Ouvrir la caméra"}
      </button>}
    </form>
    <p id={inputHintId}>Saisissez ou collez un code, ou utilisez un lecteur USB.</p>
    {phase === "opening" && <p role="status">Demande d’accès à la caméra…</p>}
    {phase === "scanning" && <p role="status">Cadrez le code QR ou le code-barres.</p>}
    {!cameraSupported && !window.isSecureContext && <p>La caméra nécessite une connexion HTTPS.</p>}
    <div ref={cameraArea} hidden={!cameraOpen} />
  </div>;
}
