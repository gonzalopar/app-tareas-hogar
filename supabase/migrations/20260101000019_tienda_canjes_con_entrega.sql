-- Migración 019: premios canjeables con proveedor y entrega.
-- Cada premio lo ofrece un perfil (lo compra el otro) o "la casa" (ofrece_id null: cualquiera lo compra
-- y lo entrega el otro). El canje queda pendiente hasta que quien lo ofrece lo marca entregado.
-- Cancelar (quien compró, mientras está pendiente) o rechazar (quien lo ofrece) devuelve los puntos.

alter table recompensas add column if not exists ofrece_id   smallint references perfiles(id);
alter table recompensas add column if not exists descripcion text;
alter table recompensas add column if not exists emoji       text;

-- Los canjes anteriores ya se consideraban cumplidos.
alter table canjes add column if not exists estado text not null default 'entregado'
  check (estado in ('pendiente', 'entregado', 'cancelado', 'rechazado'));
alter table canjes add column if not exists motivo      text;
alter table canjes add column if not exists resuelto_en timestamptz;
alter table canjes alter column estado set default 'pendiente';

-- Lo cancelado o rechazado ya no descuenta del saldo.
create or replace function saldo_canjeable(p_perfil smallint) returns integer
language sql stable security invoker set search_path = public as $$
  select (
      coalesce((select sum(puntos) from completadas where perfil_id = p_perfil and completada_en <= now()), 0)
    + coalesce((select sum(case when tipo = 'resta' then -puntos else puntos end) from ajustes
                where perfil_id = p_perfil and ((tipo = 'resta' and estado = 'aplicada') or (tipo = 'suma' and estado = 'aprobada'))), 0)
    - coalesce((select sum(puntos) from canjes where perfil_id = p_perfil and estado in ('pendiente', 'entregado')), 0)
    - coalesce((select sum(puntos) from inventario where perfil_id = p_perfil), 0)
  )::integer
$$;

-- Canje validado en el servidor: no se compra lo que uno mismo ofrece ni se queda en negativo.
create or replace function canjear(p_perfil smallint, p_recompensa bigint) returns void
language plpgsql security invoker set search_path = public as $$
declare
  r recompensas;
begin
  perform pg_advisory_xact_lock(hashtext('saldo'), p_perfil);
  select * into r from recompensas where id = p_recompensa and activa;
  if not found then raise exception 'Ese premio ya no está disponible'; end if;
  if r.ofrece_id = p_perfil then raise exception 'No puedes canjear un premio que ofreces tú'; end if;
  if saldo_canjeable(p_perfil) < r.puntos then raise exception 'No te alcanzan los puntos'; end if;
  insert into canjes (recompensa_id, perfil_id, puntos, estado) values (p_recompensa, p_perfil, r.puntos, 'pendiente');
end $$;
revoke execute on function canjear(smallint, bigint) from public, anon;
grant execute on function canjear(smallint, bigint) to authenticated;
