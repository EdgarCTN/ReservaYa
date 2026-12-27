#!/usr/bin/env bash
# Pruebas de extremo a extremo en una pila limpia. Acepta opciones de Playwright:
#   bash e2e.sh --repeat-each=3
set -euo pipefail

cd "$(dirname "$0")"

# Claves desechables, nuevas en cada corrida
export JWT_E2E="$(openssl rand -hex 32)"
export CLAVE_E2E="$(openssl rand -hex 12)"

compose() { docker compose -f docker-compose.e2e.yml "$@"; }

limpiar() {
  codigo=$?
  if [ "$codigo" -ne 0 ]; then
    compose logs --tail=60 backend frontend || true
  fi
  compose down -v --remove-orphans
  exit "$codigo"
}
trap limpiar EXIT

compose build
# -T evita el error de TTY en Git Bash
compose run --rm -T e2e npx playwright test "$@"
