// Remplace iconv-lite (utilisé par body-parser d'Express) sur Workers :
// le bundle Cloudflare désactive son module "streams" et le paquet plante au démarrage.
// Express n'utilise que encodingExists, getDecoder et decode : TextDecoder suffit.
function decoderFor(encoding) {
  return new TextDecoder(String(encoding || "utf-8").toLowerCase());
}

export function encodingExists(encoding) {
  try { decoderFor(encoding); return true; } catch { return false; }
}

export function getDecoder(encoding) {
  const decoder = decoderFor(encoding);
  return {
    write: chunk => decoder.decode(chunk, { stream: true }),
    end: () => decoder.decode() || undefined,
  };
}

export function decode(buffer, encoding) {
  return decoderFor(encoding).decode(buffer);
}

export default { encodingExists, getDecoder, decode };
