# iso-guia-29110
Web-based platform for ISO/IEC 29110 compliance assessment, featuring a digital standards library, interactive checklists, evidence management, compliance dashboards, and automated reporting.

## Desarrollo local

Requisitos: Node.js 24 y pnpm 11.12.0. Cada carpeta tiene su propio
`pnpm-lock.yaml`. Ejecuta los siguientes bloques en terminales distintas,
desde la raíz del repositorio.

### Frontend

Angular 21 LTS con PrimeNG 21, el tema Aura y Tailwind CSS 4.

```sh
cd frontend
pnpm install --frozen-lockfile
pnpm start
```

Abre [localhost:4200](http://localhost:4200).

### Backend

NestJS 11. El endpoint inicial está en [localhost:3000](http://localhost:3000).

```sh
cd backend
pnpm install --frozen-lockfile
pnpm start:dev
```
