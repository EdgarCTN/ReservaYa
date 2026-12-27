# ReservaYa

Plataforma para alquilar espacios por horas en Perú: canchas deportivas, salas de reuniones, estudios de foto o ensayo y locales para eventos. Es un proyecto de portafolio con datos ficticios; no mueve dinero.

**Sitio:** https://AQUI-TU-DOMINIO.vercel.app

La API gratuita se duerme tras 15 minutos sin visitas, así que la primera carga puede tardar cerca de un minuto.

<!--
Capturas: guarda las imágenes en docs/capturas/ y descomenta estas líneas.

![Búsqueda de espacios](docs/capturas/busqueda.png)
![Ficha y reserva](docs/capturas/ficha.png)
![Reservas recibidas por el dueño](docs/capturas/dueno.png)
-->

## Qué hace

- **Cliente:** busca por categoría, distrito, fecha, hora, capacidad y precio; reserva por horas; sube su comprobante de Yape o transferencia; cancela, reprograma y califica.
- **Dueño:** publica espacios con fotos, horarios, precios por franja y bloqueos; aprueba pagos; registra reservas presenciales; ve calendario y reportes.
- **Administrador:** aprueba dueños y espacios, administra categorías y sus atributos, desactiva cuentas y responde reclamos.

## Reglas principales

- Una reserva sin comprobante vence a los 15 minutos. Cada cliente puede tener hasta 3 sin pagar.
- Se reserva con hasta 90 días de anticipación.
- Si cancela el cliente una reserva confirmada: devolución total con 48 horas o más, la mitad entre 24 y 48, nada después. Si cancela el dueño, devolución total.
- Se reprograma una sola vez, con 48 horas o más, a un horario de igual duración que no cueste más.
- La aplicación registra los montos; el dueño devuelve el dinero por fuera.

## Tecnología

| Parte | Herramientas |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind |
| API | FastAPI, SQLAlchemy, Alembic |
| Datos | PostgreSQL, Redis y Celery (en desarrollo) |
| Servicios | Cloudinary (fotos), Brevo (correo) |
| Pruebas | pytest, Vitest, Playwright, GitHub Actions |
| Producción | Vercel, Render (Docker) y Neon |

## Decisiones de diseño

- **Sin reservas cruzadas:** la API bloquea la fila del espacio al reservar, y PostgreSQL tiene además una restricción `EXCLUDE` como última barrera. Hay pruebas con peticiones simultáneas.
- **El servidor decide:** precio, estado, rol y permisos nunca se toman de lo que envía el navegador.
- **Un solo origen:** el navegador llama a `/api` en el mismo dominio y Vercel lo reenvía a Render. La sesión va en una cookie `HttpOnly` y `SameSite=Lax`.
- **Horas:** se guardan en UTC y se muestran en hora de Lima.
- **Adaptado a planes gratuitos:** sin Redis en producción, la API ejecuta las tareas periódicas cada hora para no agotar la cuota de la base.

## Seguridad

- Claves con Argon2.
- Comprobantes privados, visibles solo para quien participa en la reserva y el administrador.
- Límite de intentos en inicio de sesión, registro y recuperación de clave.
- Peticiones de más de 6 MB rechazadas; las fotos se vuelven a generar sin datos EXIF.
- En producción la API no arranca con claves débiles y solo acepta las peticiones que pasan por Vercel.
- Los contenedores del backend no corren como root.

## Ejecutarlo en tu equipo

Necesitas Docker Desktop y Git Bash.

```bash
cp .env.example .env
docker compose up --build
```

Antes del primer arranque edita `.env`: cambia la clave de la base, pon un `JWT_SECRETO` (`openssl rand -hex 32`) y una `CLAVE_EJEMPLO` de 8 caracteres o más. Luego, en otra terminal, crea las tablas y los datos ficticios:

```bash
docker compose exec backend alembic upgrade head
docker compose exec backend python -m app.datos_ejemplo
```

| Servicio | Dirección |
| --- | --- |
| Aplicación | http://localhost:5173 |
| Documentación de la API | http://localhost:8000/api/docs |

Las cuentas de ejemplo son `admin@ejemplo.test`, `duena@ejemplo.test` y `cliente@ejemplo.test`, con la clave de `CLAVE_EJEMPLO`. Sin las variables de Brevo, los correos salen en `docker compose logs worker`. Sin `CLOUDINARY_URL`, las fotos se guardan en `backend/uploads`.

Para detenerlo usa `Ctrl+C` y `docker compose down`. Si cambias dependencias, reconstruye con `docker compose up --build -V`.

## Pruebas

```bash
docker compose exec backend pytest
docker compose exec frontend npm test
docker compose exec frontend npm run build
bash e2e.sh
```

Las del backend usan una base aparte. `e2e.sh` levanta una pila limpia, recorre en el navegador la publicación de un espacio y una reserva con pago, y la borra al terminar. GitHub Actions corre todo en cada cambio.

## Despliegue

Los pasos están en [DESPLIEGUE.md](DESPLIEGUE.md).

## Limitaciones conocidas

- El pago se verifica a mano; no hay pasarela.
- En el plan gratuito los recordatorios solo salen mientras la API está despierta.
- El límite de intentos vive en memoria y se reinicia con el servicio.
- El registro permite saber si un correo ya tiene cuenta, y los reclamos no tienen límite de envíos.

## Notas para Git Bash

Si aparece un error de TTY, antepón `winpty`. Si un comando de Docker recibe una ruta del contenedor como `/app`, antepón `MSYS_NO_PATHCONV=1`.
