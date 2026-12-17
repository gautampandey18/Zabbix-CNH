# Azure deployment – Zabbix-CNH

Infrastructure as code: [`infra/azure`](../../infra/azure) (Bicep, one parameter file per environment).
Pipeline: [`azure-pipelines.yml`](../../azure-pipelines.yml) + [`infra/azure/pipelines/deploy-environment.yml`](../../infra/azure/pipelines/deploy-environment.yml).
Environment details: [ENVIRONMENTS.md](./ENVIRONMENTS.md).

## 1. Target architecture (per environment)

```mermaid
flowchart TB
  U((Users)) --> AFD[Azure Front Door<br/>/ → UI · /api → API · /ws → gateway]
  AFD --> SWA[Static Web App<br/>UI build]
  AFD --> CA1[Container App<br/>zabbix-cnh-api :6200]
  AFD --> CA2[Container App<br/>zabbix-cnh-ws-gateway :6300]
  CA3[Container App<br/>zabbix-cnh-aiops-engine] --> EH
  CA1 --> PG[(PostgreSQL Flexible)]
  CA1 --> EH[(Event Hubs – Kafka endpoint)]
  CA2 --> EH
  CA2 --> PG
  CA3 --> PG
  CA1 -. JSON-RPC .-> ZBX[CNH Zabbix]
  ZBX -. Kafka connector .-> EH
  KV[Key Vault] -. secrets .-> CA1 & CA2 & CA3
  ACR[Container Registry] -. images .-> CA1 & CA2 & CA3
  LA[Log Analytics + App Insights] -. logs/metrics .- CA1 & CA2 & CA3
```

| Resource (name pattern)                      | Purpose                                                                  |
| -------------------------------------------- | ------------------------------------------------------------------------ |
| `rg-zabbixcnh-<env>`                         | Resource group per environment                                           |
| `stapp-zabbixcnh-<env>-ui`                   | UI hosting (Static Web App)                                              |
| `afd-zabbixcnh-<env>`                        | Front Door – single origin for UI, /api, /ws; TLS; WAF policy in PROD    |
| `cae-zabbixcnh-<env>`                        | Container Apps environment                                               |
| `ca-zabbixcnh-<env>-api` / `-ws` / `-engine` | API, WebSocket gateway, AIOps engine                                     |
| `evhns-zabbixcnh-<env>`                      | Event Hubs namespace (Kafka) + 7 event hubs (topics)                     |
| `psql-zabbixcnh-<env>`                       | PostgreSQL 16, database `zabbixcnh`                                      |
| `kv-zabbixcnh<env>`                          | Key Vault: `database-url`, `kafka-connection-string`, `zabbix-api-token` |
| `acrzabbixcnh<env>`                          | Container registry                                                       |
| `id-zabbixcnh-<env>`                         | Managed identity (ACR pull, Key Vault read)                              |
| `log-` / `appi-zabbixcnh-<env>`              | Logging and telemetry                                                    |

## 2. One-time setup per environment

1. **Subscription & RG**: `az group create -n rg-zabbixcnh-<env> -l westeurope` (region to be confirmed by CNH).
2. **Entra ID**
   - API app `Zabbix-CNH API <ENV>`: expose scope `ZabbixCnh.Access`; Application ID URI `api://<api-app-id>`.
   - SPA app `Zabbix-CNH UI <ENV>`: platform _Single-page application_, redirect `https://<ui-host>/auth/callback`,
     delegated permission to `ZabbixCnh.Access`, _Assignment required = Yes_, assign the CNH user groups.
3. **Azure DevOps**
   - Service connection (workload identity federation) with _Contributor_ on the RG and _User Access Administrator_
     (role assignments in Bicep).
   - Variable groups: `zabbix-cnh-shared` (`azureSubscription`, `acrName`) and `zabbix-cnh-<env>` (see §5).
   - Environments `zabbix-cnh-dev|qa|uat|prod` with approvals (§4).
4. **First infrastructure run** (pipeline does this; manual equivalent):
   ```bash
   export POSTGRES_ADMIN_PASSWORD='<from password vault>'
   az deployment group create -g rg-zabbixcnh-<env> -f infra/azure/main.bicep -p infra/azure/parameters/<env>.bicepparam
   ```
