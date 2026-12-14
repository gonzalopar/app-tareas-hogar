-- Migración 017: responder citando un mensaje del chat (como en WhatsApp).
-- responde_a: el mensaje al que responde (null = mensaje normal). Si el original se borra, la
-- respuesta queda, sin la cita. La app muestra la cita sobre la respuesta y, al tocarla, salta al original.
alter table mensajes add column if not exists responde_a bigint references mensajes(id) on delete set null;
create index if not exists mensajes_responde_a on mensajes (responde_a) where responde_a is not null;
