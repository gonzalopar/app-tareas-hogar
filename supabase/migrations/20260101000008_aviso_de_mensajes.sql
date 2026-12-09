-- Migración 008: la notificación de cada mensaje la pide la base de datos, no el teléfono que lo envía.
-- Al insertarse un mensaje, pg_net llama a la función avisos con su id (después de confirmar la
-- transacción). La función lee el mensaje con su clave interna y notifica al destinatario una vez.
create extension if not exists pg_net;

create or replace function avisar_mensaje() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url     := 'https://nttnewoqxgnquxeswuzo.supabase.co/functions/v1/avisos',
    body    := jsonb_build_object('mensaje', new.id),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
  return new;
end $$;

drop trigger if exists mensajes_avisar on mensajes;
create trigger mensajes_avisar after insert on mensajes
  for each row execute function avisar_mensaje();
