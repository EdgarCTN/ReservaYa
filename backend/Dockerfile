FROM python:3.12-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
# La API, el worker y beat no necesitan ser root. Solo pueden escribir en uploads
RUN useradd --system --uid 10001 --no-create-home app && mkdir -p uploads && chown app uploads
USER app
EXPOSE 8000
# Este es el arranque de producción; docker-compose.yml lo cambia en desarrollo.
# Render gratis no permite un paso previo, así que migra al arrancar. Define PORT
# --no-proxy-headers: la IP del cliente la decide PROXIES_DE_CONFIANZA, no uvicorn
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --no-proxy-headers"]
