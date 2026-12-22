-- Notifications supprimées par l'utilisateur (additif, nullable : la production l'ignore).
alter table public.notifications_etat add column if not exists masque_at timestamptz;
