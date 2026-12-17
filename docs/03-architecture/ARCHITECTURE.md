# Architecture – Zabbix-CNH

## Technology stack

| Layer     | Technology                                                                                                                                              |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UI        | React 18, TypeScript (strict), Redux Toolkit + RTK Query, MUI 6, ECharts 5 (lazy), React Router 6 (lazy routes), oidc-client-ts, Vite 5 – port **3000** |
| API       | Next.js 15 route handlers (Node 20), jose (JWT), pg, KafkaJS – port **6200**                                                                            |
| Real time | WebSocket gateway (Node, `ws`) – port 6300; Kafka/Event Hubs topics                                                                                     |
| AIOps     | Node service + `@zabbix-cnh/aiops-core` (explainable correlation + RCA; ML-ready interfaces)                                                            |
| Data      | PostgreSQL 16; Zabbix 7 (source of truth for hosts/metrics)                                                                                             |
| Identity  | Microsoft Entra ID (OIDC, Authorization Code + PKCE)                                                                                                    |
| Cloud     | Azure Container Apps, Static Web Apps, Front Door, Event Hubs (Kafka), PostgreSQL Flexible, Key Vault, ACR, Monitor                                     |
| Quality   | ESLint 9, Prettier, Jest + React Testing Library, coverage per workspace                                                                                |

## Logical layers

```mermaid
flowchart TB
  subgraph UI["UI (React) – UI/src"]
    P[features/*/pages – lazy] --> C[features/*/components]
    C --> DS[design-system]
    P --> Q[features/*/api – RTK Query endpoints]
    Q --> B[services/api – baseQuery: token, X-Tenant-Id]
    Q --> RT[services/realtime – WebSocket client]
    P --> ST[store – Redux Toolkit: tenant, ui]
    K1[constants] -.-> P & Q & B & RT & ST
  end
  subgraph API["API (Next.js) – API/src"]
    R[app/api/**/route.ts] --> H[core/http – tenantRoute: JWT, tenant, permission]
    R --> M[modules/* – services, mappers]
    M --> Z[core/zabbix – JSON-RPC client]
    M --> SC[server-common – repositories, Kafka, audit]
    K2[constants] -.-> R & M & Z
  end
  B -- REST --> R
  RT -- WebSocket --> GW[services/ws-gateway]
```

## Components and data flow

```
                       ┌──────────────────────────── Azure ─────────────────────────────┐
 Zabbix server         │                                                                  │
  ├─ Connector (events)│──▶ Zabbix Kafka connector ──▶ [zabbix.events.raw]                │
  └─ JSON-RPC API ◀────│──────────────────────────────┐        │                         │
                       │                               │        ▼                         │
                       │                       ┌───────┴──── AIOps engine ───────┐        │
                       │                       │ enrich → store → correlate      │        │
                       │                       │            └─ debounced RCA     │        │
                       │                       └──┬───────────────┬──────────────┘        │
                       │      PostgreSQL ◀────────┘               ▼                       │
                       │       ▲  incidents, problems,   [aiops.problems|incidents|       │
                       │       │  rca, roles, groups      rca|summary]                    │
                       │       │                                  │                       │
                       │  Next.js API ──▶ [aiops.problems, aiops.incidents, portal.actions]│
                       │       ▲                                  ▼                       │
                       │       │ REST                      WebSocket gateway (N×)         │
                       └───────┼──────────────────────────────────┼───────────────────────┘
                               │        Azure Front Door (one origin: /, /api, /ws)
                               └────────────── Portal (React SPA) ┘
```

| Concern                    | Where it lives                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------------ |
| Sign-in                    | Portal: OIDC Authorization Code + PKCE against Entra ID                                          |
| Token validation           | API and gateway: `verifyAccessToken` (issuer, audience, signature via JWKS, expiry)              |
| Tenant + role enforcement  | API: `requireTenant(user, X-Tenant-Id, permission)`; gateway: per-topic permission check         |
| Tenant isolation in Zabbix | Every Zabbix call filtered by the tenant's host groups (`tenant_host_groups`)                    |
| Tenant isolation in Kafka  | Every `aiops.*` message carries and is keyed by `tenantId`; gateway delivers only to that tenant |
| Live updates               | Kafka → gateway → browser, with per-tenant sequence numbers and resume                           |
| Source of truth            | Zabbix for hosts/metrics/acknowledge; Postgres for problems, incidents, RCA, feedback, roles     |

