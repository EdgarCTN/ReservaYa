# ReservaYa

Plataforma para alquilar espacios por horas en Perú: canchas deportivas, salas de reuniones, estudios de foto o ensayo y locales para eventos. No incluye alojamiento por noches.

Es un proyecto de portafolio en construcción. Por ahora tiene la base: una API con ruta de salud, una pantalla inicial y la base de datos.

## Requisitos

Docker Desktop y Git Bash. No hace falta instalar Python, Node ni PostgreSQL.

## Cómo ejecutarlo

Con Docker Desktop abierto, desde la raíz del proyecto:

```bash
cp .env.example .env
docker compose up --build
```

Cambia la clave de la base de datos en `.env` antes del primer arranque.

| Servicio | Dirección |
| --- | --- |
| Aplicación | http://localhost:5173 |
| Estado de la API | http://localhost:8000/api/salud |
| Documentación de la API | http://localhost:8000/api/docs |

Para detenerlo usa `Ctrl+C` y luego `docker compose down`.

## Pruebas

Con los servicios encendidos, en otra terminal:

```bash
docker compose exec backend pytest
docker compose exec frontend npm test
docker compose exec frontend npm run build
```

## Notas para Git Bash

Si abres una consola dentro de un contenedor y aparece un error de TTY, antepón `winpty`:

```bash
winpty docker compose exec backend sh
```

Git Bash convierte rutas como `/app` en rutas de Windows. Si un comando de Docker recibe una ruta del contenedor, antepón `MSYS_NO_PATHCONV=1`.

Si cambias dependencias, reconstruye con `docker compose up --build -V`.
