-- Migración 002: transferencia de tareas entre perfiles.
-- Ejecutar una vez en Supabase > SQL Editor (después de schema.sql).

-- Una ocurrencia de una tarea (tarea + período) se completa una sola vez, la haga quien la haga.
alter table completadas drop constraint if exists completadas_perfil_id_tarea_id_periodo_key;
alter table completadas add constraint completadas_una_vez unique (tarea_id, periodo);

-- Solicitudes: "yo hice tu tarea, transfiérela a mi perfil".
create table solicitudes (
  id               bigint generated always as identity primary key,
  tarea_id         bigint   not null references tareas(id),
  periodo          text     not null,
  solicitante_id   smallint not null references perfiles(id),
  destinatario_id  smallint not null references perfiles(id),
  estado           text     not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  creada_en        timestamptz not null default now(),
  resuelta_en      timestamptz,
  check (solicitante_id <> destinatario_id)
);
create unique index solicitudes_una_pendiente on solicitudes (tarea_id, periodo) where estado = 'pendiente';

alter table solicitudes enable row level security;
create policy hogar on solicitudes for all to authenticated using (true) with check (true);
alter publication supabase_realtime add table solicitudes;

-- Aprobar en una sola operación: registra la completación a nombre de quien la hizo
-- (con la fecha de la solicitud) y marca la solicitud como aprobada.
create or replace function aprobar_solicitud(p_id bigint) returns void
language plpgsql security invoker set search_path = public as $$
declare
  s solicitudes;
begin
  select * into s from solicitudes where id = p_id and estado = 'pendiente' for update;
  if not found then
    raise exception 'La solicitud ya no está pendiente';
  end if;
  insert into completadas (tarea_id, perfil_id, puntos, periodo, completada_en)
  select s.tarea_id, s.solicitante_id, t.puntos, s.periodo, s.creada_en from tareas t where t.id = s.tarea_id;
  update solicitudes set estado = 'aprobada', resuelta_en = now() where id = p_id;
end $$;
revoke execute on function aprobar_solicitud(bigint) from public, anon;
grant execute on function aprobar_solicitud(bigint) to authenticated;
