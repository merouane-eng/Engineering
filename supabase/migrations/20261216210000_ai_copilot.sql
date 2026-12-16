-- AI Technician Copilot (module AI Maintenance Intelligence) : tables additives uniquement.
-- Aucune table existante n'est modifiée. Accès uniquement par le serveur (clé serveur), RLS sans policy.

-- Conversations du chat (une par utilisateur, jamais partagées).
create table if not exists public.ai_conversations (
  id bigint generated always as identity primary key,
  effectif_id uuid not null,
  auteur_nom text,
  titre text not null default 'Nouvelle conversation',
  langue text,
  contexte jsonb not null default '{}'::jsonb,   -- mémoire : machine, unité, symptômes, alarmes, observations
  diagnostic_id bigint,
  archive boolean not null default false,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
create index if not exists ai_conversations_user_idx on public.ai_conversations (effectif_id, archive, maj_le desc);

create table if not exists public.ai_messages (
  id bigint generated always as identity primary key,
  conversation_id bigint not null references public.ai_conversations(id),
  role text not null check (role in ('user','assistant')),
  contenu text not null,
  reponse jsonb,            -- réponse structurée (faits, hypothèses, vérifications, sources)
  sources jsonb not null default '[]'::jsonb,
  langue text,
  fournisseur text, modele text, tokens_entree int, tokens_sortie int,
  cree_le timestamptz not null default now()
);
create index if not exists ai_messages_conv_idx on public.ai_messages (conversation_id, id);

-- Diagnostic guidé : étapes, observations, hypothèses, checklist, vérification, rapport.
create table if not exists public.ai_diagnostics (
  id bigint generated always as identity primary key,
  reference text unique,
  effectif_id uuid not null,
  technicien_nom text,
  machine_tag text,
  unite text,
  panne_id bigint,          -- WO existant rattaché (jamais créé automatiquement)
  probleme text not null,
  symptomes text,
  alarmes text,
  etape text not null default 'description',
  etat jsonb not null default '{}'::jsonb,       -- analyse, hypothèses, questions, observations, historique des versions
  checklist jsonb not null default '[]'::jsonb,  -- éléments + statut ; « Suggestion IA » tant que non approuvée
  checklist_approuvee_par text,
  checklist_approuvee_le timestamptz,
  verification jsonb not null default '{}'::jsonb,
  resultat text check (resultat in ('Réussie','Partiellement réussie','Échec','En attente de vérification')),
  statut text not null default 'En cours' check (statut in ('En cours','À vérifier','Vérifié','Clôturé','Abandonné')),
  valide_par_technicien_le timestamptz,
  superviseur_nom text,
  superviseur_valide_le timestamptz,
  rapport_genere_le timestamptz,
  langue text,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
create index if not exists ai_diagnostics_user_idx on public.ai_diagnostics (effectif_id, maj_le desc);
create index if not exists ai_diagnostics_machine_idx on public.ai_diagnostics (machine_tag);

-- Mémoire de réparation : seules les connaissances approuvées deviennent « confirmées » et cherchables.
create table if not exists public.ai_connaissances (
  id bigint generated always as identity primary key,
  diagnostic_id bigint references public.ai_diagnostics(id),
  machine_tag text,
  unite text,
  composant text,
  symptomes text,
  cause_confirmee text,
  action_corrective text,
  pieces text,
  resultat text,
  statut text not null default 'Proposée' check (statut in ('Proposée','Approuvée','Rejetée','Informations demandées')),
  propose_par text,
  revu_par text,
  revu_le timestamptz,
  commentaire_revue text,
  historique jsonb not null default '[]'::jsonb,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
create index if not exists ai_connaissances_statut_idx on public.ai_connaissances (statut, machine_tag);

do $$
declare t text;
begin
  foreach t in array array['ai_conversations','ai_messages','ai_diagnostics','ai_connaissances'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;
