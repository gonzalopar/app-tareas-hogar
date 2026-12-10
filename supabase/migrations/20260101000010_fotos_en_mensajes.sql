-- Migración 010: fotos en el chat.
-- Las fotos viven en un depósito privado de Supabase Storage ("fotos"); solo la sesión del hogar
-- puede verlas o subirlas (la app las muestra con enlaces firmados que vencen).
-- El depósito queda general para reutilizarlo más adelante (por ejemplo, fotos de tareas).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "hogar ve fotos"    on storage.objects for select to authenticated using (bucket_id = 'fotos');
create policy "hogar sube fotos"  on storage.objects for insert to authenticated with check (bucket_id = 'fotos');
create policy "hogar borra fotos" on storage.objects for delete to authenticated using (bucket_id = 'fotos');

-- Un mensaje puede ser solo foto (texto vacío) o foto con texto.
-- Las fotos son temporales: la función avisos (cada 15 min) borra del depósito las que tienen más
-- de 1 hora, deja foto = null y foto_vencida = true para que el chat muestre "Foto expirada".
alter table mensajes add column if not exists foto text;
alter table mensajes add column if not exists foto_vencida boolean not null default false;
alter table mensajes alter column texto set default '';
alter table mensajes drop constraint if exists mensajes_texto_check;
alter table mensajes add constraint mensajes_contenido check (
  length(texto) <= 4000 and (foto is not null or foto_vencida or length(btrim(texto)) >= 1)
);
