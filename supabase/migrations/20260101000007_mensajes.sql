-- Migración 007: mensajes entre los dos perfiles (chat de la pestaña Mensajes).
-- leido_en: cuándo lo vio el destinatario (null = no leído). Sirve para el ✓✓ y el contador.
create table if not exists mensajes (
  id         bigint generated always as identity primary key,
  de_id      smallint not null references perfiles(id),
  para_id    smallint not null references perfiles(id),
  texto      text not null check (length(btrim(texto)) between 1 and 4000),
  creado_en  timestamptz not null default now(),
  leido_en   timestamptz,
  check (de_id <> para_id)
);
create index if not exists mensajes_creado_en on mensajes (creado_en desc);
create index if not exists mensajes_no_leidos on mensajes (para_id) where leido_en is null;

alter table mensajes enable row level security;
create policy hogar on mensajes for all to authenticated using (true) with check (true);

-- Para que el mensaje aparezca al instante en el otro teléfono.
alter publication supabase_realtime add table mensajes;
