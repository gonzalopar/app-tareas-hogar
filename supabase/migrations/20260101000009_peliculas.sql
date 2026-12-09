-- Migración 009: películas para la ruleta (pestaña Películas).
-- Cada perfil propone películas; la ruleta elige una entre las que aún no han visto.
-- elegida_en: cuándo la eligió la ruleta (la más reciente es "la de hoy").
-- vista_en: cuándo la marcaron como vista (sale de la ruleta y pasa a "Ya vistas").
create table if not exists peliculas (
  id             bigint generated always as identity primary key,
  titulo         text not null check (length(btrim(titulo)) between 1 and 200),
  propuesta_por  smallint not null references perfiles(id),
  creada_en      timestamptz not null default now(),
  elegida_en     timestamptz,
  vista_en       timestamptz
);
create index if not exists peliculas_pendientes on peliculas (creada_en) where vista_en is null;

alter table peliculas enable row level security;
create policy hogar on peliculas for all to authenticated using (true) with check (true);

-- Para que lo que agrega o elige uno aparezca al instante en el otro teléfono.
alter publication supabase_realtime add table peliculas;
