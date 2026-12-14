-- Migración 015: control de dispositivos del hogar (pestaña Control).
-- La app inserta órdenes en `comandos`; el agente del PC (carpeta agente-pc) las recibe
-- por Realtime, las ejecuta en el PC o en la TV y deja el resultado en la misma fila.
-- `agente_estado` es el latido del agente: si `visto_en` es reciente, está en línea.
create table if not exists comandos (
  id            bigint generated always as identity primary key,
  dispositivo   text not null check (dispositivo in ('tv', 'pc')),
  accion        text not null check (length(accion) between 1 and 40),
  params        jsonb not null default '{}'::jsonb,
  descripcion   text check (descripcion is null or length(descripcion) <= 300),
  perfil_id     smallint references perfiles(id),
  creado_en     timestamptz not null default now(),
  estado        text not null default 'pendiente' check (estado in ('pendiente', 'hecho', 'error', 'vencido')),
  resultado     text,
  ejecutado_en  timestamptz
);
create index if not exists comandos_recientes on comandos (creado_en desc);
create index if not exists comandos_pendientes on comandos (creado_en) where estado = 'pendiente';

create table if not exists agente_estado (
  id        text primary key,
  visto_en  timestamptz not null default now(),
  info      jsonb not null default '{}'::jsonb
);

alter table comandos enable row level security;
alter table agente_estado enable row level security;
create policy hogar on comandos for all to authenticated using (true) with check (true);
create policy hogar on agente_estado for all to authenticated using (true) with check (true);

alter publication supabase_realtime add table comandos;
alter publication supabase_realtime add table agente_estado;