## Runtime modes (no Docker needed locally)

```
npm run dev  ─▶  services/local-stack  (ONE Node process)            Azure / npm run dev:services
                 ├─ PGlite (embedded PostgreSQL, .local-data/)   ◀▶   Azure Database for PostgreSQL
                 ├─ in-process event bus (same topics/messages)  ◀▶   Kafka / Event Hubs
                 ├─ Zabbix simulator :8081                        ◀▶   Zabbix server + Kafka connector
                 ├─ AIOps engine  (startEngine)                   ◀▶   aiops-engine container
                 ├─ WebSocket gateway :6300 (startGateway)        ◀▶   ws-gateway container
                 └─ Next.js API :6200 (custom server)             ◀▶   API container
             +   Vite UI :3000                                    ◀▶   Static Web App
```

`RUNTIME_MODE=local` makes `server-common`'s `db()`, `withTx()`, `publish*()` and `consume()` use the embedded
database and the bus; every service exposes a `start…()` function so the same code runs standalone (Azure) or inside the
local stack. The local stack registers its database and bus on `globalThis`, which is how the Next.js route handlers —
compiled separately by Next — reach the same instances. PGlite has one connection, so an async lock serialises
statements and transactions (statements inside a transaction reuse it).

## Request paths

**Read hosts / metrics:** portal → API → Zabbix `host.get` / `item.get` / `history.get` / `trend.get` (filtered by tenant host groups).
**Read problems / incidents:** portal → API → Postgres (populated live by the engine).
**Acknowledge:** portal → API → validate → Zabbix `event.acknowledge` → Postgres → publish `problem.updated` → gateway → every operator's screen.
**Status change:** portal → API (optimistic concurrency on `version`, validation from `@zabbix-cnh/contracts`) → Postgres → `incident.updated`.

## Event path

1. Zabbix streams events to the Zabbix Kafka connector, which writes to `zabbix.events.raw`.
2. The engine maps the event's host group to a tenant, stores the problem (idempotent on event id),
   correlates it into an open incident or creates one, and publishes `problem.*` / `incident.*`.
3. 15 s after the last change of an incident, RCA re-scores and publishes `rca.updated`.
4. Each gateway instance (own consumer group = fan-out) sequences messages per tenant and pushes them to
   subscribed, permitted sockets. A reconnect sends `resume`; if the gap can't be replayed the portal refetches.

## Security

- Tokens never in URLs (WebSocket auth is the first frame); gateway closes the socket when the token expires.
- `AUTH_MODE=mock` refuses to start with `NODE_ENV=production`.
- Zabbix API token, DB and Event Hubs credentials in Key Vault; services use managed identity where possible.
- The Zabbix service account needs read + acknowledge only, on the mapped host groups.
- User text (comments, notes) is stored as text and rendered as text; Kafka messages are JSON-parsed defensively.
- Audit: every user action goes to `portal.actions` (30-day retention, ship to long-term storage).

## Scaling

| Component | Scale by                              | Notes                                                      |
| --------- | ------------------------------------- | ---------------------------------------------------------- |
| Engine    | Partitions of `zabbix.events.raw` (6) | One consumer group; ordering per partition                 |
| Gateway   | Replicas                              | Each replica gets all messages; sticky sessions not needed |
| API       | Replicas                              | Stateless                                                  |
| Postgres  | Vertical / read replica               | Indexes on active problems and incidents per tenant        |

## Failure behaviour

| Failure         | Effect                                                          | Recovery                                                            |
| --------------- | --------------------------------------------------------------- | ------------------------------------------------------------------- |
| Kafka down      | No live updates; REST still works                               | Gateway/engine reconnect; portal shows “Reconnecting…”, then resync |
| Zabbix API down | Hosts/metrics 502 with message; problems/incidents still served | Retry from UI                                                       |
| Engine down     | Events queue in Kafka                                           | Engine resumes from committed offsets                               |
| Gateway restart | Sockets reconnect to any replica                                | Different epoch → resync → REST refetch                             |
