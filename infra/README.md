# Infraestructura de ISO-Guía 29110

Esta infraestructura funciona en una cuenta de AWS sin dominio propio. Angular se publica como sitio estático en Amplify Hosting. El navegador envía las solicitudes con JWT Bearer a una distribución de CloudFront (`https://<id>.cloudfront.net`), que termina TLS con el certificado predeterminado de CloudFront y reenvía el tráfico por HTTP, puerto 80, a Caddy en EC2. Caddy reenvía `/api/*` a NestJS. PostgreSQL se ejecuta en la misma instancia, con un volumen persistente y sin puerto público. Los archivos de evidencia se guardan en S3 privado y el backend envía reportes mediante SES SMTP con TLS.

```
Navegador --HTTPS--> Amplify (Angular)
Navegador --HTTPS--> CloudFront --HTTP:80--> EC2 (Caddy -> NestJS -> PostgreSQL)
                                              |-> S3 (evidencias)   |-> SES SMTP
```

Terraform define la red, EC2 con IP elástica, CloudFront, el bucket, la identidad de correo en SES, ECR, Amplify y los roles de ejecución. Systems Manager (SSM) actualiza EC2 sin abrir SSH ni puertos de NestJS o PostgreSQL. El rol OIDC de GitHub Actions es opcional (`create_github_oidc`) y no interviene en el despliegue local.

## Decisiones de diseño

| Tema | Decisión | Motivo |
| --- | --- | --- |
| HTTPS sin dominio | CloudFront con el certificado `*.cloudfront.net` | Es la forma más simple de obtener HTTPS válido sin zona de Route 53 ni certificados propios. |
| Origen de CloudFront | DNS público de la IP elástica, HTTP puerto 80 | CloudFront exige un nombre DNS, no una IP. El tramo CloudFront a EC2 viaja sin cifrar dentro de la red de AWS; asume ese riesgo en una demostración. |
| Caché | Política administrada `Managed-CachingDisabled` | Es una API dinámica con autenticación. Nada se almacena en caché. |
| Cabeceras al origen | Política administrada `Managed-AllViewer` | CloudFront elimina `Authorization` de forma predeterminada. La documentación de AWS nombra esta política como una de las formas de reenviarla. También reenvía `Content-Type`, `Origin`, cookies y query strings. Con la caché desactivada no hay riesgo de servir respuestas autenticadas a otro usuario. |
| Grupo de seguridad | Una sola regla: TCP 80 desde la lista de prefijos `com.amazonaws.global.cloudfront.origin-facing` | Sin SSH, sin 443 y sin PostgreSQL público. La lista cuenta como 55 reglas y la cuota predeterminada es 60, así que no se puede agregar otra regla que la use. |
| Arquitectura | Graviton `t4g.small` (arm64) por defecto | La imagen del backend se construye de forma nativa en un Mac con Apple Silicon, sin emulación. El backend solo usa paquetes JavaScript sin módulos nativos y las imágenes `node:24-bookworm-slim`, `postgres:16` y `caddy:2.10-alpine` son multiarquitectura. Para volver a x86 usa `architecture = "x86_64"`. |
| SES | Una identidad de correo verificada (`ses_sender_email`) | No hay dominio donde publicar registros DKIM. |
| CORS | `FRONTEND_ORIGIN` es el dominio predeterminado de Amplify | Lo calcula Terraform (`https://main.<appId>.amplifyapp.com`). Angular recibe `https://<id>.cloudfront.net` como origen de la API. |

## Validación local

```sh
terraform -chdir=infra fmt -check -recursive
terraform -chdir=infra init -backend=false -input=false
terraform -chdir=infra validate
docker compose --env-file /dev/null -f infra/compose.production.yaml config --no-interpolate --quiet
bash -n infra/deploy-local.sh
```

Estas comprobaciones funcionan sin credenciales de AWS.

## Runbook de despliegue (en orden)

Todos los comandos usan el perfil `iso-espe` de la cuenta `842177958701`. NUNCA uses el perfil `default`: pertenece a otra cuenta. Terraform tiene el proveedor limitado a esa cuenta con `allowed_account_ids`.

### 1. Perfil y cuenta

```sh
aws configure --profile iso-espe
export AWS_PROFILE=iso-espe
aws sts get-caller-identity   # Account debe ser 842177958701
```

Si el resultado es otra cuenta, detente.

### 2. Infraestructura

```sh
cp infra/terraform.tfvars.example infra/terraform.tfvars   # edita ses_sender_email
terraform -chdir=infra init
terraform -chdir=infra plan -out=tfplan
terraform -chdir=infra apply tfplan
```

