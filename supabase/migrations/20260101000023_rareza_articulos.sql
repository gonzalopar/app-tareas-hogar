-- Rareza fija por artículo de la tienda. null = según el precio (src/lib/tienda.ts, rarezaDe).
-- Escala: comun (blanco), infrecuente (verde), raro (azul), epico (morado), legendario (naranjo).
alter table articulos add column if not exists rareza text
  check (rareza in ('comun', 'infrecuente', 'raro', 'epico', 'legendario'));

update articulos set rareza = 'infrecuente' where id = 'gloton';
