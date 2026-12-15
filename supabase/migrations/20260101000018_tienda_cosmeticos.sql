-- Migración 018: tienda de cosméticos (skins).
-- El catálogo visual (nombre, arte) vive en el código (src/lib/tienda.ts); aquí van el precio y quién tiene qué.
-- Precio 0 = incluido gratis para ambos perfiles (no pasa por el inventario).

create table if not exists articulos (
  id      text primary key,
  ranura  text not null check (ranura in ('formato', 'personaje', 'luchador')),
  precio  integer not null check (precio >= 0),
  activo  boolean not null default true,
  orden   integer not null default 0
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
drop policy if exists hogar on inventario;
drop policy if exists hogar on equipados;
-- Precios e inventario se leen desde la app; solo cambian por migración o con comprar_articulo.
create policy hogar on articulos  for select to authenticated using (true);
create policy hogar on inventario for select to authenticated using (true);
create policy hogar on equipados  for all    to authenticated using (true) with check (true);

do $$ begin
  alter publication supabase_realtime add table articulos, inventario, equipados;
exception when duplicate_object then null;
end $$;

-- Lo que ya existe queda incluido gratis.
insert into articulos (id, ranura, precio, orden) values
  ('romantica', 'formato', 0, 1), ('elegante', 'formato', 0, 2), ('gala', 'formato', 0, 3),
  ('fiesta', 'formato', 0, 4), ('ruta', 'formato', 0, 5), ('cordillera', 'formato', 0, 6),
  ('galan', 'personaje', 0, 1), ('excursionista', 'personaje', 0, 2),
  ('guerrero', 'luchador', 0, 1), ('druida', 'luchador', 0, 2)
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
