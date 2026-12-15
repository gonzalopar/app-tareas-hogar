-- Personaje "Aventurero" (anillo dorado, bastón, marco dorado), para salidas al aire libre (Ruta, Cordillera).
-- Rareza fija Legendario. Lleva el título dentro del marco. Su arte viene con la app (src/assets/aventurero.webp).
insert into articulos (id, ranura, nombre, detalle, precio, orden, rareza) values
  ('aventurero', 'personaje', 'Aventurero', 'Anillo dorado y bastón', 0, 5, 'legendario')
on conflict (id) do nothing;