Un operador revisa el plan antes de aplicar. El plan crea, entre otros: VPC y subred pública, grupo de seguridad, instancia EC2 con IP elástica, distribución de CloudFront, bucket S3, repositorio ECR, aplicación y rama de Amplify, identidad de correo de SES, rol de la instancia y documento SSM. La creación de CloudFront tarda varios minutos.

Si activas `create_github_oidc = true` y la cuenta ya tiene el proveedor OIDC de GitHub, comprueba antes con `aws iam list-open-id-connect-providers` e indica su ARN en `github_oidc_provider_arn`. De lo contrario, `apply` falla con `EntityAlreadyExists`.

### 3. Verificación del remitente en SES

1. Al crear la identidad, SES envía un correo de verificación a `ses_sender_email`. Abre el mensaje y haz clic en el enlace.
2. Comprueba el estado:

```sh
aws sesv2 get-email-identity --email-identity "$(terraform -chdir=infra output -raw ses_sender_email)" \
  --query VerifiedForSendingStatus
```

3. La cuenta nueva está en el entorno de pruebas (sandbox) de SES: solo se puede enviar a destinatarios verificados. Verifica cada correo de destino con `aws sesv2 create-email-identity --email-identity <correo>` y el enlace que recibirá. Para enviar a cualquier destinatario, solicita el acceso de producción en la consola de SES. Los usuarios de demostración del seed no recibirán correos salvo que sus direcciones estén verificadas.
4. Crea las credenciales SMTP en la consola de SES (SMTP settings, Create SMTP credentials). Guarda el usuario y la contraseña SMTP solo para el paso siguiente.

### 4. Parámetro `SecureString` de SSM

El nombre aparece en la salida `runtime_parameter`. Guarda un objeto JSON con estos campos y la clave administrada `aws/ssm`. El valor no entra en Terraform, Git ni registros.

| Campo | Significado |
| --- | --- |
| `POSTGRES_PASSWORD` | Contraseña inicial de PostgreSQL, de al menos 16 caracteres. La rotación en una base existente requiere actualizar también el rol de PostgreSQL. |
| `JWT_SECRET` | Secreto del backend, de al menos 32 caracteres. |
| `SMTP_URL` | `smtps://USUARIO:CONTRASEÑA@email-smtp.REGION.amazonaws.com:465` con las credenciales SMTP de SES de esa región. Codifica en URL los caracteres especiales. Debe empezar por `smtps://` o el despliegue se aborta. |
| `ISO_ADMIN_EMAIL` | Correo de la cuenta administrativa inicial. |
| `ISO_ADMIN_PASSWORD` | Contraseña administrativa inicial, de al menos 12 caracteres. |

Escribe el JSON en un archivo temporal con permisos `600` fuera del repositorio, regístralo y elimínalo:

```sh
aws ssm put-parameter --name "$(terraform -chdir=infra output -raw runtime_parameter)" \
  --type SecureString --key-id alias/aws/ssm --value file://$HOME/runtime.json
shred -u "$HOME/runtime.json" 2>/dev/null || rm -P "$HOME/runtime.json"
```

### 5. Despliegue

```sh
SMOKE_EMAIL=<ISO_ADMIN_EMAIL> SMOKE_PASSWORD=<ISO_ADMIN_PASSWORD> infra/deploy-local.sh iso-espe
```

El script verifica la cuenta, construye la imagen para la plataforma de la salida `docker_platform`, la sube a ECR, ejecuta el documento SSM (migraciones, carga del catálogo y de la cuenta administrativa en el primer despliegue, arranque), compila Angular con el origen de CloudFront, publica el ZIP en Amplify y ejecuta las pruebas de humo. Despliega el árbol de trabajo tal como está, incluidos los cambios sin confirmar. `SMOKE_EMAIL` y `SMOKE_PASSWORD` son opcionales; sirven para comprobar que `Authorization` llega a NestJS a través de CloudFront. Para repetir solo una parte usa `SKIP_BACKEND=1` o `SKIP_FRONTEND=1`.

### 6. Pruebas de humo

El script ejecuta lo siguiente y se detiene en el primer fallo:

- `GET <api_origin>/api/health` devuelve `{"status":"ok"}`.
- `http://` redirige con 301 a `https://`.
- El preflight CORS desde el origen de Amplify devuelve `Access-Control-Allow-Origin` con ese origen.
- `GET /api/session` sin token devuelve 401 (la solicitud llega a NestJS).
- Con las credenciales opcionales: inicio de sesión y `GET /api/session` con Bearer devuelven 200.
- La página de Amplify carga y su `index.html` apunta a la API de CloudFront; `/evaluaciones` también carga.
- El origen no responde directamente en el puerto 80 desde fuera de CloudFront.

