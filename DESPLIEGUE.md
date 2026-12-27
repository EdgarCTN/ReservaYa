# Publicar ReservaYa

Frontend en Vercel, API en Render, base de datos en Neon, fotos en Cloudinary y correo en Brevo. Todo en planes gratuitos, revisados el 27 de diciembre de 2026. Vuelve a mirarlos antes de crear cada cuenta.

Ninguna clave se escribe en el repositorio: van en los paneles de Render y Vercel.

## Lo que implica el plan gratuito

- Render duerme la API a los 15 minutos sin visitas y tarda cerca de un minuto en despertar. Da 750 horas al mes: alcanza para un solo servicio siempre despierto.
- Neon da 100 CU-horas al mes y suspende la base a los 5 minutos sin consultas. Por eso las tareas periódicas corren cada hora.
- El plan Hobby de Vercel es solo para uso no comercial.
- No se usa la base gratuita de Render porque vence a los 30 días.

## 1. Preparar dos claves

```bash
openssl rand -hex 32   # JWT_SECRETO
openssl rand -hex 32   # SECRETO_ORIGEN
```

Guárdalas en un gestor de claves.

## 2. Neon (base de datos)

1. Crea un proyecto en una región del este de EE. UU. (por ejemplo, Ohio).
2. En "Connect", desactiva "Connection pooling" y copia la cadena. El servidor no debe contener `-pooler`.

## 3. Cloudinary (fotos)

Crea la cuenta y copia `CLOUDINARY_URL` de la sección de claves de API. Tiene la forma `cloudinary://CLAVE:SECRETO@NUBE`.

## 4. Brevo (correo)

1. Verifica el remitente (tu correo).
2. Crea una clave de API (no una de SMTP).
3. En Security, Authorized IPs, desactiva el bloqueo de IP desconocidas. Las IP de Render cambian.

Brevo desactiva una clave que pasa 90 días sin usarse.

## 5. Render (API)

Crea un "Web Service" desde tu repositorio de GitHub:

| Campo | Valor |
|---|---|
| Language | Docker |
| Root Directory | `backend` |
| Region | La más cercana a la de Neon |
| Instance Type | Free |
| Health Check Path | `/api/salud` |

Variables de entorno:

| Variable | Valor |
|---|---|
| `ENTORNO` | `produccion` |
| `DATABASE_URL` | la cadena de Neon |
| `JWT_SECRETO` | la primera clave |
| `SECRETO_ORIGEN` | la segunda clave |
| `URL_FRONTEND` | `https://tu-proyecto.vercel.app` |
| `CORS_ORIGENES` | la misma dirección |
| `CLOUDINARY_URL` | la de Cloudinary |
| `BREVO_API_KEY` | la de Brevo |
| `CORREO_REMITENTE` | el correo verificado |
| `MINUTOS_ENTRE_TAREAS` | `60` |
| `PROXIES_DE_CONFIANZA` | `0` (se ajusta en el paso 8) |

No definas `REDIS_URL`. La dirección de Vercel aún no existe: pon la que esperas tener y corrígela en el paso 6.

Las migraciones corren solas al arrancar. Comprueba `https://TU-SERVICIO.onrender.com/api/salud`. Cualquier otra ruta directa responde 403, y así debe ser.

## 6. Vercel (frontend)

1. En `frontend/vercel.json` cambia `CAMBIA-ESTO.onrender.com` por tu dirección de Render. Haz commit y push.
2. En Vercel importa el repositorio con Root Directory `frontend` y preset Vite.
3. Antes de desplegar, agrega la variable `SECRETO_ORIGEN` con el mismo valor que en Render.
4. Copia el dominio corto del proyecto (en Domains, no la dirección de un despliegue) y ponlo en `URL_FRONTEND` y `CORS_ORIGENES` de Render.

Comprueba `https://tu-proyecto.vercel.app/api/categorias`: debe responder `[]`.

## 7. Crear el administrador

Desde tu equipo, contra la base de Neon. La cadena no queda en el historial:

```bash
read -rsp "Pega la cadena de Neon: " DATABASE_URL; echo
export DATABASE_URL
docker compose run --rm --no-deps -e DATABASE_URL backend python -m app.crear_admin
unset DATABASE_URL
```

Si Git Bash dice que no hay TTY, antepón `winpty` a `docker compose`.

## 8. Ajustar PROXIES_DE_CONFIANZA

1. Entra al sitio como administrador y abre `/api/admin/conexion`.
2. Busca tu IP pública (cualquier página de "cuál es mi IP") dentro de `x_forwarded_for`.
3. Cuenta su posición desde la derecha: si es la última, es 1; la penúltima, 2.
4. Pon ese número en Render, espera el despliegue y confirma que `ip_detectada` es tu IP.

Con `0`, todas las visitas parecen la misma persona y comparten los límites de intentos. En la primera publicación llegaron cuatro direcciones y la propia era la primera, o sea `4`; compruébalo, porque puede cambiar.

## 9. Programador externo (opcional)

Sin él, la API se duerme y algún recordatorio puede llegar tarde o no llegar. Con él, gasta horas del límite mensual de Render, que comparten **todos** los servicios gratuitos de tu cuenta; al agotarlo se suspenden hasta el mes siguiente.

Si lo quieres, crea en cron-job.org una tarea hacia `https://TU-SERVICIO.onrender.com/api/salud`. Para que solo actúe de día usa la zona `America/Lima` y la expresión `*/10 8-19 * * *` (unas 375 horas al mes). Si tienes otros servicios en Render, no la crees.

## 10. Contenido y comprobación

1. Como administrador crea las categorías.
2. Registra una cuenta de dueño, apruébala y publica unos espacios ficticios con fotos propias o libres.
3. Con una cuenta de cliente reserva, sube un comprobante de prueba y apruébalo.
4. Pide recuperar la clave y revisa que llegue el correo (mira también en spam).
