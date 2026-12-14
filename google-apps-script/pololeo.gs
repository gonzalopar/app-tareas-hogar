// Pololeo → Google Calendar. Se pega en https://script.google.com (proyecto nuevo) y se
// implementa como "Aplicación web": Ejecutar como "Yo", Quién tiene acceso "Cualquier usuario".
// La app le envía los panoramas confirmados y este script crea, mueve o borra el evento en tu
// calendario principal. La CLAVE la genera la app (Pololeo → Ajustes → Copiar script).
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
  let evento = ev;
  if (evento) {
    evento.setTitle(d.titulo);
    evento.setTime(inicio, fin);
    evento.setLocation(d.lugar || '');
    evento.setDescription(d.descripcion || '');
  } else {
    evento = cal.createEvent(d.titulo, inicio, fin, { location: d.lugar || '', description: d.descripcion || '' });
    evento.addPopupReminder(24 * 60); // un día antes
    evento.addPopupReminder(120);     // dos horas antes
  }
  return responder({ ok: true, id: evento.getId() });
}

function responder(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
