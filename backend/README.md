# CloudOps Manager API

NestJS REST API for managing CloudOps resources, EC2 monitoring, alerts,
incidents, and dashboard data. It uses PostgreSQL, Prisma, JWT authentication,
role-based access control, and Swagger.

## Setup

From the repository root:

```bash
cp .env.example .env
```

On a new database, edit `.env` and set unique values for `POSTGRES_PASSWORD`,
`JWT_SECRET`, and `ADMIN_PASSWORD`. Use an alphanumeric database password
because Compose places it in the Prisma connection URL. Do not commit `.env`.

The root `compose.yaml` builds the API and frontend and defines PostgreSQL.
For the existing VM database, copy its current `.env` values into the
repository-root `.env` before starting the new Compose file; in particular,
keep the database name, user, and password unchanged. The Compose project name
defaults to `nestproj` to match the database Compose project shown in the VM
setup, and the `postgres_data` named volume is reused under that project name.
Before starting, verify the existing volume name with
`docker volume inspect nestproj_postgres_data`; if that volume does not exist,
stop and identify the actual volume rather than starting against an empty
database. Do not run `docker compose down -v`.

Run these commands on the RHEL VM, not on the development workstation:

```bash
docker compose config
docker compose up --build -d
docker compose run --rm migrate npm run prisma:seed
```

The `migrate` one-shot service applies migrations before the API starts.
`docker compose ps` should show the database, API, and frontend healthy; the
migration service exits successfully after applying migrations. Open the
frontend at `http://<vm-address>:3001` after setting
`FRONTEND_BIND_ADDRESS=0.0.0.0` in `.env` and allowing that port only from
trusted client networks in the VM firewall. The API port is bound to localhost
by default; the frontend reaches it over the private Compose network. Do not
expose PostgreSQL or the API port publicly. Use a TLS-terminating reverse
proxy before making the UI publicly accessible.

For local development with PostgreSQL started separately, from `backend/`:

```bash
npm install
npx prisma generate
npm run prisma:deploy
npm run prisma:seed
```

The seed command creates the configured Admin account. It is idempotent for an
existing Admin email and refuses to promote an existing non-admin account.
Public registration creates Viewer accounts only; Admins can create other users
and assign roles through the API.

Never commit `.env`. The API and PostgreSQL are published on localhost by
default and are reachable by other services over the private Compose network.
Do not bind PostgreSQL to an internet-facing address. `MONITORING_INTERVAL_MS` defaults to
300000 (five minutes) and accepts values from 60000 to 86400000 milliseconds.
The frontend API proxy reads `BACKEND_INTERNAL_URL` at runtime, so the same
frontend image can be used in Compose and later in AWS with the target set for
that environment. Environment files are excluded from the frontend Docker
build context and are not baked into the image.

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
(maximum page size 500 and maximum date range 90 days). Register each monitored
server with its EC2 instance ID and AWS region. The monitoring worker reads
CPU utilization from `AWS/EC2`, memory usage from `CWAgent`, and current
instance/system health from EC2 status checks. CPU and RAM readings are
percentages; missing CloudWatch data is stored as unknown rather than
fabricated. The migration removes duplicate rows with the same server and
timestamp, retaining one row before adding the uniqueness constraint used to
make collection idempotent.

Run the monitoring collector as a separate worker, not inside each API
replica. The Compose worker is available with the `aws-monitoring` profile;
start it with `docker compose --profile aws-monitoring up --build -d` when the
container has AWS credentials available through the SDK provider chain.
On ECS, run the same image with command
`node dist/monitoring/monitoring-worker.js`. The API process does not start a
collector, preventing duplicate polling when API tasks scale horizontally.
The worker uses the AWS SDK default credential chain. Give its ECS task role
`cloudwatch:GetMetricData` and `ec2:DescribeInstanceStatus` permissions in the
same AWS account. A minimal policy for those reads is:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "cloudwatch:GetMetricData",
        "ec2:DescribeInstanceStatus"
      ],
      "Resource": "*"
    }
  ]
}
```

Configure the worker task with `DATABASE_URL` and `MONITORING_INTERVAL_MS`
alongside the task role. Do not put AWS access keys in application environment
files.

EC2 publishes CPU and status metrics to CloudWatch. To collect RAM, install
the CloudWatch Agent on every monitored EC2 instance and configure it to
publish `CWAgent/mem_used_percent` with only the `InstanceId` dimension (the
collector queries that exact dimension set). For example, the relevant part
of the agent configuration is:

```json
{
  "metrics": {
    "namespace": "CWAgent",
    "append_dimensions": {
      "InstanceId": "${aws:InstanceId}"
    },
    "metrics_collected": {
      "mem": {
        "measurement": ["mem_used_percent"],
        "metrics_collection_interval": 60
      }
    }
  }
}
```

Give the EC2 instance profile the CloudWatch Agent publishing permissions
(for example, the AWS-managed `CloudWatchAgentServerPolicy`). Until the agent
publishes memory data, RAM remains unknown and RAM alert rules are not
evaluated.

For local development, run the API as usual and start the worker separately
with `npm run monitoring:worker:dev`; the local AWS SDK credential provider
must be configured for the account containing the EC2 instances.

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
