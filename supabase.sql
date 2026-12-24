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

-- 4. Connexion par code secret (facultative) : un seul code par compte, dont on ne garde que l'empreinte SHA-256.
--    Le code (20 caractères au hasard, 100 bits) n'est montré qu'à sa création. La fonction supabase-code.ts l'échange contre une connexion.
create table if not exists public.preciosa_codes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  empreinte text not null unique,
  cree timestamptz not null default now(),
  utilise timestamptz
);
alter table public.preciosa_codes enable row level security; -- aucune règle : personne n'y accède directement
revoke all on public.preciosa_codes from public, anon, authenticated;
grant select, update on public.preciosa_codes to service_role;

create or replace function public.preciosa_code_creer() returns text
language plpgsql security definer set search_path = '' as $$
declare
  signes constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; -- sans I, L, O, U
  hasard bytea := extensions.gen_random_bytes(20);
  code text := '';
begin
  if auth.uid() is null then raise exception 'connexion requise'; end if;
  for i in 0..19 loop code := code || substr(signes, get_byte(hasard, i) % 32 + 1, 1); end loop;
  insert into public.preciosa_codes (user_id, empreinte) values (auth.uid(), encode(extensions.digest(code, 'sha256'), 'hex'))
  on conflict (user_id) do update set empreinte = excluded.empreinte, cree = now(), utilise = null;
  return code;
end $$;

create or replace function public.preciosa_code_etat() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('cree', cree, 'utilise', utilise) from public.preciosa_codes where user_id = auth.uid()
$$;

create or replace function public.preciosa_code_effacer() returns void
language sql security definer set search_path = '' as $$
  delete from public.preciosa_codes where user_id = auth.uid()
$$;

revoke all on function public.preciosa_code_creer(), public.preciosa_code_etat(), public.preciosa_code_effacer() from public, anon;
grant execute on function public.preciosa_code_creer(), public.preciosa_code_etat(), public.preciosa_code_effacer() to authenticated;
