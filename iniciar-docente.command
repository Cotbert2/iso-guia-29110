#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

docker compose version >/dev/null
if ! docker info >/dev/null 2>&1; then
  printf 'Inicia Docker Desktop y vuelve a ejecutar este archivo.\n' >&2
  exit 1
fi

umask 077
config=.env.docente
if [[ ! -f "$config" ]]; then
  printf 'Ingresa la contraseña del docente que recibiste por separado.\n'
  IFS= read -r -s -p 'Contraseña: ' password
  printf '\n'
  if [[ ! "$password" =~ ^[a-zA-Z0-9_-]{12,}$ ]]; then
    printf 'Usa al menos 12 caracteres: letras, números, guion o guion bajo.\n' >&2
    exit 1
  fi
  postgres_password="$(openssl rand -hex 24)"
  jwt_secret="$(openssl rand -hex 32)"
  (
    set -o noclobber
    printf '%s\n' \
      "ISO_DOCENTE_PASSWORD=$password" \
      "ISO_POSTGRES_PASSWORD=$postgres_password" \
      "ISO_COMPOSE_DATABASE_URL=postgresql://iso_guia:$postgres_password@postgres:5432/iso_guia" \
      "JWT_SECRET=$jwt_secret" \
      "ISO_FRONTEND_PORT=58081" \
      "ISO_POSTGRES_PORT=55433" > "$config"
  )
  unset password postgres_password jwt_secret
fi

compose=(docker compose --env-file "$config" -p iso-guia-29110-docente -f compose.yaml -f compose.docente.yaml)
"${compose[@]}" up -d --build
port="$("${compose[@]}" port frontend 80)"
url="http://localhost:${port##*:}"
for ((attempt=0; attempt<90; attempt++)); do
  if curl --silent --fail --max-time 2 "$url/api/health" >/dev/null &&
     curl --silent --fail --max-time 2 "$url/" >/dev/null; then
    printf 'Aplicación lista en %s\nCuenta: dlgamboa1@espe.edu.ec\n' "$url"
    if command -v open >/dev/null && [[ "$(uname -s)" == Darwin ]]; then
      open "$url"
    elif command -v xdg-open >/dev/null; then
      xdg-open "$url"
    fi
    exit 0
  fi
  sleep 2
done
printf 'La aplicación no respondió a tiempo en %s.\n' "$url" >&2
"${compose[@]}" logs --tail 20 backend >&2
exit 1
