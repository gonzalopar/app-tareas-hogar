-- Migración 020: segunda TV de la casa. Las órdenes pueden ir a 'tv2' además de 'tv' y 'pc'.
alter table comandos drop constraint if exists comandos_dispositivo_check;
alter table comandos add constraint comandos_dispositivo_check check (dispositivo in ('tv', 'tv2', 'pc'));
