# CloudOps Manager API

NestJS REST API for managing users, teams, projects, servers, and applications.
It uses PostgreSQL, Prisma, JWT authentication, role-based access control, and
Swagger.

## Setup

From this directory:

```powershell
Copy-Item .env.example .env
```

Edit `.env` and set unique values for `POSTGRES_PASSWORD`, `JWT_SECRET`,
`ADMIN_EMAIL`, and `ADMIN_PASSWORD`. Do not commit `.env`.

Install dependencies, start PostgreSQL, apply migrations, and provision the
first administrator:

```powershell
npm install
docker compose up -d db
npx prisma generate
npm run prisma:deploy
npm run prisma:seed
```

The seed command creates the configured Admin account. It is idempotent for an
existing Admin email and refuses to promote an existing non-admin account.
Public registration creates Viewer accounts only; Admins can create other users
and assign roles through the API.

The database port is bound to localhost by default. For a VM, restrict
`POSTGRES_BIND_ADDRESS=0.0.0.0` to a trusted client address using the VM and
cloud firewalls; do not expose PostgreSQL to all internet clients. The named
volume persists database files. `docker compose down -v` deletes that data.

## Run

```powershell
npm run start:dev
```

Swagger UI is available at `http://localhost:3000/api`.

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

Collection routes support pagination. User, project, server, team, and
application lists support search; the lists also support their role,
environment, status, or relationship filters where appropriate. Viewer,
DevOps, and Admin roles have distinct
permissions; destructive user/team/project/server/application operations are
Admin-only.

## Validation

```powershell
npm run build
npm run lint
npm test -- --runInBand
npx prisma validate
```

## Current scope

This backend currently supports the core resource APIs. Monitoring collection
and history, alert/incident workflows, dashboard aggregation, and a container
image for the API are the next implementation part.
