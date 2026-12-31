-- Dimensions réelles d'un emplacement, en mètres : longueur et largeur (profondeur du meuble).
-- « largeur » et « hauteur » existantes = cases sur le plan : inchangées. Additif uniquement (colonnes nullables).
alter table public.stk_emplacements
  add column if not exists longueur_m numeric(5,2) check (longueur_m > 0 and longueur_m <= 100),
  add column if not exists largeur_m numeric(5,2) check (largeur_m > 0 and largeur_m <= 100);
