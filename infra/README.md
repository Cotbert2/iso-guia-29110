# Infraestructura de ISO-Guía 29110

Angular se publica como sitio estático en Amplify Hosting. El navegador envía las solicitudes con JWT Bearer al dominio HTTPS de la API. Caddy termina TLS en EC2 y reenvía las solicitudes a NestJS. PostgreSQL se ejecuta en la misma instancia, con un volumen persistente y sin puerto público. Los archivos de evidencia se guardan en S3 privado y el backend envía reportes mediante SES SMTP con TLS.

Terraform define la red, EC2, DNS, el bucket, la identidad SES con DKIM, ECR, Amplify y los roles de ejecución y publicación. ECR conserva la imagen del backend. Systems Manager actualiza EC2 sin abrir SSH ni puertos de NestJS o PostgreSQL. El dominio de la API y el remitente pertenecen a una zona pública existente en Route 53.

## Validación local

```sh
terraform -chdir=infra fmt -check -recursive
terraform -chdir=infra init -backend=false -input=false
terraform -chdir=infra validate
docker compose --env-file /dev/null -f infra/compose.production.yaml config --no-interpolate --quiet
```

La inicialización descarga el proveedor fijado en `.terraform.lock.hcl` desde el registro de Terraform. Estas comprobaciones funcionan sin credenciales de AWS.

## Configuración para un despliegue futuro

1. Copia `terraform.tfvars.example` a `infra/terraform.tfvars` y ajusta la zona pública, el subdominio de la API, el remitente y la región. Si la cuenta ya tiene un proveedor OIDC de GitHub, indica su ARN. Un operador autorizado revisará `terraform plan` antes de aplicar la infraestructura por separado. GitHub Actions ejecuta la validación de Terraform y publica la aplicación.
2. Registra las credenciales del backend en un parámetro `SecureString` de Systems Manager con la clave administrada `aws/ssm`. Su nombre aparece en la salida `runtime_parameter`. El parámetro contiene un objeto JSON con los campos de la tabla. El valor se carga desde EC2 y queda fuera del estado de Terraform, del historial Git y de GitHub Actions.
3. Espera a que EC2 termine de inicializarse y Systems Manager indique que está en línea. Comprueba la verificación DKIM en SES. Si la cuenta sigue en el entorno de pruebas de SES, verifica también los destinatarios de prueba o solicita el acceso de producción antes de enviar a usuarios externos.
4. Configura el entorno `production` de GitHub Actions y restringe las ramas de despliegue a `main`. El rol OIDC confía en ese entorno del repositorio. Usa las salidas de Terraform para configurar el secreto y las variables indicadas abajo.

| Campo de `SecureString` | Significado |
| --- | --- |
| `POSTGRES_PASSWORD` | Contraseña inicial de PostgreSQL, de al menos 16 caracteres. La rotación de una base existente requiere actualizar también la contraseña del rol de PostgreSQL. |
| `JWT_SECRET` | Secreto del backend, de al menos 32 caracteres. |
| `SMTP_URL` | URL `smtps://USUARIO:CONTRASEÑA@email-smtp.REGION.amazonaws.com:465` con credenciales SMTP de SES de esa misma región. Codifica en URL los caracteres especiales de usuario y contraseña. |
| `ISO_ADMIN_EMAIL` | Correo de la cuenta administrativa inicial. |
| `ISO_ADMIN_PASSWORD` | Contraseña administrativa inicial, de al menos 12 caracteres. El primer despliegue carga el catálogo y crea esta cuenta. |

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

## Pipeline

Un pull request o un push a `main` ejecuta las pruebas unitarias, integración con PostgreSQL, Playwright y la construcción. El workflow publica solo al iniciarlo manualmente desde `main` con la opción `deploy`.

La publicación sube a ECR la imagen construida en CI. EC2 ejecuta las migraciones antes de levantar el backend, verifica su disponibilidad y sirve la API por HTTPS. El workflow comprueba el endpoint de salud y el preflight CORS antes de entregar el ZIP de Angular a Amplify. Al final comprueba la ruta `/evaluaciones` y su configuración de URL de API.

PostgreSQL conserva su volumen durante las actualizaciones de Compose. La instancia usa una AMI Ubuntu 24.04 x86-64 y un disco raíz cifrado retenido al terminar la instancia. Antes de reemplazar EC2, respalda la base y planifica la restauración del volumen en la nueva instancia. Para revertir una publicación, conserva el artefacto anterior de Angular y la etiqueta de imagen en ECR. Comprueba que el esquema de base siga siendo compatible con esa versión antes de restaurarla.