5. **Zabbix token**: security team stores `zabbix-api-token` in the environment's Key Vault (never in the pipeline).
6. **Zabbix connector**: deploy the Zabbix Kafka connector next to the environment's Zabbix and point it to
   `evhns-zabbixcnh-<env>.servicebus.windows.net:9093` (see [ZABBIX_SETUP.md](./ZABBIX_SETUP.md)).
7. **Tenants & roles**: load `tenants`, `tenant_host_groups`, `user_tenant_roles` for the environment
   (SQL script reviewed by CNH; DEV uses `mock-data/database/seed_dev.sql`).

## 3. Release process (every change)

```
feature/* ──PR──▶ develop/main ──CI──▶ images :BuildId ──▶ DEV ──▶ QA ──▶ UAT ──▶ PROD
```

| Step       | What happens                                                     | Gate                                                               |
| ---------- | ---------------------------------------------------------------- | ------------------------------------------------------------------ |
| PR         | format, lint, typecheck, unit tests + coverage, Bicep build      | 1 reviewer + green build                                           |
| CI on main | Same + build & push images tagged with the build id              | –                                                                  |
| DEV        | Bicep → DB migration (+ dev seed) → UI build/deploy → smoke test | Automatic                                                          |
| QA         | Same images, QA parameters                                       | QA lead approval; regression suite                                 |
| UAT        | Same images                                                      | QA lead + CNH business owner approval; UAT sign-off                |
| PROD       | Same images                                                      | CNH CAB / change ticket, business-hours window, smoke + hyper-care |

**Build once, deploy many**: the same image tag moves through all environments; only parameters and secrets differ.
The UI is rebuilt per environment because `VITE_*` values are compiled in.

## 4. Approvals & checks (Azure DevOps environments)

| Environment     | Approvers                                  | Extra checks                                                |
| --------------- | ------------------------------------------ | ----------------------------------------------------------- |
| zabbix-cnh-dev  | –                                          | –                                                           |
| zabbix-cnh-qa   | YASH QA lead                               | Branch = main                                               |
| zabbix-cnh-uat  | YASH QA lead + CNH business owner          | Branch = main or release/*                                  |
| zabbix-cnh-prod | CNH change manager + YASH delivery manager | Business hours, change ticket id in run, branch = release/* |

## 5. Variable groups

`zabbix-cnh-<env>` (secrets marked 🔒):

| Variable                        | Example                                                                 |
| ------------------------------- | ----------------------------------------------------------------------- |
| resourceGroup                   | rg-zabbixcnh-qa                                                         |
| keyVaultName                    | kv-zabbixcnhqa                                                          |
| POSTGRES_ADMIN_PASSWORD 🔒      | (linked from Key Vault)                                                 |
| SWA_DEPLOYMENT_TOKEN 🔒         | (Static Web App deployment token)                                       |
| VITE_OIDC_AUTHORITY             | https://login.microsoftonline.com/<tenant>/v2.0                         |
| VITE_OIDC_CLIENT_ID             | <spa-app-id>                                                            |
| VITE_OIDC_SCOPE                 | openid profile email offline_access api://<api-app-id>/ZabbixCnh.Access |
| VITE_API_BASE_URL / VITE_WS_URL | /api · /ws (same origin through Front Door)                             |
| apiUrl / uiUrl                  | smoke-test URLs                                                         |

## 6. Rollback

| Component              | How                                                                                                                          |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| API / gateway / engine | Re-run the previous successful pipeline run (same image tag) or `az containerapp revision activate` on the previous revision |
| UI                     | Re-deploy the previous build artifact / Static Web App previous deployment                                                   |
| Database               | Migrations are additive; for a bad data change restore point-in-time (7 days DEV/QA, 35 days PROD)                           |
| Kafka                  | Consumers resume from committed offsets; to replay, reset the `aiops-engine` group offsets to a timestamp                    |

## 7. Operations

- Logs: Log Analytics (`ContainerAppConsoleLogs_CL`), JSON lines with `service`, `level`, `correlationId`.
- Alerts (PROD): API 5xx > 2 %, `/api/healthz` down, engine consumer lag > 5 min, gateway connections drop > 50 %,
  Postgres CPU > 80 %, Event Hubs throttling.
- Secrets rotation: rotate Event Hubs keys / DB password / Zabbix token in Key Vault → restart revisions.
- Cost: DEV/QA scale engine and gateway to 1 replica, Standard Event Hubs, Burstable Postgres; stop DEV out of hours.
