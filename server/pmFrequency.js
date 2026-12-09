// Normalisation de la fréquence PM pour la détection des doublons.
// Deux PM sur la même machine et la même date ne sont des doublons que si
// leur fréquence est identique (casse, accents et espaces ignorés).
// Cohérent avec la contrainte Supabase UNIQUE (machine_tag, date_prevue, frequence).
export function normalizePmFrequency(value){
  return String(value??"").normalize("NFD").replace(/[̀-ͯ]/g,"")
    .toLowerCase().replace(/[’'`]/g,"'").replace(/\s+/g," ").trim();
}
export function samePmFrequency(a,b){
  return normalizePmFrequency(a)===normalizePmFrequency(b);
}
