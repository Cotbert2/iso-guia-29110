#!/usr/bin/env bash
set -euo pipefail
export AWS_PAGER=''

for name in AWS_REGION ECR_REPOSITORY_URL EC2_INSTANCE_ID SSM_DEPLOY_DOCUMENT \
  AMPLIFY_APP_ID AMPLIFY_BRANCH API_ORIGIN FRONTEND_ORIGIN; do
  if [[ -z ${!name:-} ]]; then
    printf 'Falta la variable de despliegue %s.\n' "$name" >&2
    exit 1
  fi
done

if [[ ! $API_ORIGIN =~ ^https://[a-z0-9.-]+$ || ! $FRONTEND_ORIGIN =~ ^https://[a-z0-9.-]+$ ]]; then
  echo 'API_ORIGIN y FRONTEND_ORIGIN deben ser orígenes HTTPS sin ruta.' >&2
  exit 1
fi

workdir=$(mktemp -d)
trap 'rm -rf "$workdir"' EXIT
unzip -q release/frontend.zip -d "$workdir/web"
python3 - "$workdir/web/index.html" "$API_ORIGIN" <<'PY'
from pathlib import Path
import sys

index = Path(sys.argv[1])
html = index.read_text(encoding="utf-8")
placeholder = 'name="iso-api-base" content="/api"'
if html.count(placeholder) != 1:
    raise SystemExit("No se encontró una única configuración de la API en el artefacto.")
index.write_text(
    html.replace(placeholder, f'name="iso-api-base" content="{sys.argv[2]}/api"'),
    encoding="utf-8",
)
PY
(cd "$workdir/web" && zip -qr "$workdir/frontend.zip" .)

tag="$GITHUB_SHA-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
image="$ECR_REPOSITORY_URL:$tag"
registry=${ECR_REPOSITORY_URL%%/*}
aws ecr get-login-password --region "$AWS_REGION" |
  docker login --username AWS --password-stdin "$registry"
docker load --input release/backend.tar.gz
docker tag "iso-guia-backend:$GITHUB_SHA" "$image"
docker push "$image"

command_id=$(aws ssm send-command --instance-ids "$EC2_INSTANCE_ID" \
  --document-name "$SSM_DEPLOY_DOCUMENT" --document-version '$LATEST' \
  --parameters "ImageTag=$tag" --timeout-seconds 600 --query Command.CommandId --output text)
printf 'Comando SSM: %s\n' "$command_id"
for ((attempt = 1; attempt <= 72; attempt++)); do
  if status=$(aws ssm get-command-invocation --command-id "$command_id" \
    --instance-id "$EC2_INSTANCE_ID" --query Status --output text 2>"$workdir/ssm-error"); then
    case "$status" in
      Success) break ;;
      Pending|InProgress|Delayed) ;;
      *) echo "El despliegue en EC2 terminó en $status." >&2; exit 1 ;;
    esac
  elif ! grep -q InvocationDoesNotExist "$workdir/ssm-error"; then
    cat "$workdir/ssm-error" >&2
    exit 1
  fi
  sleep 10
done
[[ ${status:-} == Success ]] || { echo 'Tiempo de espera agotado en EC2.' >&2; exit 1; }

curl --silent --show-error --fail --retry 15 --retry-all-errors --retry-delay 5 \
  --max-time 15 "$API_ORIGIN/api/health" | jq -e '.status == "ok"'
curl --silent --show-error --fail --max-time 15 --request OPTIONS \
  --header "Origin: $FRONTEND_ORIGIN" --header 'Access-Control-Request-Method: POST' \
  --header 'Access-Control-Request-Headers: authorization,content-type' \
  --dump-header "$workdir/cors-headers" --output /dev/null "$API_ORIGIN/api/session"
tr -d '\r' < "$workdir/cors-headers" |
  grep -Fxi "access-control-allow-origin: $FRONTEND_ORIGIN" >/dev/null

deployment=$(aws amplify create-deployment --app-id "$AMPLIFY_APP_ID" --branch-name "$AMPLIFY_BRANCH")
job_id=$(jq -er '.jobId' <<< "$deployment")
upload_url=$(jq -er '.zipUploadUrl' <<< "$deployment")
curl --silent --show-error --fail --retry 3 --max-time 120 \
  --upload-file "$workdir/frontend.zip" "$upload_url"
aws amplify start-deployment --app-id "$AMPLIFY_APP_ID" --branch-name "$AMPLIFY_BRANCH" \
  --job-id "$job_id" --output json >/dev/null
printf 'Job de Amplify: %s\n' "$job_id"
for ((attempt = 1; attempt <= 60; attempt++)); do
  status=$(aws amplify get-job --app-id "$AMPLIFY_APP_ID" --branch-name "$AMPLIFY_BRANCH" \
    --job-id "$job_id" --query job.summary.status --output text)
  case "$status" in
    SUCCEED) break ;;
    PENDING|PROVISIONING|RUNNING) ;;
    *) echo "El despliegue en Amplify terminó en $status." >&2; exit 1 ;;
  esac
  sleep 10
done
[[ $status == SUCCEED ]] || { echo 'Tiempo de espera agotado en Amplify.' >&2; exit 1; }

curl --silent --show-error --fail --retry 6 --retry-all-errors --retry-delay 5 --max-time 15 \
  "$FRONTEND_ORIGIN/evaluaciones" --output "$workdir/published.html"
grep -Fq "name=\"iso-api-base\" content=\"$API_ORIGIN/api\"" "$workdir/published.html"
