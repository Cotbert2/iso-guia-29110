#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

cluster=$(mktemp -d "${TMPDIR:-/tmp}/iso29110-e2e.XXXXXX")
initdb -A trust -D "$cluster/data" >/dev/null
pg_ctl -D "$cluster/data" -l "$cluster/server.log" -o "-k $cluster -h '' -p 55474" start >/dev/null
smtp_pid=
trap 'if [ -n "$smtp_pid" ]; then kill "$smtp_pid" 2>/dev/null || true; fi; pg_ctl -D "$cluster/data" -m fast stop >/dev/null' EXIT
export DATABASE_URL="postgresql://localhost:55474/postgres?host=$cluster"
export JWT_SECRET="$(openssl rand -hex 32)"
export ISO_ADMIN_EMAIL=admin@example.test
export ISO_ADMIN_PASSWORD="$(openssl rand -hex 16)"
export ISO_SEED_DEMO=true
export EVIDENCE_DIRECTORY="$cluster/evidence"
pnpm --dir ../backend build
pnpm --dir ../backend db:migrate
pnpm --dir ../backend db:seed
ISO_DATABASE_INTEGRATION=true pnpm --dir ../backend test:e2e --runInBand
export ISO_SMTP_CAPTURE="$cluster/smtp.jsonl"
export SMTP_URL=smtp://127.0.0.1:5525
export SMTP_FROM=reports@example.test
node e2e/smtp-fixture.cjs &
smtp_pid=$!
pnpm test:e2e
