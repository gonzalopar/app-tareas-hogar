-- Migración 012: Pololeo → "Lo que le gusta".
-- Notas rápidas sobre ella. tipo:
--   quiere      algo que mencionó que quiere (hacer, probar, tener); se puede planificar y marcar listo
--   le_gusta    gustos (flores, comida, música…)
--   no_le_gusta lo que conviene evitar
--   dato        tallas, alergias, datos útiles
-- categoria: para "quiere", qué tipo de panorama sería al planificarlo.
create table if not exists pololeo_gustos (
  id         bigint generated always as identity primary key,
  texto      text not null check (length(btrim(texto)) between 1 and 300),
  tipo       text not null default 'quiere' check (tipo in ('quiere', 'le_gusta', 'no_le_gusta', 'dato')),
  categoria  text not null default 'regalo' check (categoria in ('comida', 'salida', 'panorama', 'viaje', 'regalo', 'detalle')),
  listo_en   timestamptz,
  creado_en  timestamptz not null default now()
);

-- Un plan puede nacer de algo que ella quiere; al hacerlo, ese "quiere" queda listo.
alter table pololeo_planes add column if not exists gusto_id bigint references pololeo_gustos(id) on delete set null;

alter table pololeo_gustos enable row level security;
create policy hogar on pololeo_gustos for all to authenticated using (true) with check (true);
alter publication supabase_realtime add table pololeo_gustos;
