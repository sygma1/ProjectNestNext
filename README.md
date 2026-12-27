# CloudOps Manager

CloudOps Manager is a full-stack infrastructure operations workspace built with NestJS, PostgreSQL/Prisma, and Next.js App Router.

## Repository layout

- `backend/`: NestJS REST API, Prisma schema/migrations, seed, Dockerfile, and Compose.
- `frontend/`: Next.js TypeScript application with the same-origin `/api/backend` API proxy.

## Prerequisites

- Node.js 20+
- npm
- Docker with Docker Compose for the full-stack setup

## Local development

Create backend environment values:

```powershell
Copy-Item backend/.env.example backend/.env
```

Set unique `POSTGRES_PASSWORD`, `JWT_SECRET`, and `ADMIN_PASSWORD` values. Never commit `backend/.env`.

Start PostgreSQL and initialize the API:

```powershell
Set-Location backend
npm install
npm run prisma:generate
npm run prisma:deploy
npm run prisma:seed
npm run start:dev
```

In another terminal:

```powershell
Set-Location frontend
Copy-Item .env.example .env.local
npm install
npm run dev
```

Frontend: `http://localhost:3000` if it does not conflict with the API. API: `http://localhost:3000`, Swagger: `http://localhost:3000/api`. Run the frontend on another port when needed:

```powershell
npm run dev -- -p 3001
```

The frontend proxy reads `BACKEND_INTERNAL_URL` and forwards browser API calls to the Nest API. JWT storage is browser local storage. Tokens are sent only in the Authorization header, cleared on logout or a 401, and never placed in URLs or logs.

## Full-stack Docker Compose

From `backend/`:

```powershell
docker compose up --build -d
docker compose ps
```

Default published endpoints:

- Frontend: `http://127.0.0.1:3001`
- API: `http://127.0.0.1:3000`
- Swagger: `http://127.0.0.1:3000/api`
- PostgreSQL: `127.0.0.1:5432`

PostgreSQL remains health-gated and uses a named persistent volume. The API applies migrations at startup and the existing seed workflow creates the configured Admin account. Override bind addresses and ports in `backend/.env`.

Stop services while preserving database data:

```powershell
docker compose down
```

## Initial account

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env`, then start the API or Compose stack. Public registration creates Viewer accounts only. Admin accounts can create users and assign Admin, DevOps, or Viewer roles.

## Frontend validation

```powershell
Set-Location frontend
npm run lint
npm run type-check
npm test
npm run build
```

The focused tests cover API bearer/query behavior, 401 storage clearing, role gates, and loading/error/empty UI states.

## Backend validation

```powershell
Set-Location backend
npx prisma format
npx prisma validate
npx prisma generate
npm run build
npm run lint
npm test -- --runInBand
```

Monitoring data is simulated by the existing backend collector. The frontend does not collect real infrastructure metrics.
