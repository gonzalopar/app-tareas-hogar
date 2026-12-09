-- Migración 006: tareas compartidas.
-- Una tarea compartida no tiene dueño: ambos perfiles la ven y cualquiera la marca
-- cada vez que la hace (por ejemplo, lavar o guardar la loza varias veces al día).
-- Cada vez suma sus puntos a quien la hizo y nunca queda como no cumplida.
alter table tareas add column if not exists compartida boolean not null default false;
