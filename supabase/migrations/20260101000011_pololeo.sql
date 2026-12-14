-- Migración 011: pestaña Pololeo (solo visible para el perfil de Gonzalo).
-- Banco de panoramas, planes (de la sugerencia al registro de lo realizado), fechas clave y ajustes.
-- Por ahora con el mismo acceso que el resto (cuenta del hogar); la protección de estos datos
-- queda para una etapa posterior.

-- Ideas de panoramas que la app puede sugerir.
create table if not exists pololeo_panoramas (
  id              bigint generated always as identity primary key,
  titulo          text not null check (length(btrim(titulo)) between 1 and 200),
  categoria       text not null check (categoria in ('comida', 'salida', 'panorama', 'viaje', 'regalo', 'detalle')),
  costo_estimado  integer check (costo_estimado is null or costo_estimado >= 0),
  notas           text,
  archivado       boolean not null default false,
  creado_en       timestamptz not null default now()
);

-- Cada vez que un panorama se sugiere, se planifica o se hace.
-- estado: sugerido → planificado → confirmado (va al Google Calendar) → realizado | cancelado.
--         Una sugerencia que se rechaza queda "descartado".
-- automatica: la creó la función avisos (sugerencia periódica) y no un botón de la app.
create table if not exists pololeo_planes (
  id             bigint generated always as identity primary key,
  panorama_id    bigint references pololeo_panoramas(id) on delete set null,
  titulo         text not null check (length(btrim(titulo)) between 1 and 200),
  categoria      text not null check (categoria in ('comida', 'salida', 'panorama', 'viaje', 'regalo', 'detalle')),
  estado         text not null default 'planificado'
                 check (estado in ('sugerido', 'descartado', 'planificado', 'confirmado', 'realizado', 'cancelado')),
  automatica     boolean not null default false,
  inicio         timestamptz,
  duracion_min   integer check (duracion_min is null or duracion_min > 0),
  lugar          text,
  notas          text,
  evento_id      text,           -- id del evento en Google Calendar (si se agendó)
  gasto          integer check (gasto is null or gasto >= 0),
  nota           smallint check (nota is null or nota between 1 and 5),
  comentario     text,
  repetir        boolean,
  creado_en      timestamptz not null default now(),
  realizado_en   timestamptz
);
create index if not exists pololeo_planes_estado on pololeo_planes (estado, inicio);

-- Fechas clave (aniversario, cumpleaños...). anual: se repite cada año en el mismo día y mes.
-- avisos: días de anticipación de cada recordatorio (0 = el mismo día).
create table if not exists pololeo_fechas (
  id         bigint generated always as identity primary key,
  nombre     text not null check (length(btrim(nombre)) between 1 and 120),
  fecha      date not null,
  anual      boolean not null default true,
  avisos     smallint[] not null default '{14,3,0}',
  creada_en  timestamptz not null default now()
);

-- Ajustes (una sola fila, id = 1). perfil_id: a quién van los avisos (lo fija la app al abrir la pestaña).
-- Sugerencias: cada `cada_semanas` semanas, el día `dia_semana` (0 = domingo) a la `hora` (hora de Chile).
create table if not exists pololeo_ajustes (
  id                smallint primary key default 1 check (id = 1),
  perfil_id         smallint references perfiles(id),
  sugerencias       boolean not null default true,
  cada_semanas      smallint not null default 1 check (cada_semanas between 1 and 8),
  dia_semana        smallint not null default 3 check (dia_semana between 0 and 6),
  hora              smallint not null default 12 check (hora between 0 and 23),
  hora_fechas       smallint not null default 10 check (hora_fechas between 0 and 23),
  calendario_url    text,
  calendario_clave  text
);

alter table pololeo_panoramas enable row level security;
alter table pololeo_planes    enable row level security;
alter table pololeo_fechas    enable row level security;
alter table pololeo_ajustes   enable row level security;
create policy hogar on pololeo_panoramas for all to authenticated using (true) with check (true);
create policy hogar on pololeo_planes    for all to authenticated using (true) with check (true);
create policy hogar on pololeo_fechas    for all to authenticated using (true) with check (true);
create policy hogar on pololeo_ajustes   for all to authenticated using (true) with check (true);

alter publication supabase_realtime add table pololeo_panoramas, pololeo_planes, pololeo_fechas, pololeo_ajustes;

-- Ideas iniciales (se pueden editar o archivar desde la app).
insert into pololeo_panoramas (titulo, categoria, costo_estimado) values
  ('Cena en un restaurante nuevo', 'comida', 60000),
  ('Desayuno fuera un fin de semana', 'comida', 25000),
  ('Picnic en un parque', 'comida', 15000),
  ('Cocinarle su plato favorito', 'comida', 20000),
  ('Clase de cocina juntos', 'comida', 70000),
  ('Ir al teatro', 'salida', 40000),
  ('Concierto o show en vivo', 'salida', 60000),
  ('Bar con vista para atardecer', 'salida', 30000),
  ('Cine y algo rico después', 'salida', 25000),
  ('Museo o exposición', 'panorama', 10000),
  ('Trekking por el día', 'panorama', 10000),
  ('Tour de viñas', 'panorama', 60000),
  ('Masajes en pareja', 'panorama', 90000),
  ('Escapada de fin de semana', 'viaje', 200000),
  ('Viaje a la playa por el día', 'viaje', 40000),
  ('Noche en un hotel o cabaña', 'viaje', 120000),
  ('Flores sin motivo', 'regalo', 20000),
  ('Chocolates o su dulce favorito', 'regalo', 10000),
  ('Algo que mencionó que quería', 'regalo', null),
  ('Carta escrita a mano', 'detalle', 0),
  ('Desayuno en la cama', 'detalle', 8000),
  ('Hacerme cargo de sus tareas un día', 'detalle', 0);
