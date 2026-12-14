-- Migración 014: correo de cada perfil (Google Calendar).
-- Lo usa el botón 📅 del chat del perfil que no tiene el script de Google conectado: abre Google Calendar
-- con el evento listo y el correo del otro perfil como invitado.
alter table perfiles add column if not exists correo text;
