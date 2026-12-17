# Local setup – Zabbix-CNH (no Docker)

Prerequisites: **Node.js ≥ 20.12** and **npm ≥ 10**. Nothing else: no Docker, no Kafka, no PostgreSQL server.
Works the same on Windows, macOS and Linux.

## Run the whole platform

```bash
npm install
npm run dev
```

| What                      | Where                                     |
| ------------------------- | ----------------------------------------- |
| Portal (UI)               | http://localhost:3000                     |
| API                       | http://localhost:6200/api                 |
| WebSocket gateway         | ws://localhost:6300/ws (proxied as `/ws`) |
| Zabbix simulator JSON-RPC | http://localhost:8081/api_jsonrpc.php     |

Click **Sign in (local mock user)**. The mock user is _Engineer_ in Agriculture Plants, _Viewer_ in Construction IT and
_Operator_ in Dealer Network, so switching tenant shows the role-based UI.

The first start takes about 20–30 s: the embedded database is created and every API route is compiled once in the
background (`API routes compiled` in the console). After that, pages load instantly.

### What `npm run dev` starts

`npm run dev` runs two processes:

1. **`services/local-stack`** – the complete back end in **one Node process**:

   | Production component            | Local replacement (same code paths)                                          |
   | ------------------------------- | ---------------------------------------------------------------------------- |
   | Azure Database for PostgreSQL   | **PGlite** – real PostgreSQL compiled to WebAssembly, data in `.local-data/` |
   | Kafka / Event Hubs              | **in-process event bus** – same topics, keyed JSON messages, consumer groups |
   | Zabbix server + Kafka connector | Zabbix simulator (JSON-RPC on :8081 + event stream from `mock-data/zabbix/`) |
   | AIOps engine container          | same engine code (`services/aiops-engine/src/engine.ts`)                     |
   | WebSocket gateway container     | same gateway code (`services/ws-gateway/src/gateway.ts`) on :6300            |
   | API container                   | Next.js API (`API/`) served in the same process on :6200                     |

   The schema comes from `database/schema/001_schema.sql` and the seed from `mock-data/database/seed_dev.sql`, exactly
   as in DEV. Data survives restarts; `npm run dev:reset` wipes it and starts fresh.

2. **UI** – Vite on :3000 with hot reload, proxying `/api` → :6200 and `/ws` → :6300 (`UI/.env.stack`).

How the switch works: `RUNTIME_MODE=local` (set by the local stack) makes `packages/server-common` send SQL to the
embedded database and publish/consume through the in-process bus instead of `pg` and KafkaJS. No other code changes.

### Developer tools (local only)

The sidebar shows **Developer tools** when `VITE_DEV_TOOLS=true` (set in `UI/.env.stack` and `UI/.env.mock`):

| Button                  | What it does                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------- |
| Raise test problem      | Simulator raises a High problem on a host of your tenant – arrives live (toast, bell) |
| Drop live connection    | Gateway closes every WebSocket – watch _Reconnecting_ → _Live_ and the resume         |
| Make next API call fail | The next request returns 503 – shows the error and retry states                       |
| Expire session          | Opens the session-expired dialog                                                      |
| Show sign-in screen     | Signs out                                                                             |

The matching API (`POST /api/dev/simulate`) answers **404 outside the local runtime**, so it can never run in Azure.

## Other ways to run

| Command                | When                                                                                                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`          | Default – everything, no Docker (above)                                                                                                                                   |
| `npm run dev:reset`    | Same, after wiping `.local-data/` (fresh database)                                                                                                                        |
| `npm run dev:mock`     | UI only, against a tiny mock API on :6201 (`UI/mock-server`) – no back-end code involved                                                                                  |
| `npm run dev:services` | Each service as its own process against **real** Kafka and PostgreSQL (set `KAFKA_BROKERS`, `DATABASE_URL` in `.env`) – e.g. to test against the DEV Event Hubs namespace |

To point the local stack at a **real Zabbix** instead of the simulator, set `ZABBIX_API_URL` and `ZABBIX_API_TOKEN` in a
root `.env` (copy `.env.example`); the simulator keeps running but the API talks to your Zabbix.

## Quality commands

| Command                           | Does                                    |
| --------------------------------- | --------------------------------------- |
| `npm run lint` / `lint:fix`       | ESLint (whole repo)                     |
| `npm run format` / `format:check` | Prettier                                |
| `npm run typecheck`               | `tsc` in every workspace                |
| `npm test`                        | Jest in every workspace                 |
| `npm run test:coverage`           | + coverage into `<workspace>/coverage/` |
| `npm run build`                   | Production builds (UI, API, services)   |
| `npm run verify`                  | All of the above – run before pushing   |

## Troubleshooting

| Symptom                                    | Fix                                                                                                        |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `A port is already in use`                 | Something else uses 3000 / 6200 / 6300 / 8081. Stop it, or set `API_PORT`, `WS_PORT`, `SIM_PORT` in `.env` |
| First page load is slow                    | Wait for `API routes compiled` in the console (first start only)                                           |
| Header shows _Reconnecting_ for long       | The local stack stopped – check the `stack` lines in the console                                           |
| Strange data after changing the schema     | `npm run dev:reset`                                                                                        |
| `slow API request` warnings in the console | A request took over 2 s – usually the first compile of a route; otherwise worth a look                     |
| 403 on every call                          | Your user/tenant is not in `user_tenant_roles` (seed) – reset, or use the mock user                        |
