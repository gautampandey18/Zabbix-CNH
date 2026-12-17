# Application end-to-end flows – Zabbix-CNH

Diagrams are Mermaid (render on GitHub / Azure DevOps wiki / VS Code).

## 1. Big picture

```mermaid
flowchart LR
  subgraph CNH["CNH network"]
    ZS[Zabbix server] -- connector events --> ZK[Zabbix Kafka connector]
  end
  subgraph AZ["Azure – one environment"]
    ZK --> EV[(Event Hubs / Kafka<br/>zabbix.events.raw)]
    EV --> ENG[AIOps engine]
    ENG --> PG[(PostgreSQL)]
    ENG --> EVA[(aiops.problems · incidents · rca · summary)]
    EVA --> GW[WebSocket gateway :6300]
    API[Zabbix-CNH API :6200] --> PG
    API --> EVA
    API -- JSON-RPC --> ZS
    FD[Front Door] --> UI[UI – Static Web App]
    FD --> API
    FD --> GW
  end
  USER((User)) -- HTTPS --> FD
  USER -- SSO --> ENTRA[Entra ID]
```

## 2. Sign-in and session start

```mermaid
sequenceDiagram
  actor U as User
  participant UI as UI (React)
  participant E as Entra ID
  participant API as API
  participant DB as PostgreSQL
  participant GW as WS gateway
  U->>UI: open https://…/monitoring/hosts
  UI->>E: redirect (Authorization Code + PKCE, state.returnTo)
  E-->>UI: /auth/callback?code=…
  UI->>E: exchange code → access token (sessionStorage)
  UI->>API: GET /api/me  (Bearer)
  API->>API: verify JWT (issuer, audience, signature, exp)
  API->>DB: tenants + roles for user oid
  API-->>UI: CurrentUser{tenants[roles], defaultTenantId}
  UI->>UI: pick tenant (remembered → default → first), compute permissions
  UI->>GW: WS connect /ws → {"type":"auth",token,tenantId}
  GW->>DB: roles in tenant
  GW-->>UI: {"type":"ready",seq,epoch}
  UI->>GW: subscribe problems / incidents / rca / summary (allowed topics only)
  UI-->>U: /monitoring/hosts (lazy-loaded chunk)
```

## 3. Zabbix problem → incident → screen

```mermaid
sequenceDiagram
  participant Z as Zabbix
  participant K as Kafka
  participant EN as AIOps engine
  participant DB as PostgreSQL
  participant GW as WS gateway
  participant UI as UI (all users of the tenant)
  Z->>K: zabbix.events.raw {eventid, value:1, hosts, groups, tags}
  K->>EN: consume (group aiops-engine)
  EN->>DB: host group → tenant; INSERT problem (idempotent on eventid)
  EN->>DB: open incidents of tenant (last 30 min)
  EN->>EN: correlate (topology × time + text + tags)
  alt score ≥ 0.45
    EN->>DB: attach to incident, update severity/services/score, timeline
  else severity ≥ Average
    EN->>DB: create incident, timeline
  end
  EN->>K: aiops.problems problem.created · aiops.incidents incident.* · aiops.summary
  K->>GW: consume (group ws-gateway-<instance>)
  GW->>GW: seq per tenant, ring buffer
  GW-->>UI: frames to sockets of that tenant with permission
  UI->>UI: RTK Query cache updated (no refetch)
  Note over EN: 15 s after the last change
  EN->>DB: RCA scoring → rca table, timeline
  EN->>K: aiops.rca rca.updated → GW → Engineers' screens
```

Recovery (`value:0`) marks the problem resolved, adds “Recovered in Zabbix” to the incident timeline and publishes
`problem.resolved` + `incident.updated`. Incidents are never auto-resolved.

## 4. Acknowledge a problem

```mermaid
sequenceDiagram
  actor O as Operator
  participant UI
  participant API
  participant DB
  participant Z as Zabbix
  participant K as Kafka
  O->>UI: Acknowledge + message
  UI->>UI: validateAck (5–2048) · optimistic row update
  UI->>API: POST /api/monitoring/problems/:id/ack
  API->>API: JWT · tenant membership · problems:ack · validateAck
  API->>DB: problem in tenant? unresolved? not acknowledged?
  API->>Z: event.acknowledge(action = ack+message[+close], "msg — name via Zabbix-CNH portal")
  API->>DB: acknowledged = true · timeline comment on incident
  API->>K: aiops.problems problem.updated · portal.actions audit
  API-->>UI: 204
  K-->>UI: (via gateway) other users see "Acknowledged"
  alt error 409 / 403 / 502
    API-->>UI: error JSON → UI reverts optimistic update, keeps text
  end
```

## 5. Resolve an incident (optimistic concurrency)

```mermaid
sequenceDiagram
  actor E as Engineer
  participant UI
  participant API
  participant DB
  E->>UI: Resolve… (root cause, note, confirm active problems)
  UI->>UI: validateStatusChange (shared rules)
  UI->>API: PATCH /api/aiops/incidents/:id {version, status:"resolved", …}
  API->>DB: BEGIN · SELECT incident (tenant)
  alt version differs
    API-->>UI: 409 "A. Verma changed this incident. Reload …"
  else valid
    API->>DB: UPDATE … version+1 · timeline · rca_feedback(confirmed) · COMMIT
    API-->>UI: 200 Incident
    API->>Kafka: incident.updated · portal.actions
  end
```

## 6. Reconnect and resume

```mermaid
sequenceDiagram
  participant UI
  participant GW1 as Gateway A
  participant GW2 as Gateway B
  UI->>GW1: frames … seq 120
  GW1--xUI: connection lost
  UI->>UI: backoff 1 s, 2 s, 4 s … (±30 %)
  UI->>GW2: auth → ready{seq:310, epoch:B}
  UI->>UI: epoch changed → resync → RTK Query invalidateTags(Problem, Incident, Summary, RootCause)
  Note over UI,GW2: same instance (same epoch) → {"type":"resume","since":120} → missed frames replayed
```

## 7. Tenant switch

1. User picks another tenant → `tenantChanged` → RTK Query `api.resetApiState()` (no data from the previous tenant can render).
2. `X-Tenant-Id` on all following REST calls; WebSocket re-sends `auth` with the new tenant; topics not allowed for the
   new role are dropped by the gateway.
3. If the current route needs a permission the new role lacks → redirect to Overview with an info toast.

## 8. Deployment flow

Commit → CI (format, lint, typecheck, tests + coverage, Bicep build, images) → DEV (auto) → QA (QA lead approval) →
UAT (QA + CNH business owner) → PROD (CNH change approval). Details: [AZURE_DEPLOYMENT.md](../07-deployment/AZURE_DEPLOYMENT.md).
