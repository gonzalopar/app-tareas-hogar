# Tareas del hogar

App web instalable (PWA) para repartir las tareas de la casa entre dos perfiles, con sincronización en tiempo real vía Supabase.

## Reglas

- Las tareas tienen **periodicidad** (`diario`, `semanal`, `mensual`) y **puntos**.
- Cada perfil **toma** las tareas que quiera. Una tarea tomada queda bloqueada para el otro perfil hasta que se suelte.
- **Completa** se puede pulsar una vez por período: día calendario, semana (domingo 22:00 a domingo 22:00) o mes calendario, siempre en hora de Chile (`America/Santiago`).
- Una tarea tomada que llega al fin de su período sin completarse **resta** sus puntos. La resta se carga en la semana en que vence el período.
- **Transferencias**: en Mis tareas se ven las tareas del otro perfil. Si hiciste una que no es tuya, presiona *Lo hice yo*; el otro perfil recibe una solicitud y, si la aprueba, los puntos de esa ocurrencia pasan a quien la hizo y al dueño no se le resta.
- **Premios**: recompensas con un costo en puntos. El saldo canjeable es todo lo ganado (menos lo restado) menos lo ya canjeado; canjear no altera los puntajes semanales. Un canje se puede anular durante 24 h.
- **Historial**: gráfico de puntos por semana (últimas 8) y por mes (últimos 6).
- **Recordatorios push** (función `avisos`, cada 15 min): tarea diaria sin completar a las 20:00, semanal el domingo a las 18:00, mensual el último día a las 10:00. **Resumen** el domingo a las 22:00 con el ganador y lo no cumplido; también aparece en la app hasta 3 días después del cierre.
- La semana **cierra los domingos a las 22:00** hora de Chile. El historial de semanas cerradas queda en la pestaña Puntajes.
- El Excel se carga desde la app (pestaña Lista → Cargar Excel). Primera fila: `Tarea | Periodicidad | Puntos`. Las tareas con el mismo nombre se actualizan, las nuevas se agregan y no se borra nada.

## Puesta en marcha

1. **Supabase**: crear un proyecto gratuito. En *SQL Editor* ejecutar `supabase/schema.sql` y luego, en orden, `supabase/migracion-002-transferencias.sql` y `supabase/migracion-003-premios-y-avisos.sql`.
2. En *Authentication → Users → Add user* crear la cuenta compartida del hogar (correo y contraseña).
3. En *Authentication → Sign In / Providers* desactivar **Allow new users to sign up** para que nadie más pueda crear cuentas.
4. En *Settings → API Keys* copiar la URL del proyecto y la **publishable key**.
5. Poner la URL y la publishable key en `.env.production`. **GitHub**: en *Settings → Pages* elegir *Source: GitHub Actions*.
6. Abrir la URL publicada en Chrome de cada Android y usar *Agregar a pantalla principal / Instalar app*.

## Función de avisos (Supabase Edge Functions)

`supabase/functions/avisos/fuente.ts` se empaqueta con `npm run funcion` en `index.ts` (un solo archivo). Se despliega pegándolo en el editor de Edge Functions con el nombre `avisos` y la verificación JWT desactivada (se protege con el encabezado `x-cron-secret`). Secretos de la función: `VAPID_KEYS` (JSON con las claves JWK) y `CRON_SECRET`. La clave pública VAPID está en `src/lib/push.ts`. La programación se hace con `pg_cron` + `pg_net` cada 15 minutos.

## Desarrollo

Vista de demostración con datos ficticios: `npm run dev` y abrir `http://localhost:5173/?demo`.


```sh
cp .env.example .env.local   # completar valores
npm install
npm test
npm run dev
```
