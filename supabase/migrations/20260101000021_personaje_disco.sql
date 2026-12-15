-- Personaje "Disco" (cóctel, bola disco y marco dorado): se asoma por defecto en la invitación Fiesta
-- y lleva el título dentro del marco. Su arte viene con la app (src/assets/disco.webp).
insert into articulos (id, ranura, nombre, detalle, precio, orden) values
  ('disco', 'personaje', 'Disco', 'Cóctel y bola disco', 0, 3)
on conflict (id) do nothing;
