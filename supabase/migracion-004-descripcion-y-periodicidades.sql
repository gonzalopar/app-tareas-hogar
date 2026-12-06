-- Migración 004: descripción de tareas y periodicidades quincenal y "cuando sea necesario".
alter table tareas add column if not exists descripcion text;
alter table tareas drop constraint if exists tareas_periodicidad_check;
alter table tareas add constraint tareas_periodicidad_check
  check (periodicidad in ('diario', 'semanal', 'quincenal', 'mensual', 'a_pedido'));
