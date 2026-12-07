-- Dukaa — schéma (déjà appliqué sur le projet Supabase « Dream Data »)
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create table public.boutiques (
  id uuid primary key default gen_random_uuid(),
  proprietaire uuid not null unique default auth.uid() references auth.users(id) on delete cascade,
  slug text not null unique
    check (slug ~ '^[a-z0-9-]{3,30}$' and slug !~ '^-|-$' and slug not in ('app','api','admin','b','www','dukaa')),
  nom text not null check (char_length(nom) between 1 and 80),
  whatsapp text not null check (whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
  devise text not null default 'USD' check (devise in ('CDF','USD','XAF','XOF','KES','RWF','UGX','TZS','BIF','NGN','GHS')),
  description text check (description is null or char_length(description) <= 500),
  ville text check (ville is null or char_length(ville) <= 80),
  logo_url text check (logo_url is null or (logo_url ~ '^https://' and char_length(logo_url) <= 500)),
  theme_couleur text not null default '#0B6B4F' check (theme_couleur ~ '^#[0-9a-fA-F]{6}$'),
  theme_mode text not null default 'clair' check (theme_mode in ('clair','sombre')),
  essai_jusqu_au timestamptz not null default (now() + interval '14 days'),
  paye_jusqu_au timestamptz,
  created_at timestamptz not null default now(),
  bienvenue_envoyee_le timestamptz
);

create table public.produits (
  id uuid primary key default gen_random_uuid(),
  boutique_id uuid not null references public.boutiques(id) on delete cascade,
  nom text not null check (char_length(nom) between 1 and 120),
  description text check (description is null or char_length(description) <= 500),
  prix integer not null check (prix between 0 and 10000000),
  photo_url text check (photo_url is null or (photo_url ~ '^https://' and char_length(photo_url) <= 500)),
  categorie text check (categorie is null or char_length(categorie) <= 60),
  actif boolean not null default true,
  ordre integer not null default 0,
  created_at timestamptz not null default now()
);
create index produits_boutique_idx on public.produits(boutique_id, ordre);

create table public.commandes (
  id uuid primary key default gen_random_uuid(),
  boutique_id uuid not null references public.boutiques(id) on delete cascade,
  numero text not null,
  client_nom text not null,
  client_tel text not null,
  adresse text,
  note text,
  articles jsonb not null,
  total bigint not null check (total >= 0),
  statut text not null default 'nouvelle' check (statut in ('nouvelle','en_preparation','livree','annulee')),
  created_at timestamptz not null default now(),
  notifiee_le timestamptz,
  unique (boutique_id, numero)
);
create index commandes_boutique_idx on public.commandes(boutique_id, created_at desc);
create index commandes_tel_idx on public.commandes(client_tel, created_at desc);

create or replace function private.est_proprietaire(b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.boutiques where id = b and proprietaire = (select auth.uid()));
$$;
revoke all on function private.est_proprietaire(uuid) from public, anon;
grant execute on function private.est_proprietaire(uuid) to authenticated;

revoke all on public.boutiques from anon, authenticated;
revoke all on public.produits  from anon, authenticated;
revoke all on public.commandes from anon, authenticated;
grant select (id, slug, nom, whatsapp, devise, description, ville, logo_url, theme_couleur, theme_mode) on public.boutiques to anon, authenticated;
grant insert (slug, nom, whatsapp, devise, description, ville, logo_url, theme_couleur, theme_mode) on public.boutiques to authenticated;
grant update (nom, whatsapp, description, ville, logo_url, theme_couleur, theme_mode) on public.boutiques to authenticated;
grant select on public.produits to anon, authenticated;
grant insert, update, delete on public.produits to authenticated;
grant select on public.commandes to authenticated;
grant update (statut) on public.commandes to authenticated;

alter table public.boutiques enable row level security;
alter table public.produits  enable row level security;
alter table public.commandes enable row level security;

create policy boutiques_lecture on public.boutiques for select to anon, authenticated using (true);
create policy boutiques_creation on public.boutiques for insert to authenticated with check (proprietaire = (select auth.uid()));
create policy boutiques_modification on public.boutiques for update to authenticated
  using (proprietaire = (select auth.uid())) with check (proprietaire = (select auth.uid()));
create policy produits_lecture_publique on public.produits for select to anon using (actif = true);
create policy produits_lecture_membre on public.produits for select to authenticated using (actif = true or private.est_proprietaire(boutique_id));
create policy produits_creation on public.produits for insert to authenticated with check (private.est_proprietaire(boutique_id));
create policy produits_modification on public.produits for update to authenticated
  using (private.est_proprietaire(boutique_id)) with check (private.est_proprietaire(boutique_id));
create policy produits_suppression on public.produits for delete to authenticated using (private.est_proprietaire(boutique_id));
create policy commandes_lecture on public.commandes for select to authenticated using (private.est_proprietaire(boutique_id));
create policy commandes_statut on public.commandes for update to authenticated
  using (private.est_proprietaire(boutique_id)) with check (private.est_proprietaire(boutique_id));
-- Aucune policy INSERT/DELETE sur commandes : tout passe par passer_commande()

create or replace function public.ma_boutique() returns public.boutiques
language sql stable security definer set search_path = '' as $$
  select b.* from public.boutiques b where b.proprietaire = (select auth.uid());
$$;
revoke all on function public.ma_boutique() from public, anon;
grant execute on function public.ma_boutique() to authenticated;

-- passer_commande(slug, articles, nom, tel, adresse, note) : voir la version déployée dans Supabase
-- (prix relus dans la base, panier 1 à 50 articles, abonnement vérifié, limite de 20 commandes / 10 min / téléphone).

alter publication supabase_realtime add table public.commandes;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('produits', 'produits', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
-- + 4 policies storage.objects : chaque commerçant n'écrit que dans le dossier portant son id.