Después abre `frontend_origin` en el navegador, inicia sesión, sube una evidencia pequeña y genera un reporte.

### 7. Desmontaje y costo

```sh
terraform -chdir=infra destroy
aws ssm delete-parameter --name /iso-guia-29110/production/runtime
```

El bucket y el repositorio de ECR se eliminan con su contenido (`force_destroy` y `force_delete`). El disco raíz se elimina con la instancia, por lo que los datos de PostgreSQL se pierden: respalda antes si los necesitas. El parámetro de SSM no está en el estado de Terraform y se borra aparte. Las credenciales SMTP (usuario IAM creado desde la consola de SES) también se eliminan manualmente. Verifica que no queden volúmenes EBS, IPs elásticas ni distribuciones en la consola. La distribución de CloudFront tarda varios minutos en eliminarse.

Costo mensual aproximado en us-east-1 con la instancia encendida todo el mes (estimación con precios de lista, verifícala en la calculadora de AWS):

| Recurso | USD/mes |
| --- | --- |
| EC2 `t4g.small` (0,0168 USD/h) | 12,3 |
| Disco gp3 de 24 GB | 1,9 |
| IPv4 pública / IP elástica (0,005 USD/h) | 3,7 |
| CloudFront, Amplify, S3, ECR, SES, SSM (volumen de demostración) | menos de 1 |
| Total | cerca de 18 (unos 0,60 por día) |

Para una demostración de uno o dos días el costo es de pocos dólares. Ejecuta el desmontaje al terminar.

## Límites y riesgos conocidos

- **Tiempo de espera:** CloudFront espera 60 s la respuesta del origen (`origin_read_timeout`; el valor predeterminado es 30 s). Las solicitudes POST y PUT no se reintentan. Un envío de reporte que renderiza el archivo y envía hasta 25 correos puede superar ese tiempo y devolver 504 aunque el backend siga trabajando.
- **Subida de evidencias:** el límite efectivo es 5 MB en NestJS (multer) y 6 MB en Caddy. CloudFront admite cuerpos de hasta 64 GB, así que no limita.
- **Origen compartido:** la lista de prefijos permite el acceso desde cualquier distribución de CloudFront, no solo desde la nuestra. Es una exposición aceptada para esta demostración. La mitigación es una cabecera secreta de origen validada por Caddy.
- **HTTP hacia el origen:** CloudFront a EC2 no está cifrado.
- **CORS:** el backend solo acepta el origen exacto de Amplify. Si cambia el nombre de la rama o la aplicación, actualiza el despliegue.
- **SES en sandbox:** solo se envía a remitentes y destinatarios verificados.
- **Primer despliegue:** el seed se ejecuta una vez (archivo `.seeded` en la instancia) y requiere `ISO_ADMIN_EMAIL` e `ISO_ADMIN_PASSWORD`. Si falla a mitad del primer despliegue, repite el script: las migraciones son idempotentes.
- **Reemplazo de la instancia:** `ignore_changes = [ami]` evita reemplazos por nuevas AMI de Canonical. Cualquier reemplazo borra el disco con la base de datos.

## Pipeline de GitHub Actions (opcional)

No es el camino del despliegue local. Para usarlo, aplica Terraform con `create_github_oidc = true` y configura el entorno `production` de GitHub Actions restringido a `main`.

| Configuración del entorno `production` | Salida de Terraform |
| --- | --- |
| Secret `AWS_ROLE_ARN` | `aws_role_arn` |
| Variable `AWS_REGION` | `aws_region` |
| Variable `ECR_REPOSITORY_URL` | `ecr_repository_url` |
| Variable `EC2_INSTANCE_ID` | `ec2_instance_id` |
| Variable `SSM_DEPLOY_DOCUMENT` | `ssm_deploy_document` |
| Variable `AMPLIFY_APP_ID` | `amplify_app_id` |
| Variable `AMPLIFY_BRANCH` | `amplify_branch` |
| Variable `API_ORIGIN` | `api_origin` |
| Variable `FRONTEND_ORIGIN` | `frontend_origin` |

Un pull request o un push a `main` ejecuta las pruebas unitarias, la integración con PostgreSQL, Playwright y la construcción. La imagen del backend se construye para `linux/arm64` mediante QEMU. El workflow publica solo al iniciarlo manualmente desde `main` con la opción `deploy`: sube la imagen a ECR, ejecuta el despliegue en EC2, comprueba el endpoint de salud y el preflight CORS, entrega el ZIP de Angular a Amplify y comprueba `/evaluaciones`.

Para revertir, conserva el artefacto anterior de Angular y la etiqueta de imagen en ECR, y comprueba que el esquema de base siga siendo compatible con esa versión.
