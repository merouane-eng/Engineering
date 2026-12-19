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
  // Signal d'enregistrement : un motif sonore propre à chaque module (voir saveConfirm/).
  if (level.startsWith("save:")) { playSaveSignature(c, level.slice(5)); return; }
  if (level === "alert") { tone(c, 880, 0, 0.16, "square", 0.12); tone(c, 660, 0.2, 0.16, "square", 0.12); tone(c, 880, 0.4, 0.28, "square", 0.12); }
  else if (level === "action") { tone(c, 587, 0, 0.18, "triangle"); tone(c, 784, 0.18, 0.18, "triangle"); tone(c, 988, 0.36, 0.3, "triangle"); }
  else { tone(c, 784, 0, 0.18); tone(c, 1046, 0.16, 0.32); }
}

// Motifs courts (< 0,7 s), reconnaissables par module.
function playSaveSignature(c, key) {
  const seq = (notes, type, gain, step = 0.09, dur = 0.2) => notes.forEach((f, i) => tone(c, f, i * step, dur, type, gain));
  switch (key) {
    case "wo":         tone(c, 1568, 0, 0.04, "square", 0.08); seq([523, 784], "triangle", 0.22, 0.1, 0.24); tone(c, 1046, 0.2, 0.32, "sine", 0.12); break; // clic d'atelier + montée
    case "pm":         seq([659, 831, 988, 1318], "sine", 0.2, 0.085, 0.26); break; // arpège majeur « planning tenu »
    case "machines":   seq([196, 294], "triangle", 0.26, 0.12, 0.3); tone(c, 587, 0.24, 0.34, "sine", 0.14); break; // ton grave « industriel »
    case "effectif":   seq([698, 880], "sine", 0.2, 0.14, 0.34); break; // deux notes douces
    case "operating":  seq([880, 988, 1108, 1318], "square", 0.06, 0.06, 0.07); tone(c, 1318, 0.26, 0.3, "sine", 0.16); break; // compteur qui défile
    case "stock":      tone(c, 1318, 0, 0.12, "triangle", 0.2); tone(c, 1760, 0.08, 0.4, "sine", 0.2); tone(c, 2637, 0.08, 0.25, "sine", 0.05); break; // « caisse »
    case "projets":    seq([587, 740, 880], "triangle", 0.18, 0.08, 0.2); tone(c, 1175, 0.26, 0.34, "sine", 0.12); break; // progression « jalon atteint »
    case "skills":     seq([1046, 1318, 1568, 2093], "sine", 0.14, 0.06, 0.22); break; // scintillement
    case "parametres": tone(c, 660, 0, 0.1, "sine", 0.18); tone(c, 660, 0.14, 0.22, "sine", 0.18); break; // double tic discret
    case "ia":         { const o = c.createOscillator(), g = c.createGain(); o.type = "sine"; o.frequency.setValueAtTime(600, c.currentTime); o.frequency.exponentialRampToValueAtTime(1500, c.currentTime + 0.35); g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(0.16, c.currentTime + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.5); o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + 0.55); break; } // glissando
    case "excel":      seq([523, 659, 784, 1046], "triangle", 0.18, 0.07, 0.22); break; // arpège complet
    case "deleted":    seq([659, 494, 330], "triangle", 0.18, 0.12, 0.22); break; // descente
    default:           seq([880, 1318], "sine", 0.22, 0.09, 0.28);
  }
}
