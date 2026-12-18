// Sons de notification générés (aucun fichier audio) : doux pour une info, marqué pour une alerte.
let ctx = null;
const audio = () => { try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); return ctx; } catch { return null; } };
export const unlockAudio = () => { const c = audio(); if (c && c.state === "suspended") c.resume().catch(() => {}); };
const tone = (c, freq, start, dur, type = "sine", gain = 0.18) => {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, c.currentTime + start);
  g.gain.setValueAtTime(0.0001, c.currentTime + start);
  g.gain.exponentialRampToValueAtTime(gain, c.currentTime + start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  o.connect(g).connect(c.destination); o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.05);
};
export function playNotificationSound(level = "info") {
  const c = audio(); if (!c) return;
  if (c.state === "suspended") c.resume().catch(() => {});
  if (level === "stock") {
    // Son spécial Stock : carillon fort et répété (deux montées rapides puis accord tenu), reconnaissable entre tous.
    const v = 0.32;
    [0, 0.5].forEach(t0 => { [523, 659, 784, 1046].forEach((f, i) => { tone(c, f, t0 + i * 0.09, 0.16, "square", v * 0.7); tone(c, f * 2, t0 + i * 0.09, 0.12, "sine", v * 0.35); }); });
    [1046, 1318, 1568].forEach(f => tone(c, f, 1.05, 0.7, "triangle", v * 0.6));
    tone(c, 523, 1.05, 0.7, "sawtooth", v * 0.25);
    return;
  }
  // Confirmation d'enregistrement : « ding » court et clair (montée de quinte) ; suppression : deux notes descendantes.
  if (level === "saved") { tone(c, 880, 0, 0.12, "sine", 0.22); tone(c, 1318, 0.09, 0.28, "sine", 0.22); tone(c, 1760, 0.09, 0.22, "triangle", 0.06); return; }
  if (level === "deleted") { tone(c, 659, 0, 0.14, "triangle", 0.18); tone(c, 494, 0.12, 0.24, "triangle", 0.18); return; }
  if (level === "alert") { tone(c, 880, 0, 0.16, "square", 0.12); tone(c, 660, 0.2, 0.16, "square", 0.12); tone(c, 880, 0.4, 0.28, "square", 0.12); }
  else if (level === "action") { tone(c, 587, 0, 0.18, "triangle"); tone(c, 784, 0.18, 0.18, "triangle"); tone(c, 988, 0.36, 0.3, "triangle"); }
  else { tone(c, 784, 0, 0.18); tone(c, 1046, 0.16, 0.32); }
}
