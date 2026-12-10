#!/usr/bin/env bash
# Local deployment from a developer machine (no GitHub Actions, no OIDC role).
#
# Usage: infra/deploy-local.sh [aws-profile]        (default profile: iso-espe)
#
# Steps:
#   1. Preflight: AWS account guard, Terraform outputs, runtime parameter, SSM agent.
#   2. Build the backend image for the instance architecture and push it to ECR.
#   3. Run the SSM deploy document on EC2 (migrations, first-time seed, start).
#   4. Build Angular with the CloudFront API origin and publish the ZIP to Amplify.
#   5. Smoke tests: health, HTTPS redirect, CORS preflight, auth, SPA, closed origin.
#
# The working tree is deployed as-is, including uncommitted changes. The image tag
# is "<HEAD sha>-<epoch>-1" (the SSM document requires that shape and ECR tags are
# immutable, so every run gets a fresh tag).
#
# Optional environment variables:
#   SMOKE_EMAIL, SMOKE_PASSWORD  Credentials used to prove that the Authorization
#                                header survives CloudFront. Never printed.
#   SKIP_FRONTEND=1              Deploy only the backend.
#   SKIP_BACKEND=1               Publish only the frontend.
set -euo pipefail

EXPECTED_ACCOUNT=842177958701
PROFILE=${1:-${AWS_PROFILE:-iso-espe}}

if [[ $PROFILE == default ]]; then
  echo 'Refusing to use the "default" profile: it belongs to a different AWS account.' >&2
  exit 1
fi

export AWS_PROFILE=$PROFILE
export AWS_PAGER=''
unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN

repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
infra_dir="$repo_root/infra"
workdir=$(mktemp -d)
ecr_registry=''
cleanup() {
  rm -rf "$workdir"
  if [[ -n $ecr_registry ]]; then
    docker logout "$ecr_registry" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

step() { printf '\n==> %s\n' "$*"; }
fail() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

# ---------------------------------------------------------------------------
# 1. Preflight
# ---------------------------------------------------------------------------
step "Preflight (profile: $PROFILE)"

for tool in aws terraform docker jq zip curl python3 pnpm git; do
  command -v "$tool" >/dev/null || fail "Missing required tool: $tool"
done

account=$(aws sts get-caller-identity --query Account --output text) ||
  fail "aws sts get-caller-identity failed for profile $PROFILE. Run: aws configure --profile $PROFILE"
[[ $account == "$EXPECTED_ACCOUNT" ]] ||
  fail "Profile $PROFILE points to account $account, expected $EXPECTED_ACCOUNT."
echo "Account OK: $account"

tf_json=$(terraform -chdir="$infra_dir" output -json) ||
  fail 'Could not read Terraform outputs. Run terraform apply first (state must be in infra/).'
tf() {
  jq -er --arg key "$1" '.[$key].value | select(. != null)' <<< "$tf_json" ||
    fail "Terraform output $1 is missing. Is the infrastructure applied?"
}

AWS_REGION=$(tf aws_region)
export AWS_REGION AWS_DEFAULT_REGION=$AWS_REGION
ECR_REPOSITORY_URL=$(tf ecr_repository_url)
EC2_INSTANCE_ID=$(tf ec2_instance_id)
SSM_DEPLOY_DOCUMENT=$(tf ssm_deploy_document)
AMPLIFY_APP_ID=$(tf amplify_app_id)
AMPLIFY_BRANCH=$(tf amplify_branch)
API_ORIGIN=$(tf api_origin)
FRONTEND_ORIGIN=$(tf frontend_origin)
ORIGIN_DNS=$(tf api_origin_dns)
DOCKER_PLATFORM=$(tf docker_platform)
RUNTIME_PARAMETER=$(tf runtime_parameter)

[[ $API_ORIGIN =~ ^https://[a-z0-9.-]+$ ]] || fail "Unexpected api_origin: $API_ORIGIN"
[[ $FRONTEND_ORIGIN =~ ^https://[a-z0-9.-]+$ ]] || fail "Unexpected frontend_origin: $FRONTEND_ORIGIN"
echo "API origin:      $API_ORIGIN"
echo "Frontend origin: $FRONTEND_ORIGIN"
echo "Image platform:  $DOCKER_PLATFORM"

if [[ -n $(git -C "$repo_root" status --porcelain) ]]; then
  echo 'NOTE: the working tree has uncommitted changes; they are included in this deployment.'
fi

if [[ ${SKIP_BACKEND:-0} != 1 ]]; then
  # Only checks that the parameter exists. The value is never read here.
  found=$(aws ssm describe-parameters \
    --parameter-filters "Key=Name,Option=Equals,Values=$RUNTIME_PARAMETER" \
    --query 'length(Parameters)' --output text)
  [[ $found == 1 ]] ||
    fail "SSM parameter $RUNTIME_PARAMETER does not exist. Create it first (see infra/README.md)."

  echo 'Waiting for the SSM agent on the instance...'
  online=''
  for ((attempt = 1; attempt <= 60; attempt++)); do
    online=$(aws ssm describe-instance-information \
      --filters "Key=InstanceIds,Values=$EC2_INSTANCE_ID" \
      --query 'InstanceInformationList[0].PingStatus' --output text 2>/dev/null || true)
    [[ $online == Online ]] && break
    sleep 10
  done
  [[ $online == Online ]] || fail "Instance $EC2_INSTANCE_ID is not Online in Systems Manager."
fi

# ---------------------------------------------------------------------------
# 2. Backend image
# ---------------------------------------------------------------------------
if [[ ${SKIP_BACKEND:-0} != 1 ]]; then
  step 'Build and push the backend image'
  tag="$(git -C "$repo_root" rev-parse HEAD)-$(date +%s)-1"
  image="$ECR_REPOSITORY_URL:$tag"
  ecr_registry=${ECR_REPOSITORY_URL%%/*}

  docker build --platform "$DOCKER_PLATFORM" --tag "$image" "$repo_root/backend"
  aws ecr get-login-password --region "$AWS_REGION" |
    docker login --username AWS --password-stdin "$ecr_registry"
  docker push "$image"

  # -------------------------------------------------------------------------
  # 3. Remote deploy through SSM
  # -------------------------------------------------------------------------
  step "Deploy on $EC2_INSTANCE_ID (tag $tag)"
  command_id=$(aws ssm send-command --instance-ids "$EC2_INSTANCE_ID" \
    --document-name "$SSM_DEPLOY_DOCUMENT" --document-version '$LATEST' \
    --parameters "ImageTag=$tag" --timeout-seconds 600 \
    --query Command.CommandId --output text)
  echo "SSM command: $command_id"

  status=''
  for ((attempt = 1; attempt <= 90; attempt++)); do
    if status=$(aws ssm get-command-invocation --command-id "$command_id" \
      --instance-id "$EC2_INSTANCE_ID" --query Status --output text 2>"$workdir/ssm-error"); then
      case "$status" in
        Success) break ;;
        Pending | InProgress | Delayed) ;;
        *) break ;;
      esac
    elif ! grep -q InvocationDoesNotExist "$workdir/ssm-error"; then
      cat "$workdir/ssm-error" >&2
      exit 1
    fi
    sleep 10
  done
  output=$(aws ssm get-command-invocation --command-id "$command_id" \
    --instance-id "$EC2_INSTANCE_ID" \
    --query '[StandardOutputContent, StandardErrorContent]' --output text || true)
  printf '%s\n' "$output" | tail -n 40
  [[ $status == Success ]] || fail "Remote deploy ended with status: ${status:-unknown}"
fi

# ---------------------------------------------------------------------------
# 4. Frontend
# ---------------------------------------------------------------------------
if [[ ${SKIP_FRONTEND:-0} != 1 ]]; then
  step 'Build Angular and publish to Amplify'
  pnpm --dir "$repo_root/frontend" build

  site="$workdir/web"
  cp -R "$repo_root/frontend/dist/frontend/browser" "$site"

  # Point the SPA at the CloudFront API. Only HTML files carry the meta tag; the
  # JavaScript bundle merely contains the selector name and must stay untouched.
  python3 - "$site" "$API_ORIGIN" <<'PY'
from pathlib import Path
import sys

root, api = Path(sys.argv[1]), sys.argv[2]
placeholder = 'name="iso-api-base" content="/api"'
patched = 0
for page in root.rglob("*.html"):
    html = page.read_text(encoding="utf-8")
    if placeholder in html:
        page.write_text(
            html.replace(placeholder, f'name="iso-api-base" content="{api}/api"'),
            encoding="utf-8",
        )
        patched += 1
if f'content="{api}/api"' not in (root / "index.html").read_text(encoding="utf-8"):
    raise SystemExit("API base placeholder was not patched in index.html.")
print(f"Patched {patched} HTML file(s) with {api}/api")
PY
  (cd "$site" && zip -qr "$workdir/frontend.zip" .)

  deployment=$(aws amplify create-deployment --app-id "$AMPLIFY_APP_ID" --branch-name "$AMPLIFY_BRANCH")
  job_id=$(jq -er '.jobId' <<< "$deployment")
  upload_url=$(jq -er '.zipUploadUrl' <<< "$deployment")
  curl --silent --show-error --fail --retry 3 --max-time 120 \
    --upload-file "$workdir/frontend.zip" "$upload_url"
  aws amplify start-deployment --app-id "$AMPLIFY_APP_ID" --branch-name "$AMPLIFY_BRANCH" \
    --job-id "$job_id" --output json >/dev/null
  echo "Amplify job: $job_id"

  job_status=''
  for ((attempt = 1; attempt <= 60; attempt++)); do
    job_status=$(aws amplify get-job --app-id "$AMPLIFY_APP_ID" --branch-name "$AMPLIFY_BRANCH" \
      --job-id "$job_id" --query job.summary.status --output text)
    case "$job_status" in
      SUCCEED) break ;;
      PENDING | PROVISIONING | RUNNING) ;;
      *) fail "Amplify deployment ended with status $job_status." ;;
    esac
    sleep 10
  done
  [[ $job_status == SUCCEED ]] || fail 'Timed out waiting for Amplify.'
fi

# ---------------------------------------------------------------------------
# 5. Smoke tests
# ---------------------------------------------------------------------------
step 'Smoke tests'
pass() { printf '  PASS  %s\n' "$*"; }

# CloudFront may need a moment after a first apply; retry the health check.
curl --silent --show-error --fail --retry 20 --retry-all-errors --retry-delay 6 --max-time 20 \
  "$API_ORIGIN/api/health" | jq -e '.status == "ok"' >/dev/null || fail 'Health endpoint failed.'
pass "GET $API_ORIGIN/api/health"

location=$(curl --silent --max-time 15 --output /dev/null --write-out '%{http_code} %{redirect_url}' \
  "http://${API_ORIGIN#https://}/api/health")
[[ $location == "301 https://"* ]] || fail "HTTP did not redirect to HTTPS (got: $location)."
pass 'HTTP redirects to HTTPS'

curl --silent --show-error --fail --max-time 15 --request OPTIONS \
  --header "Origin: $FRONTEND_ORIGIN" --header 'Access-Control-Request-Method: POST' \
  --header 'Access-Control-Request-Headers: authorization,content-type' \
  --dump-header "$workdir/cors-headers" --output /dev/null "$API_ORIGIN/api/session"
tr -d '\r' < "$workdir/cors-headers" |
  grep -Fxi "access-control-allow-origin: $FRONTEND_ORIGIN" >/dev/null ||
  fail "CORS preflight did not allow $FRONTEND_ORIGIN."
pass "CORS preflight allows $FRONTEND_ORIGIN"

code=$(curl --silent --max-time 15 --output /dev/null --write-out '%{http_code}' "$API_ORIGIN/api/session")
[[ $code == 401 ]] || fail "GET /api/session without a token returned $code, expected 401."
pass 'Protected endpoint answers 401 without a token (request reaches NestJS)'

if [[ -n ${SMOKE_EMAIL:-} && -n ${SMOKE_PASSWORD:-} ]]; then
  token=$(jq -n --arg email "$SMOKE_EMAIL" --arg password "$SMOKE_PASSWORD" \
    '{email: $email, password: $password}' |
    curl --silent --show-error --fail --max-time 20 --request POST \
      --header 'Content-Type: application/json' --data @- "$API_ORIGIN/api/session" |
    jq -er '.token') || fail 'Login through CloudFront failed.'
  code=$(curl --silent --max-time 15 --output /dev/null --write-out '%{http_code}' \
    --header "Authorization: Bearer $token" "$API_ORIGIN/api/session")
  [[ $code == 200 ]] || fail "Authenticated GET /api/session returned $code: Authorization was not forwarded."
  pass 'Login and Bearer authentication work through CloudFront'
else
  echo '  SKIP  Authorization forwarding (set SMOKE_EMAIL and SMOKE_PASSWORD to test it)'
fi

if [[ ${SKIP_FRONTEND:-0} != 1 ]]; then
  curl --silent --show-error --fail --retry 6 --retry-all-errors --retry-delay 5 --max-time 20 \
    "$FRONTEND_ORIGIN/" --output "$workdir/home.html"
  grep -Fq "name=\"iso-api-base\" content=\"$API_ORIGIN/api\"" "$workdir/home.html" ||
    fail 'Published index.html does not point to the CloudFront API.'
  curl --silent --show-error --fail --max-time 20 "$FRONTEND_ORIGIN/evaluaciones" --output /dev/null
  pass "Frontend reachable at $FRONTEND_ORIGIN (login page and /evaluaciones)"
fi

# The instance must not be reachable directly; only CloudFront may use port 80.
if curl --silent --max-time 6 --output /dev/null "http://$ORIGIN_DNS/api/health"; then
  echo "  WARN  The origin $ORIGIN_DNS answers directly on port 80. Check the security group."
else
  pass 'Origin is not reachable directly from this machine'
fi

step 'Done'
echo "Frontend: $FRONTEND_ORIGIN"
echo "API:      $API_ORIGIN"
