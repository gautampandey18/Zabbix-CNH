# Zabbix-CNH

AIOps platform for CNH Zabbix support: live monitoring (R1) and AI-assisted incident management (R2) on top of Zabbix,
streamed through Kafka, served to a React UI over REST and WebSocket, hosted on Azure.

```
Zabbix ─connector─▶ Kafka ─▶ AIOps engine ─▶ Kafka ─▶ WebSocket gateway :6300 ─▶ UI :3000
   ▲                            │ PostgreSQL ◀───────── API :6200 ◀──── REST ──────┘
   └──────── Zabbix JSON-RPC (hosts, metrics, acknowledge) ◀───┘
```

| Directory                 | What                                                                                        | Stack                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| [`UI/`](UI)               | Front end – **port 3000**                                                                   | React 18, TypeScript, Redux Toolkit / RTK Query, MUI, ECharts, OIDC, WebSocket, lazy-loaded routes |
| [`API/`](API)             | Back end – **port 6200**                                                                    | Next.js 15 route handlers, Entra ID JWT, tenant + role enforcement, Zabbix API, PostgreSQL, Kafka  |
| [`services/`](services)   | `aiops-engine`, `ws-gateway` (:6300), `zabbix-simulator`, `local-stack` (no-Docker runtime) | Node 20, KafkaJS, ws, PGlite                                                                       |
| [`packages/`](packages)   | `contracts`, `aiops-core`, `server-common`                                                  | Shared types, validation, pure AIOps logic, auth/db/kafka                                          |
| [`database/`](database)   | PostgreSQL schema migrations                                                                | PostgreSQL 16                                                                                      |
| [`mock-data/`](mock-data) | All sample data (Zabbix hosts/templates, UI mock data, DEV seed)                            | JSON / SQL                                                                                         |
| [`infra/`](infra)         | Kafka topics, **Azure Bicep per environment**, Azure image recipes, pipeline templates      | Bicep, Azure DevOps                                                                                |
| [`docs/`](docs)           | BRD, FSD, architecture, E2E flows, DB schema, API docs, Azure deployment, standards         | Markdown, Mermaid, OpenAPI                                                                         |

## Quick start (no Docker)

```bash
npm install
npm run dev                 # UI http://localhost:3000 · API http://localhost:6200/api · WebSocket :6300
```

Only Node.js ≥ 20.12 is needed. `npm run dev` runs the whole platform – embedded PostgreSQL (PGlite), an in-process
event bus in place of Kafka, the Zabbix simulator, AIOps engine, WebSocket gateway and API – in one Node process, plus
the UI with hot reload. `npm run dev:reset` starts with a fresh database; `npm run dev:mock` runs the UI alone.

Details: [docs/07-deployment/LOCAL_SETUP.md](docs/07-deployment/LOCAL_SETUP.md).

## Quality gates

```bash
npm run verify              # prettier --check · eslint · tsc · jest --coverage (all workspaces)
```

Tests live in each workspace's `tests/` folder; coverage reports go to each workspace's `coverage/` folder.
Standards: [CODING_STANDARDS](docs/08-development/CODING_STANDARDS.md) · structure: [PROJECT_STRUCTURE](docs/08-development/PROJECT_STRUCTURE.md).

## Documentation

|              |                                                                                                                                                                                        |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Business     | [BRD](docs/01-business-requirements/BRD.md) · [Delivery plan](docs/01-business-requirements/DELIVERY_PLAN.md)                                                                          |
| Functional   | [FSD](docs/02-functional-specification/FSD.md)                                                                                                                                         |
| Architecture | [Architecture](docs/03-architecture/ARCHITECTURE.md) · [Kafka](docs/03-architecture/KAFKA.md) · [AIOps logic](docs/03-architecture/AIOPS_LOGIC.md)                                     |
| Flows        | [End-to-end flows](docs/04-end-to-end-flow/E2E_FLOW.md)                                                                                                                                |
| Data         | [Database schema](docs/05-database/DATABASE_SCHEMA.md)                                                                                                                                 |
| API          | [API documentation](docs/06-api/API_DOCUMENTATION.md) · [OpenAPI](docs/06-api/openapi.yaml) · [WebSocket](docs/06-api/WEBSOCKET_PROTOCOL.md)                                           |
| Deployment   | [Azure deployment](docs/07-deployment/AZURE_DEPLOYMENT.md) · [Environments (DEV/QA/UAT/PROD)](docs/07-deployment/ENVIRONMENTS.md) · [Zabbix setup](docs/07-deployment/ZABBIX_SETUP.md) |
