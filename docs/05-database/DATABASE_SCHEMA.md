# Database schema – Zabbix-CNH

PostgreSQL 16 (Azure Database for PostgreSQL – Flexible Server). DDL: [`database/schema/001_schema.sql`](../../database/schema/001_schema.sql).
Development seed (never in QA/UAT/PROD): [`mock-data/database/seed_dev.sql`](../../mock-data/database/seed_dev.sql).

Zabbix remains the source of truth for hosts, items and metric history (read through its API, never copied).
PostgreSQL stores what Zabbix does not have: tenants, roles, problems as seen by the AIOps engine, incidents, timeline,
root-cause analyses and feedback.

## ER diagram

```mermaid
erDiagram
  tenants ||--o{ tenant_host_groups : "owns"
  tenants ||--o{ user_tenant_roles : "grants"
  tenants ||--o{ problems : "scopes"
  tenants ||--o{ incidents : "scopes"
  incidents ||--o{ problems : "groups"
  incidents ||--o{ incident_timeline : "has"
  incidents ||--o| rca : "analysed by"
  incidents ||--o{ rca_feedback : "receives"

  tenants { text id PK; text name }
  tenant_host_groups { text tenant_id PK,FK; text group_name PK }
  user_tenant_roles { text user_id PK; text tenant_id PK,FK; text role PK; boolean is_default; text display_name }
  problems { text id PK; text tenant_id FK; text host_id; text host_name; text name; smallint severity; text service; jsonb tags; timestamptz started_at; timestamptz resolved_at; boolean acknowledged; text incident_id FK }
  incidents { text id PK; text tenant_id FK; text title; text summary; smallint severity; text status; text assignee; text_array services; real correlation_score; timestamptz created_at; timestamptz updated_at; timestamptz last_activity_at; timestamptz resolved_at; text root_cause_id; text resolution_note; int version }
  incident_timeline { bigserial id PK; text incident_id FK; timestamptz at; text kind; text text; text author }
  rca { text incident_id PK,FK; timestamptz generated_at; text model_version; jsonb candidates }
  rca_feedback { bigserial id PK; text incident_id FK; text candidate_id; text verdict; text reason; text details; text user_id; timestamptz created_at }
```

## Tables

| Table                | Purpose                                                             | Written by                 | Read by                                       |
| -------------------- | ------------------------------------------------------------------- | -------------------------- | --------------------------------------------- |
| `tenants`            | Business units                                                      | Admin / migration          | API, gateway                                  |
| `tenant_host_groups` | Zabbix host group → tenant (tenant isolation)                       | Admin                      | Engine (event → tenant), API (Zabbix filters) |
| `user_tenant_roles`  | Per-tenant roles; `user_id` = Entra object id                       | Admin (R3 UI)              | API, gateway                                  |
| `problems`           | Problems from the Zabbix stream; id = Zabbix eventid                | Engine; API (acknowledged) | API                                           |
| `incidents`          | Correlated groups of problems; `version` for optimistic concurrency | Engine; API                | API                                           |
| `incident_timeline`  | Append-only history (problem, status, comment, rca)                 | Engine; API                | API                                           |
| `rca`                | Latest root-cause analysis per incident (`candidates` JSON)         | Engine                     | API                                           |
| `rca_feedback`       | Confirm/reject feedback – model training set                        | API                        | Data science                                  |

### Column rules

| Column                                    | Rule                                                                            |
| ----------------------------------------- | ------------------------------------------------------------------------------- |
| `problems.severity`, `incidents.severity` | 0–5 (Zabbix severities); incident = max of its problems                         |
| `incidents.status`                        | `open`, `investigating`, `mitigated`, `resolved` (transitions in VALIDATION.md) |
| `incidents.id`                            | `INC-` + sequence starting 1000                                                 |
| `user_tenant_roles.role`                  | `viewer`, `operator`, `engineer`, `tenant_admin`, `platform_admin`              |
| `incident_timeline.kind`                  | `problem`, `status`, `comment`, `rca`                                           |
| `rca_feedback.verdict`                    | `confirmed`, `rejected`                                                         |

### Indexes

| Index                                                                  | Serves                            |
| ---------------------------------------------------------------------- | --------------------------------- |
| `problems_active (tenant_id, severity DESC) WHERE resolved_at IS NULL` | Problems page, KPIs               |
| `problems_host (tenant_id, host_id) WHERE resolved_at IS NULL`         | Host detail, host counts          |
| `problems_incident (incident_id)`                                      | Incident detail, correlation, RCA |
| `incidents_tenant_status (tenant_id, status, severity DESC)`           | Incidents page                    |
| `incident_timeline_incident (incident_id, at)`                         | Timeline                          |
| `tenant_host_groups_group (group_name)`                                | Event → tenant lookup             |

## Migrations

- Files in `database/schema/` are numbered and idempotent (`IF NOT EXISTS`); the pipeline runs them before the API rollout.
- Never edit an applied file – add `002_…sql`.
- Backward-compatible first (add nullable column → deploy code → backfill → enforce).

## Retention & housekeeping (proposal – confirm with CNH)

| Data                           | Keep                                                     | Job                             |
| ------------------------------ | -------------------------------------------------------- | ------------------------------- |
| Resolved problems              | 13 months                                                | Monthly delete by `resolved_at` |
| Incidents + timeline + rca     | 13 months after resolve                                  | Monthly                         |
| rca_feedback                   | Indefinitely (training)                                  | –                               |
| Audit (`portal.actions` topic) | 7 days in Kafka → Event Hubs Capture to Storage (1 year) | Capture                         |

## Sizing (PROD estimate)

2,000 hosts × ~40 problems/host/year ≈ 80 k problems/year, ~8 k incidents/year → < 2 GB/year incl. indexes.
