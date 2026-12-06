# Tareas del hogar

App web instalable (PWA) para repartir las tareas de la casa entre dos perfiles, con sincronización en tiempo real vía Supabase.

## Reglas

- Las tareas tienen **periodicidad** (`diario`, `semanal`, `mensual`) y **puntos**.
- Cada perfil **toma** las tareas que quiera. Una tarea tomada queda bloqueada para el otro perfil hasta que se suelte.
- **Completa** se puede pulsar una vez por período: día calendario, semana (domingo 22:00 a domingo 22:00) o mes calendario, siempre en hora de Chile (`America/Santiago`).
- Una tarea tomada que llega al fin de su período sin completarse **resta** sus puntos. La resta se carga en la semana en que vence el período.
- **Transferencias**: en Mis tareas se ven las tareas del otro perfil. Si hiciste una que no es tuya, presiona *Lo hice yo*; el otro perfil recibe una solicitud y, si la aprueba, los puntos de esa ocurrencia pasan a quien la hizo y al dueño no se le resta.
- La semana **cierra los domingos a las 22:00** hora de Chile. El historial de semanas cerradas queda en la pestaña Puntajes.
- El Excel se carga desde la app (pestaña Lista → Cargar Excel). Primera fila: `Tarea | Periodicidad | Puntos`. Las tareas con el mismo nombre se actualizan, las nuevas se agregan y no se borra nada.

## Puesta en marcha

1. **Supabase**: crear un proyecto gratuito. En *SQL Editor* ejecutar `supabase/schema.sql` y luego `supabase/migracion-002-transferencias.sql`.
2. En *Authentication → Users → Add user* crear la cuenta compartida del hogar (correo y contraseña).
3. En *Authentication → Sign In / Providers* desactivar **Allow new users to sign up** para que nadie más pueda crear cuentas.
4. En *Settings → API Keys* copiar la URL del proyecto y la **publishable key**.
5. Poner la URL y la publishable key en `.env.production`. **GitHub**: en *Settings → Pages* elegir *Source: GitHub Actions*.
6. Abrir la URL publicada en Chrome de cada Android y usar *Agregar a pantalla principal / Instalar app*.

## Desarrollo

Vista de demostración con datos ficticios: `npm run dev` y abrir `http://localhost:5173/?demo`.


```sh
cp .env.example .env.local   # completar valores
npm install
npm test
npm run dev
```
