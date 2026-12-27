# CloudOps Manager API

NestJS REST API for managing CloudOps resources, simulated monitoring, alerts,
incidents, and dashboard data. It uses PostgreSQL, Prisma, JWT authentication,
role-based access control, and Swagger.

## Setup

From this directory:

```powershell
Copy-Item .env.example .env
```

Edit `.env` and set unique values for `POSTGRES_PASSWORD`, `JWT_SECRET`,
`ADMIN_EMAIL`, and `ADMIN_PASSWORD`. Do not commit `.env`.

Install dependencies and start PostgreSQL plus the API with Docker Compose.
Compose waits for PostgreSQL readiness, applies migrations from the API
container, and persists database files in a named volume:

```powershell
npm install
npm run prisma:generate
docker compose up --build -d
npm run prisma:seed
```

For local development with PostgreSQL started separately:

```powershell
npm install
npx prisma generate
npm run prisma:deploy
npm run prisma:seed
```

The seed command creates the configured Admin account. It is idempotent for an
existing Admin email and refuses to promote an existing non-admin account.
Public registration creates Viewer accounts only; Admins can create other users
and assign roles through the API.

Set unique `POSTGRES_PASSWORD`, `JWT_SECRET`, and `ADMIN_PASSWORD` values in
`.env` before starting Compose; never commit `.env`. The API is published on
localhost by default. PostgreSQL is published on localhost by default as well,
and is reachable by the API over the private Compose network. Do not bind
PostgreSQL to an internet-facing address. `MONITORING_INTERVAL_MS` defaults to
60000 (one minute) and accepts values from 1000 to 86400000 milliseconds.
The named volume persists database files. `docker compose down -v` deletes
that data.

The Compose stack also builds the Next.js frontend. It is published on
`127.0.0.1:3001` by default; override `FRONTEND_BIND_ADDRESS` or
`FRONTEND_PORT` in `.env`. The frontend uses an internal API URL and proxies
browser requests through Next.js, so the backend CORS configuration is not
required to broaden for the frontend origin.

## Run

```powershell
npm run start:dev
```

The API is available at `http://localhost:3000`; Swagger UI is at
`http://localhost:3000/api`, and the unauthenticated process health endpoint is
`GET /health`.

## API

All resource endpoints except registration and login require a bearer JWT.

| Resource          | Routes                                                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Auth              | `POST /auth/register`, `POST /auth/login`                                                                                 |
| Profile and users | `GET /users/me`, `PATCH /users/me`, Admin-only `GET /users`, `POST /users`, `PATCH /users/:id`, `DELETE /users/:id`       |
| Teams             | `GET /teams`, `GET /teams/:id`, `POST /teams`, `PATCH /teams/:id`, `DELETE /teams/:id`                                    |
| Projects          | `GET /projects`, `GET /projects/:id`, `POST /projects`, `PATCH /projects/:id`, `DELETE /projects/:id`                     |
| Servers           | `GET /servers`, `GET /servers/:id`, `POST /servers`, `PATCH /servers/:id`, `DELETE /servers/:id`                          |
| Applications      | `GET /applications`, `GET /applications/:id`, `POST /applications`, `PATCH /applications/:id`, `DELETE /applications/:id` |
| Monitoring        | `GET /monitoring/servers/:serverId/metrics` |
| Alerts            | `GET /alerts`, `POST /alerts`, `PATCH /alerts/:id`, `DELETE /alerts/:id` |
| Incidents         | `GET /incidents`, `PATCH /incidents/:id/resolve` |
| Dashboard         | `GET /dashboard/summary`, `GET /dashboard/metrics` |

Collection routes support pagination. User, project, server, team, and
application lists support search; the lists also support their role,
environment, status, or relationship filters where appropriate. Viewer,
DevOps, and Admin roles have distinct
permissions; destructive user/team/project/server/application operations are
Admin-only.

Metric history accepts `from`, `to`, `page`, and `limit` query parameters
(maximum page size 500 and maximum date range 90 days). Metrics include
timestamp, CPU/RAM percentages, and simulated availability. The collector
samples Active servers periodically; data is simulated and never probes real
infrastructure.

Alert rules observe `CPU` or `RAM`, have a 0-100 threshold, severity, and
enabled state. Rules trigger an incident when usage is above threshold. Only
one open incident per rule is retained while the condition persists; after
resolution a later breach can create a new incident. Deleting a rule with
incident history is rejected so the audit history remains available; disable
the rule instead. Admin and DevOps can manage rules and resolve incidents,
while all authenticated roles can view rule and incident history.

The dashboard summary accepts optional `serverId`, `from`, and `to` filters
(default range: the last 24 hours; maximum 90 days). Metric chart data is
bucketed and capped to 1000 source samples, rather than returning an
unbounded history.

## Validation

```powershell
npx prisma format
npx prisma validate
npx prisma generate
npm run build
npm run lint
npm test -- --runInBand
```

The database-backed migration deployment and Compose startup require Docker
and a running PostgreSQL container. Apply migrations locally with
`npm run prisma:deploy` when developing outside Compose.
