-- Comptes en ligne de Preciosa : à exécuter une fois dans Supabase › SQL Editor.
-- Même projet que l'Univers créatif et Cap Études (les comptes Supabase Auth sont partagés).
-- Chaque personne connectée a une ligne (son journal) et un dossier de fichiers,
-- qu'elle seule peut lire, modifier et effacer.

-- 1. Le journal (textes, classements, rubriques, légendes des photos…)
create table if not exists public.preciosa_journaux (
  user_id uuid primary key references auth.users (id) on delete cascade,
  ten text check (ten is null or char_length(ten) <= 40),
  avatar text check (avatar is null or char_length(avatar) <= 16),
  donnees jsonb not null default '{}'::jsonb,
  maj timestamptz not null default now()
);

alter table public.preciosa_journaux enable row level security;

drop policy if exists "preciosa lire son journal" on public.preciosa_journaux;
create policy "preciosa lire son journal" on public.preciosa_journaux for select to authenticated using (auth.uid() = user_id);
drop policy if exists "preciosa créer son journal" on public.preciosa_journaux;
create policy "preciosa créer son journal" on public.preciosa_journaux for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "preciosa modifier son journal" on public.preciosa_journaux;
create policy "preciosa modifier son journal" on public.preciosa_journaux for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "preciosa effacer son journal" on public.preciosa_journaux;
create policy "preciosa effacer son journal" on public.preciosa_journaux for delete to authenticated using (auth.uid() = user_id);

revoke all on public.preciosa_journaux from anon;
grant select, insert, update, delete on public.preciosa_journaux to authenticated;

-- Taille maximale du journal (sans les fichiers) : 5 Mo par compte.
alter table public.preciosa_journaux drop constraint if exists preciosa_donnees_taille;
alter table public.preciosa_journaux add constraint preciosa_donnees_taille check (pg_column_size(donnees) < 5000000);

-- 2. Les fichiers (photos et vidéos d'album, pièces jointes ; 50 Mo par fichier) : dossier privé « preciosa/<id du compte>/ »
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('preciosa', 'preciosa', false, 52428800, array['image/*', 'video/*', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "preciosa lire ses fichiers" on storage.objects;
create policy "preciosa lire ses fichiers" on storage.objects for select to authenticated
  using (bucket_id = 'preciosa' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "preciosa ajouter ses fichiers" on storage.objects;
create policy "preciosa ajouter ses fichiers" on storage.objects for insert to authenticated
  with check (bucket_id = 'preciosa' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "preciosa remplacer ses fichiers" on storage.objects;
create policy "preciosa remplacer ses fichiers" on storage.objects for update to authenticated
  using (bucket_id = 'preciosa' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'preciosa' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "preciosa effacer ses fichiers" on storage.objects;
create policy "preciosa effacer ses fichiers" on storage.objects for delete to authenticated
  using (bucket_id = 'preciosa' and (storage.foldername(name))[1] = auth.uid()::text);

-- 3. Dans Supabase › Authentication › URL Configuration › Redirect URLs, ajouter :
--    https://nguyenlamha26-design.github.io/preciosa/
--    (lien de confirmation du compte et de « mot de passe oublié »)
