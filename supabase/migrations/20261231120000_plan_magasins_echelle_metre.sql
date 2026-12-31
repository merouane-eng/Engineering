-- Plan des magasins à l'échelle : 1 carré = 1 mètre. Position au centimètre et sens de la longueur (H ou V).
-- Les anciennes colonnes pos_x/pos_y/largeur/hauteur (cases entières) restent remplies par le serveur, arrondies.
-- Additif uniquement (colonnes nullables).
alter table public.stk_emplacements
  add column if not exists x_m numeric(5,2) check (x_m >= 0 and x_m <= 40),
  add column if not exists y_m numeric(5,2) check (y_m >= 0 and y_m <= 40),
  add column if not exists orientation text check (orientation in ('H','V'));
