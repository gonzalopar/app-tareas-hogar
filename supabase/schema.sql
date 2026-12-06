-- Esquema de la app de tareas del hogar. Ejecutar una vez en Supabase > SQL Editor,
-- y luego las migraciones en orden (migracion-002-*.sql, ...).

create table perfiles (
  id      smallint primary key check (id in (1, 2)),
  nombre  text not null
);

create table tareas (
  id            bigint generated always as identity primary key,
  nombre        text not null unique,
  periodicidad  text not null check (periodicidad in ('diario', 'semanal', 'mensual')),
  puntos        integer not null check (puntos > 0),
  activa        boolean not null default true,
  creada_en     timestamptz not null default now(),
  editada_en    timestamptz not null default now()
);

-- Historial de tareas tomadas. hasta = null: vigente.
create table selecciones (
  id          bigint generated always as identity primary key,
  perfil_id   smallint not null references perfiles(id),
  tarea_id    bigint   not null references tareas(id),
  desde       timestamptz not null default now(),
  hasta       timestamptz,
  check (hasta is null or hasta >= desde)
);
-- Una tarea vigente pertenece a un solo perfil.
create unique index selecciones_una_vigente on selecciones (tarea_id) where hasta is null;

-- Cada "Completa". Guarda los puntos vigentes al momento y la clave del período,
-- de modo que solo se pueda completar una vez por período.
create table completadas (
  id            bigint generated always as identity primary key,
  tarea_id      bigint   not null references tareas(id),
  perfil_id     smallint not null references perfiles(id),
  puntos        integer  not null,
  periodo       text     not null,
  completada_en timestamptz not null default now(),
  unique (perfil_id, tarea_id, periodo)
);

-- Acceso: solo la cuenta del hogar (usuarios autenticados).
alter table perfiles    enable row level security;
alter table tareas      enable row level security;
alter table selecciones enable row level security;
alter table completadas enable row level security;
create policy hogar on perfiles    for all to authenticated using (true) with check (true);
create policy hogar on tareas      for all to authenticated using (true) with check (true);
create policy hogar on selecciones for all to authenticated using (true) with check (true);
create policy hogar on completadas for all to authenticated using (true) with check (true);

-- Sincronización en tiempo real entre ambos teléfonos.
alter publication supabase_realtime add table perfiles, tareas, selecciones, completadas;
