# ReservaYa

Plataforma para alquilar espacios por horas en Perú: canchas deportivas, salas de reuniones, estudios de foto o ensayo y locales para eventos. No incluye alojamiento por noches.

Es un proyecto de portafolio en construcción. Por ahora tiene las cuentas (registro, inicio de sesión y recuperación de clave) la zona del dueño para publicar espacios, y la búsqueda con reserva por horas. El cliente paga subiendo su comprobante y puede cancelar o reprogramar; el dueño aprueba pagos y registra reservas presenciales. El dueño tiene calendario y reportes, los clientes califican, cualquiera puede presentar un reclamo y el administrador aprueba dueños y espacios desde su panel. Los cruces de reservas se impiden en PostgreSQL.

## Requisitos

Docker Desktop y Git Bash. No hace falta instalar Python, Node ni PostgreSQL.

## Cómo ejecutarlo

Con Docker Desktop abierto, desde la raíz del proyecto:

```bash
cp .env.example .env
docker compose up --build
```

Antes del primer arranque edita `.env`: cambia la clave de la base, pon un `JWT_SECRETO` (`openssl rand -hex 32`) y una `CLAVE_EJEMPLO` de 8 caracteres o más.

| Servicio | Dirección |
| --- | --- |
| Aplicación | http://localhost:5173 |
| Estado de la API | http://localhost:8000/api/salud |
| Documentación de la API | http://localhost:8000/api/docs |

Para detenerlo usa `Ctrl+C` y luego `docker compose down`.

## Base de datos

Con los servicios encendidos, crea las tablas y carga datos ficticios:

```bash
docker compose exec backend alembic upgrade head
docker compose exec backend python -m app.datos_ejemplo
```

Las cuentas de ejemplo son `admin@ejemplo.test`, `duena@ejemplo.test` y `cliente@ejemplo.test`, con la clave que pusiste en `CLAVE_EJEMPLO`.

## Correos y tareas

Con Docker, los correos pasan por Celery: `worker` los envía y `beat` vence cada minuto las reservas sin pagar, envía recordatorios (24 horas antes de la reserva y al dueño si no revisa un comprobante en 2 horas) y borra enlaces de recuperación vencidos. El inicio de sesión y la recuperación tienen límite de intentos. Sin `REDIS_URL` (Render gratis) la API hace ambas cosas.

Para enviar de verdad, crea una cuenta gratis en Brevo, verifica un remitente y completa `BREVO_API_KEY` y `CORREO_REMITENTE` en `.env`. Sin esos datos, el correo y el enlace de recuperación salen en `docker compose logs worker`. A las cuentas `.test` nunca se les envía nada.

## Fotos

En desarrollo se guardan en `backend/uploads`. En producción se usa Cloudinary mediante la variable `CLOUDINARY_URL`.

## Cancelaciones

Si el cliente cancela una reserva confirmada se le devuelve todo con 48 horas o más de anticipación, la mitad entre 24 y 48, y nada después. Si cancela el dueño, se devuelve todo. La aplicación registra el monto y el dueño devuelve el dinero por Yape o transferencia.

## Seguridad

- Claves con Argon2 y sesión en una cookie HttpOnly. El rol y el precio se deciden en el servidor.
- Cada usuario solo alcanza lo suyo; los comprobantes son privados.
- Límite de intentos en el inicio de sesión, el registro y la recuperación de clave.
- Las peticiones de más de 6 MB se cortan y las fotos se vuelven a generar sin datos EXIF.
- Con `ENTORNO=produccion` la API no arranca si las claves son débiles o las direcciones no usan HTTPS.
- Los contenedores del backend no corren como root.

## Pruebas

Las pruebas del backend usan una base aparte, que se crea sola, y no tocan tus datos.

Con los servicios encendidos, en otra terminal:

```bash
docker compose exec backend pytest
docker compose exec frontend npm test
docker compose exec frontend npm run build
```

### De extremo a extremo

Playwright recorre dos flujos completos en el navegador: un dueño publica un espacio que el administrador aprueba, y un cliente reserva, sube su comprobante y la dueña lo aprueba.

```bash
bash e2e.sh
```

Levanta una pila aparte, con la base vacía y el frontend compilado, y la borra al terminar. No toca tus datos ni necesita `.env`. La primera vez tarda porque descarga la imagen de Playwright. Si algo falla, el informe queda en `e2e/resultados/informe/index.html`.

## Integración continua

GitHub Actions corre en cada cambio las pruebas del backend con PostgreSQL, las del frontend con su compilación y, si ambas pasan, las de extremo a extremo.

## Notas para Git Bash

Si abres una consola dentro de un contenedor y aparece un error de TTY, antepón `winpty`:

```bash
winpty docker compose exec backend sh
```

Git Bash convierte rutas como `/app` en rutas de Windows. Si un comando de Docker recibe una ruta del contenedor, antepón `MSYS_NO_PATHCONV=1`.

Si cambias dependencias, reconstruye con `docker compose up --build -V`.
