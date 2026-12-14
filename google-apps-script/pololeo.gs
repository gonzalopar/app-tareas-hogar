// Pololeo → Google Calendar. Se pega en https://script.google.com (proyecto nuevo) y se
// implementa como "Aplicación web": Ejecutar como "Yo", Quién tiene acceso "Cualquier usuario".
// La app le envía los panoramas confirmados y este script crea, mueve o borra el evento en tu
// calendario principal. Si trae "invitados", Google les envía la invitación por correo.
// La CLAVE la genera la app (Pololeo → Ajustes → Copiar script).
const CLAVE = '__CLAVE__';

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return responder({ error: 'cuerpo inválido' }); }
  if (d.clave !== CLAVE) return responder({ error: 'clave incorrecta' });
  const cal = CalendarApp.getDefaultCalendar();
  if (d.accion === 'probar') return responder({ ok: true, calendario: cal.getName() });

  const ev = d.id ? cal.getEventById(d.id) : null;
  if (d.accion === 'borrar') {
    if (ev) ev.deleteEvent();
    return responder({ ok: true });
  }
  if (d.accion !== 'guardar') return responder({ error: 'acción desconocida' });

  const inicio = new Date(d.inicio);
  const fin = new Date(d.fin);
  if (isNaN(inicio) || isNaN(fin)) return responder({ error: 'fecha inválida' });
  const invitados = (d.invitados || []).filter(function (c) { return /^[^@\s]+@[^@\s]+$/.test(c); });
  let evento = ev;
  if (evento) {
    evento.setTitle(d.titulo);
    evento.setTime(inicio, fin);
    evento.setLocation(d.lugar || '');
    evento.setDescription(d.descripcion || '');
    const ya = evento.getGuestList().map(function (g) { return g.getEmail().toLowerCase(); });
    invitados.forEach(function (c) { if (ya.indexOf(c.toLowerCase()) < 0) evento.addGuest(c); });
  } else {
    evento = cal.createEvent(d.titulo, inicio, fin, {
      location: d.lugar || '', description: d.descripcion || '',
      guests: invitados.join(','), sendInvites: invitados.length > 0,
    });
    evento.addPopupReminder(24 * 60); // un día antes
    evento.addPopupReminder(120);     // dos horas antes
  }
  return responder({ ok: true, id: evento.getId() });
}

function responder(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
