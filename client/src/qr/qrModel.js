import QRCode from "qrcode";

/* Le QR code d'une machine contient le lien de sa fiche : <adresse de l'application>/?m=<TAG>.
   Calculé à partir du TAG : chaque machine, même nouvelle, a son QR sans rien enregistrer. */
export const machineUrl = (tag, origin = window.location.origin) => origin + "/?m=" + encodeURIComponent(String(tag || "").trim());

export const scannedTag = (search = window.location.search) => {
  const value = new URLSearchParams(search).get("m");
  return value ? value.trim().slice(0, 80) : "";
};

export const clearScanFromUrl = () => {
  const url = new URL(window.location.href);
  url.searchParams.delete("m");
  window.history.replaceState(null, "", url.pathname + (url.search || "") + url.hash);
};

const cache = new Map();
export async function qrDataUrl(tag) {
  const url = machineUrl(tag);
  if (!cache.has(url)) cache.set(url, QRCode.toDataURL(url, { errorCorrectionLevel: "Q", margin: 1, width: 640, color: { dark: "#000000", light: "#ffffff" } }));
  return cache.get(url);
}

// Texte lu par le scanner → TAG machine. Accepte le lien d'un QR Engineering (?m=TAG) ou un TAG brut.
export const tagFromScan = text => {
  const value = String(text || "").trim();
  if (!value) return "";
  try {
    const url = new URL(value);
    const tag = url.searchParams.get("m");
    return tag ? tag.trim().slice(0, 80) : "";
  } catch { /* pas une URL */ }
  return /^[A-Za-z0-9][A-Za-z0-9._\/-]{1,79}$/.test(value) ? value : "";
};
