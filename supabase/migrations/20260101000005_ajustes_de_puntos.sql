-- Migración 005: ajustes manuales de puntos.
-- "resta": uno mismo se quita puntos; se aplica al instante.
-- "suma": uno mismo pide sumarse puntos con un motivo; el otro perfil aprueba o rechaza.
create table if not exists ajustes (
  id            bigint generated always as identity primary key,
  perfil_id     int  not null references perfiles(id),
  tipo          text not null check (tipo in ('resta', 'suma')),
  puntos        int  not null check (puntos > 0),
  motivo        text,
  estado        text not null check (estado in ('aplicada', 'pendiente', 'aprobada', 'rechazada', 'cancelada')),
  resuelto_por  int  references perfiles(id),
  creado_en     timestamptz not null default now(),
  resuelto_en   timestamptz,
  constraint suma_con_motivo check (tipo = 'resta' or length(trim(coalesce(motivo, ''))) > 0),
  constraint estado_valido check ((tipo = 'resta' and estado = 'aplicada') or (tipo = 'suma' and estado <> 'aplicada'))
);

alter table ajustes enable row level security;
drop policy if exists hogar on ajustes;
create policy hogar on ajustes for all to authenticated using (true) with check (true);

do $$ begin
  alter publication supabase_realtime add table ajustes;
exception when duplicate_object then null;
end $$;
