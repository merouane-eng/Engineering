-- Fichiers des pièces de rechange : bucket privé (10 Mo par fichier). Additif, aucune table modifiée.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pieces','pieces',false,10485760,array['application/pdf','image/jpeg','image/png','image/webp',
  'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do nothing;
