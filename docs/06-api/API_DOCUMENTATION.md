# API documentation – Zabbix-CNH

|           |                                                                                            |
| --------- | ------------------------------------------------------------------------------------------ |
| Base URL  | `http://localhost:6200/api` (local) · `https://<env-host>/api` (Azure, via Front Door)     |
| Spec      | [`openapi.yaml`](./openapi.yaml) – import into Postman / Swagger UI / Azure API Management |
| Real-time | [`WEBSOCKET_PROTOCOL.md`](./WEBSOCKET_PROTOCOL.md)                                         |
| Code      | `API/src/app/api/**/route.ts` (thin) → `API/src/modules/**/*.service.ts` (logic)           |

## Conventions

| Topic      | Rule                                                                                                                                             |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Auth       | `Authorization: Bearer <Entra ID access token>` for audience `api://<api-app-id>`; validated on every call (signature, issuer, audience, expiry) |
| Tenant     | `X-Tenant-Id` header on all tenant data; user must be a member; permission from role in that tenant                                              |
| Tracing    | Optional `X-Correlation-Id` (UUID) – echoed on errors, logged                                                                                    |
| Format     | JSON, UTF-8, ISO-8601 UTC timestamps                                                                                                             |
| Errors     | `{ "message": "...", "fieldErrors": { "field": "message" } }`                                                                                    |
| Caching    | `Cache-Control: no-store` on all API responses                                                                                                   |
| Versioning | Additive changes only; breaking changes → `/api/v2`                                                                                              |

## Status codes

| Code            | Meaning                                       | Example                                        |
| --------------- | --------------------------------------------- | ---------------------------------------------- |
| 200 / 201 / 204 | OK / created / done, no body                  |                                                |
| 400             | Validation failed (`fieldErrors`)             | Ack message shorter than 5 characters          |
| 401             | Missing / invalid / expired token             | UI signs in again                              |
| 403             | Not a tenant member, or role lacks permission | Viewer tries to acknowledge                    |
| 404             | Not found in this tenant                      | Incident from another tenant                   |
| 409             | Conflict                                      | Already acknowledged; stale incident `version` |
| 502             | Zabbix API error / unreachable                |                                                |
| 503             | `/healthz` dependency down                    |                                                |

## Endpoints

| Method | Path                                                     | Permission                 | Description                                                                             |
| ------ | -------------------------------------------------------- | -------------------------- | --------------------------------------------------------------------------------------- |
| GET    | `/me`                                                    | authenticated              | User, tenants, roles per tenant, default tenant                                         |
| GET    | `/healthz`                                               | none (internal)            | Postgres + Zabbix check                                                                 |
| GET    | `/monitoring/summary?from`                               | monitoring:read            | KPIs, severity counts, availability + trend                                             |
| GET    | `/monitoring/hosts?search&group`                         | monitoring:read            | Hosts of the tenant (Zabbix)                                                            |
| GET    | `/monitoring/hosts/{host}`                               | monitoring:read            | One host (technical name)                                                               |
| GET    | `/monitoring/hosts/{host}/metrics?from`                  | monitoring:read            | CPU, memory, traffic series                                                             |
| GET    | `/monitoring/problems?minSeverity&hostId&unacknowledged` | monitoring:read            | Active problems                                                                         |
| POST   | `/monitoring/problems/{id}/ack`                          | problems:ack               | Acknowledge in Zabbix                                                                   |
| GET    | `/aiops/incidents?status&minSeverity`                    | incidents:read             | Incident list                                                                           |
| GET    | `/aiops/incidents/{id}`                                  | incidents:read             | Detail with problems, timeline, assignees                                               |
| PATCH  | `/aiops/incidents/{id}`                                  | incidents:update (+assign) | Status / assignee / resolve / reopen                                                    |
| POST   | `/aiops/incidents/{id}/comments`                         | incidents:update           | Add comment                                                                             |
| GET    | `/aiops/incidents/{id}/correlation`                      | correlation:read           | Correlation graph                                                                       |
| GET    | `/aiops/incidents/{id}/root-cause`                       | rca:read                   | Root-cause analysis                                                                     |
| POST   | `/aiops/incidents/{id}/root-cause/feedback`              | rca:feedback               | Confirm / reject a hypothesis                                                           |
| GET    | `/aiops/incidents/counts`                                | incidents:read             | Incidents per status (KPI strip)                                                        |
| GET    | `/search?q`                                              | monitoring:read            | Header search: hosts, problems, incidents (5 each; incidents only with incidents:read)  |
| GET    | `/notifications`                                         | monitoring:read            | Bell: last 24 h of Average+ problems, incidents, RCA results (per permission)           |
| GET    | `/platform/integrations`                                 | monitoring:read            | Zabbix API, Kafka topics (rate, lag), WebSocket gateway health                          |
| POST   | `/platform/integrations/test`                            | monitoring:read            | `{ target: zabbix \| kafka \| realtime }` – connection round trip                       |
| POST   | `/dev/simulate`                                          | monitoring:read            | **Local runtime only** (404 elsewhere): `raise-problem` in your tenant, `drop-realtime` |

### Runtime modes

The API code is identical in both modes; `packages/server-common` picks the transport:

| `RUNTIME_MODE`     | Database                                     | Event bus                      | Started by                    |
| ------------------ | -------------------------------------------- | ------------------------------ | ----------------------------- |
| `local`            | PGlite (embedded PostgreSQL, `.local-data/`) | in-process bus (same topics)   | `npm run dev`                 |
| unset (`services`) | PostgreSQL (`DATABASE_URL`)                  | Kafka / Event Hubs (`KAFKA_*`) | Azure, `npm run dev:services` |

## Examples

```bash
TOKEN=mock-token   # local AUTH_MODE=mock; use a real Entra token elsewhere
H="-H 'Authorization: Bearer $TOKEN' -H 'X-Tenant-Id: cnh-agri'"

curl -s localhost:6200/api/me -H "Authorization: Bearer $TOKEN"

curl -s "localhost:6200/api/monitoring/problems?minSeverity=4&unacknowledged=true" \
  -H "Authorization: Bearer $TOKEN" -H "X-Tenant-Id: cnh-agri"

curl -s -X POST localhost:6200/api/monitoring/problems/1042/ack \
  -H "Authorization: Bearer $TOKEN" -H "X-Tenant-Id: cnh-agri" -H "Content-Type: application/json" \
  -d '{"message":"DBA team investigating blocking sessions","close":false}'
# 204

curl -s -X PATCH localhost:6200/api/aiops/incidents/INC-1042 \
  -H "Authorization: Bearer $TOKEN" -H "X-Tenant-Id: cnh-agri" -H "Content-Type: application/json" \
  -d '{"version":3,"status":"resolved","rootCauseId":"c1","resolutionNote":"Index rebuild moved to 02:00 window","acceptActiveProblems":true}'
```

Validation error example:

```json
HTTP/1.1 400
{ "message": "Validation failed",
  "fieldErrors": { "resolutionNote": "Describe the fix in at least 20 characters.", "rootCauseId": "Choose the confirmed cause." } }
```

## Zabbix API calls made by the API

| Zabbix method               | Used for                                          |
| --------------------------- | ------------------------------------------------- |
| `hostgroup.get`             | Tenant host-group names → ids (cached 5 min)      |
| `host.get`                  | Hosts (always filtered by the tenant's group ids) |
| `item.get`                  | Latest CPU / memory; metric item ids              |
| `history.get` / `trend.get` | Metric series (≤ 24 h / 7 d)                      |
| `event.acknowledge`         | Acknowledge (+message, optional close)            |
| `apiinfo.version`           | Health check                                      |
