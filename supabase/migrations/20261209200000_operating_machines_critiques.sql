-- Operating Time : machines critiques choisies par les administrateurs.
-- Ajout non destructif : aucune table existante n'est modifiée.
-- Accès uniquement par le serveur Engineering (clé service), comme les autres tables métier.
CREATE TABLE IF NOT EXISTS public.operating_machines_critiques (
  machine_tag text PRIMARY KEY CHECK (length(machine_tag) BETWEEN 1 AND 120),
  modifie_par text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.operating_machines_critiques ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.operating_machines_critiques FROM PUBLIC, anon, authenticated;
