-- Personaje "Glotón" (hamburguesa y bebida, marco dorado): para invitaciones a comer o cenar.
-- Lleva el título dentro del marco. Su arte viene con la app (src/assets/gloton.webp).
insert into articulos (id, ranura, nombre, detalle, precio, orden) values
  ('gloton', 'personaje', 'Glotón', 'Hamburguesa y bebida', 0, 4)
on conflict (id) do nothing;
