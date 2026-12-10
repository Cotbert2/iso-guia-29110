# ISO-Guía 29110

Aplicación web para consultar la familia ISO/IEC 29110, evaluar organizaciones o proyectos y generar reportes de cumplimiento. Usa Angular, NestJS, TypeORM y PostgreSQL.

## Instalación local con Docker Compose

1. Copia `.env.example` a `.env`. Define `ISO_POSTGRES_PASSWORD`, `JWT_SECRET` (mínimo 32 bytes) y `ISO_ADMIN_PASSWORD` (mínimo 12 caracteres). Configura `ISO_COMPOSE_DATABASE_URL` con el host interno `postgres` y las mismas credenciales de PostgreSQL. Usa una contraseña apta para URL o codifica los caracteres especiales en la cadena de conexión.
2. Establece `ISO_SEED_DEMO=true` si quieres cargar datos de ejemplo. Ejecuta:

   ```sh
   docker compose up -d --build
   docker compose exec backend node dist/infrastructure/database/seed.js
   ```

3. Abre <http://localhost:8080> o el puerto definido por `ISO_FRONTEND_PORT`. Inicia sesión con `ISO_ADMIN_EMAIL` y `ISO_ADMIN_PASSWORD`. Configura `ISO_ADMIN_NAME` para definir el nombre visible de la cuenta inicial. Crea usuarios Evaluador y Consultor desde **Usuarios**.
4. Si vas a probar los envíos en esta instalación, configura `SMTP_URL` y `SMTP_FROM` y recrea el servicio backend. Usa un servidor de pruebas para evitar envíos externos accidentales.

El frontend se comunica con NestJS mediante el proxy de Nginx. PostgreSQL conserva los datos en un volumen y el puerto publicado queda limitado a la máquina local. El backend guarda las evidencias en el volumen local. Con `EVIDENCE_BUCKET` configurado, puede usar un bucket privado mediante credenciales y región de AWS suministradas al proceso.

La carga de ejemplo incluye el catálogo de ediciones de la guía de la materia, las fichas, el mapa y preguntas de verificación. Las preguntas de las partes distintas del Perfil Básico son orientativas. El Perfil Básico utiliza preguntas propias asociadas a las tareas de las tablas 6–15 de la edición 2011. Los enlaces remiten a las fichas del catálogo ISO.

## Desarrollo y pruebas

Requisitos para desarrollo sin contenedores: Node.js 24 y pnpm 11.12.0. Desde la raíz, instala Husky y las dependencias:

```sh
pnpm install --frozen-lockfile
pnpm --dir backend install --frozen-lockfile
pnpm --dir frontend install --frozen-lockfile
```

Con PostgreSQL accesible desde la máquina, exporta `DATABASE_URL`, `JWT_SECRET` y las variables de la cuenta inicial. Ejecuta `pnpm --dir backend build`, `pnpm --dir backend db:migrate` y `pnpm --dir backend db:seed`. En terminales separadas inicia `pnpm --dir backend start:dev` y `pnpm --dir frontend start`. Angular sirve la interfaz en <http://localhost:4200> y el proxy local envía las llamadas de la API al puerto 3000.

```sh
pnpm --dir backend test --runInBand
pnpm --dir frontend test --watch=false
pnpm --dir frontend exec playwright install chromium
sh frontend/e2e/run-local.sh
```

La última orden inicia una base PostgreSQL temporal y un servidor SMTP local de pruebas. Requiere `initdb`, `pg_ctl` y `openssl` en el PATH. Ejecuta pruebas de repositorio y Playwright en puertos de prueba antes de detener los procesos iniciados por el script. Puedes exportar `ISO_E2E_REPORT` con una ruta absoluta para conservar la copia PDF generada por el navegador.

## Uso

- **Administrador:** crea cuentas y asigna roles, y gestiona normas, apartados e ítems desde la biblioteca.
- **Consultor:** consulta las fichas, sus fuentes, el mapa y las listas disponibles.
- **Evaluador:** entra a Evaluaciones y recupera su última organización en ese navegador. También puede buscar una norma en Biblioteca y abrir o continuar su evaluación desde la ficha. La lista muestra las respuestas registradas, permite ir al primer pendiente y reúne las notas, el responsable y las evidencias en el panel lateral de cada ítem. Desde el detalle puede consultar las brechas, exportar PDF o XLSX y revisar el estado del envío por correo.

## Despliegue en producción

- Frontend: <https://main.d1eu7vrt7m8a7o.amplifyapp.com>
- API: <https://d86hfs1qvuibr.cloudfront.net>

Arquitectura: el frontend Angular se publica en AWS Amplify Hosting. La API pasa por CloudFront, que entrega HTTPS y reenvía a una instancia EC2 con Caddy, NestJS y PostgreSQL. Las evidencias se guardan en un bucket S3 privado. El detalle y el procedimiento de despliegue están en [infra/README.md](infra/README.md).

Cuentas de prueba del docente en producción (<https://main.d1eu7vrt7m8a7o.amplifyapp.com>):

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | `dlgamboa1@espe.edu.ec` | `zTfB3L8q6s4rrpAX` |
| Evaluador | `dlgamboa1+evaluador@espe.edu.ec` | `YE442AD6jUhn9u7W` |

El administrador gestiona normas y usuarios, y el evaluador registra evaluaciones. La instalación local usa la contraseña del Administrador (ver "Instalación para el docente").

### Recorrido guiado

Al iniciar sesión por primera vez, cada usuario ve un recorrido guiado según su rol. Se muestra una sola vez por usuario y navegador. Puedes repetirlo en cualquier momento con el botón **Ver recorrido** de la barra superior.

## Infraestructura y CI/CD

La definición de Terraform y la configuración prevista para AWS se documentan en [infra/README.md](infra/README.md). El flujo de verificación y publicación está en [ci-cd.yml](.github/workflows/ci-cd.yml).

## Instalación para el docente

Con Docker Desktop en ejecución, abre `iniciar-docente.command` en macOS o ejecuta `bash iniciar-docente.command` en una terminal con Docker Compose, curl y OpenSSL. La primera vez solicita una contraseña: usa la del Administrador de la tabla anterior. Con ella se crea la cuenta Administrador local con el correo `dlgamboa1@espe.edu.ec`. El lanzador combina `compose.yaml` y `compose.docente.yaml`, levanta PostgreSQL, backend y frontend en un proyecto independiente, carga el catálogo y crea la cuenta Administrador `dlgamboa1@espe.edu.ec`. Cuando la aplicación responde, abre el navegador en <http://localhost:58081>.

Las siguientes ejecuciones reutilizan los datos y el archivo local `.env.docente`. Para detener los contenedores y conservar los datos, ejecuta `docker compose --env-file .env.docente -p iso-guia-29110-docente -f compose.yaml -f compose.docente.yaml down`.
