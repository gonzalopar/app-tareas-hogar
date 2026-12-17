-- Personajes "Harley Quinn" (bate y confeti, para Fiesta) y "Lara Croft" (brújula y ruinas, para Ruta y Cordillera).
-- Rareza fija: Harley Quinn Raro, Lara Croft Legendario. Llevan el título dentro del marco.
-- Su arte viene con la app (src/assets/harley.webp y src/assets/lara.webp).
insert into articulos (id, ranura, nombre, detalle, precio, orden, rareza) values
  ('harley', 'personaje', 'Harley Quinn', 'Bate y confeti', 0, 6, 'raro'),
  ('lara', 'personaje', 'Lara Croft', 'Brújula y ruinas en la selva', 0, 7, 'legendario')
on conflict (id) do nothing;
