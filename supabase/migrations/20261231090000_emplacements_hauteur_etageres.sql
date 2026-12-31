-- Dimensions réelles d'un emplacement : hauteur en mètres et nombre d'étagères (niveaux).
-- « hauteur » existante = nombre de cases sur le plan (profondeur vue du dessus) : inchangée.
-- Changement additif uniquement (colonnes nullables).
alter table public.stk_emplacements
  add column if not exists hauteur_m numeric(5,2) check (hauteur_m > 0 and hauteur_m <= 30),
  add column if not exists nb_etageres integer check (nb_etageres between 1 and 50);
