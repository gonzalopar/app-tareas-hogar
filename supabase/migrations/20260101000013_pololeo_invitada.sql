-- Migración 013: invitar a la señora a un evento desde el chat.
-- Correo al que el script de Google Calendar envía la invitación (se guarda la primera vez que se invita).
alter table pololeo_ajustes add column if not exists invitado_correo text;
-- Los planes creados desde el chat quedan marcados (aparecen en la agenda de Pololeo como invitación).
alter table pololeo_planes add column if not exists invitada boolean not null default false;
