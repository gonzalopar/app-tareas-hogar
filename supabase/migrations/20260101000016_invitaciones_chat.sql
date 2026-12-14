-- Migración 016: invitaciones con formato en el chat.
-- Un mensaje puede llevar una invitación (formato, título, fecha, lugar y el mensaje que escribe quien
-- invita). Quien la recibe responde desde la tarjeta: acepta, no puede o propone otra fecha; la
-- respuesta se guarda aquí (estado, propuesta) y además se envía como un mensaje normal, que es el
-- que dispara la notificación al otro teléfono (migración 008).
alter table mensajes add column if not exists invitacion jsonb;
