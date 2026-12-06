-- Migración 003: premios (recompensas y canjes) y avisos push.
-- Ejecutar una vez en Supabase > SQL Editor (después de la 002).

-- Recompensas que se pueden canjear con puntos acumulados.
create table recompensas (
  id         bigint generated always as identity primary key,
  nombre     text not null unique,
  puntos     integer not null check (puntos > 0),
  activa     boolean not null default true,
  creada_en  timestamptz not null default now()
);

-- Cada canje descuenta del saldo de puntos del perfil (no altera los puntajes semanales).
create table canjes (
  id             bigint generated always as identity primary key,
  recompensa_id  bigint   not null references recompensas(id),
  perfil_id      smallint not null references perfiles(id),
  puntos         integer  not null check (puntos > 0),
  creado_en      timestamptz not null default now()
);

-- Suscripciones push de cada teléfono.
create table suscripciones (
  endpoint   text primary key,
  perfil_id  smallint not null references perfiles(id),
  p256dh     text not null,
  auth       text not null,
  creada_en  timestamptz not null default now()
);

-- Registro de avisos ya enviados (lo usa solo la función programada).
create table avisos_enviados (
  clave      text primary key,
  enviado_en timestamptz not null default now()
);

alter table recompensas     enable row level security;
alter table canjes          enable row level security;
alter table suscripciones   enable row level security;
alter table avisos_enviados enable row level security;  -- sin políticas: solo la clave secreta accede
create policy hogar on recompensas   for all to authenticated using (true) with check (true);
create policy hogar on canjes        for all to authenticated using (true) with check (true);
create policy hogar on suscripciones for all to authenticated using (true) with check (true);

alter publication supabase_realtime add table recompensas, canjes;
