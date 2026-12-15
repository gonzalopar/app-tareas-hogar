-- Migración 018: tienda de skins (cosméticos).
-- Cada skin es una fila de `articulos` más, si corresponde, una imagen en el depósito público "tienda".
-- Se agregan desde la app (Tienda → Skins → Agregar skin), sin tocar código:
--   luchador  → imagen PNG en pixel art, fondo transparente (~60×80 px).
--   personaje → imagen PNG/WebP transparente (~740 px de ancho), corte inferior recto.
--   formato   → diseño de invitación: plantilla con los parámetros de `estilo` (colores, tipografía,
--               textos, emoji, personaje por defecto) y la imagen como fondo opcional.
-- Los que vienen con la app (imagen null) tienen su arte en el código. Precio 0 = incluido para ambos.

create table if not exists articulos (
  id          text primary key,
  ranura      text not null check (ranura in ('formato', 'personaje', 'luchador')),
  nombre      text not null,
  detalle     text,
  precio      integer not null check (precio >= 0),
  activo      boolean not null default true,
  orden       integer not null default 100,
  imagen      text,                -- ruta en el depósito "tienda"; null = arte incluido en la app
  estilo      jsonb,               -- solo formatos: ver EstiloFormato en src/lib/tienda.ts
  creado_por  smallint references perfiles(id),
  creado_en   timestamptz not null default now()
);

-- Lo comprado: se paga una vez y queda para siempre. Guarda el precio pagado.
create table if not exists inventario (
  perfil_id    smallint not null references perfiles(id),
  articulo     text     not null references articulos(id),
  puntos       integer  not null check (puntos > 0),
  comprado_en  timestamptz not null default now(),
  primary key (perfil_id, articulo)
);

-- Lo que cada perfil tiene puesto en cada ranura (hoy se usa para el luchador del duelo).
create table if not exists equipados (
  perfil_id  smallint not null references perfiles(id),
  ranura     text     not null check (ranura in ('formato', 'personaje', 'luchador')),
  articulo   text     not null references articulos(id),
  primary key (perfil_id, ranura)
);

alter table articulos  enable row level security;
alter table inventario enable row level security;
alter table equipados  enable row level security;
drop policy if exists hogar on articulos;
drop policy if exists hogar_crea on articulos;
drop policy if exists hogar_edita on articulos;
drop policy if exists hogar on inventario;
drop policy if exists hogar on equipados;
-- Los artículos se crean y editan desde la app; no se borran (se retiran con activo = false).
create policy hogar       on articulos  for select to authenticated using (true);
create policy hogar_crea  on articulos  for insert to authenticated with check (true);
create policy hogar_edita on articulos  for update to authenticated using (true) with check (true);
-- El inventario se escribe solo con comprar_articulo.
create policy hogar on inventario for select to authenticated using (true);
create policy hogar on equipados  for all    to authenticated using (true) with check (true);

do $$ begin
  alter publication supabase_realtime add table articulos, inventario, equipados;
exception when duplicate_object then null;
end $$;

-- Depósito público para el arte de la tienda (las imágenes no son privadas y así cargan sin enlace firmado).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tienda', 'tienda', true, 2097152, array['image/png', 'image/webp', 'image/jpeg', 'image/gif'])
on conflict (id) do nothing;
drop policy if exists "hogar sube arte tienda" on storage.objects;
drop policy if exists "hogar cambia arte tienda" on storage.objects;
create policy "hogar sube arte tienda"   on storage.objects for insert to authenticated with check (bucket_id = 'tienda');
create policy "hogar cambia arte tienda" on storage.objects for update to authenticated using (bucket_id = 'tienda');

-- Lo que ya existe queda incluido gratis, con su arte en la app.
insert into articulos (id, ranura, nombre, detalle, precio, orden) values
  ('romantica', 'formato', 'Romántica', 'Cita, cena, panorama de a dos', 0, 1),
  ('elegante', 'formato', 'Elegante', 'Aniversario, ocasión especial', 0, 2),
  ('gala', 'formato', 'Gala', 'Fiesta elegante, cumpleaños', 0, 3),
  ('fiesta', 'formato', 'Fiesta', 'Carrete, concierto', 0, 4),
  ('ruta', 'formato', 'Ruta', 'Trekking, cerro, bicicleta', 0, 5),
  ('cordillera', 'formato', 'Cordillera', 'Camping, viaje, escapada', 0, 6),
  ('galan', 'personaje', 'Galán', 'Con rosa y corbata', 0, 1),
  ('excursionista', 'personaje', 'Excursionista', 'Mochila y bastones', 0, 2),
  ('guerrero', 'luchador', 'Guerrero', 'Espada y escudo', 0, 1),
  ('druida', 'luchador', 'Druida', 'Báculo y corona de hojas', 0, 2)
on conflict (id) do nothing;

-- Saldo canjeable calculado en la base: lo mismo que saldo() en src/lib/puntaje.ts.
-- Lo ganado (las "no cumplidas" valen 0) más los ajustes, menos canjes y compras de la tienda.
create or replace function saldo_canjeable(p_perfil smallint) returns integer
language sql stable security invoker set search_path = public as $$
  select (
      coalesce((select sum(puntos) from completadas where perfil_id = p_perfil and completada_en <= now()), 0)
    + coalesce((select sum(case when tipo = 'resta' then -puntos else puntos end) from ajustes
                where perfil_id = p_perfil and ((tipo = 'resta' and estado = 'aplicada') or (tipo = 'suma' and estado = 'aprobada'))), 0)
    - coalesce((select sum(puntos) from canjes where perfil_id = p_perfil), 0)
    - coalesce((select sum(puntos) from inventario where perfil_id = p_perfil), 0)
  )::integer
$$;
revoke execute on function saldo_canjeable(smallint) from public, anon;
grant execute on function saldo_canjeable(smallint) to authenticated;

-- Compra validada en el servidor: un gasto a la vez por perfil, sin comprar dos veces ni quedar en negativo.
-- security definer porque inventario no admite escritura directa desde la app.
create or replace function comprar_articulo(p_perfil smallint, p_articulo text) returns void
language plpgsql security definer set search_path = public as $$
declare
  a articulos;
begin
  perform pg_advisory_xact_lock(hashtext('saldo'), p_perfil);
  select * into a from articulos where id = p_articulo and activo;
  if not found then raise exception 'Ese artículo ya no está a la venta'; end if;
  if a.precio = 0 then raise exception 'Ese artículo viene incluido'; end if;
  if exists (select 1 from inventario where perfil_id = p_perfil and articulo = p_articulo) then
    raise exception 'Ya lo tienes';
  end if;
  if saldo_canjeable(p_perfil) < a.precio then raise exception 'No te alcanzan los puntos'; end if;
  insert into inventario (perfil_id, articulo, puntos) values (p_perfil, p_articulo, a.precio);
end $$;
revoke execute on function comprar_articulo(smallint, text) from public, anon;
grant execute on function comprar_articulo(smallint, text) to authenticated;
