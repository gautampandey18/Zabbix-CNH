# Environments – Zabbix-CNH

|                     | LOCAL                                   | DEV                         | QA                              | UAT                                     | PROD                                           |
| ------------------- | --------------------------------------- | --------------------------- | ------------------------------- | --------------------------------------- | ---------------------------------------------- |
| Purpose             | Developer machine                       | Integration of merged work  | Functional + regression testing | Business acceptance by CNH              | Live operations                                |
| Deployed by         | `npm run up` / `npm run dev`            | Pipeline, automatic on main | Pipeline, QA approval           | Pipeline, QA + CNH approval             | Pipeline, CAB approval                         |
| Bicep params        | –                                       | `parameters/dev.bicepparam` | `qa.bicepparam`                 | `uat.bicepparam`                        | `prod.bicepparam`                              |
| Zabbix              | Simulator (`services/zabbix-simulator`) | CNH Zabbix test instance    | CNH Zabbix test instance        | CNH Zabbix pre-prod (or prod read-only) | CNH Zabbix production                          |
| Data                | `mock-data/`                            | Dev seed + test hosts       | Test tenants & users            | Real tenant mapping, UAT users          | Production mapping                             |
| Auth                | Mock token                              | Entra ID (dev app regs)     | Entra ID (qa)                   | Entra ID (uat)                          | Entra ID (prod)                                |
| Front Door          | –                                       | Yes (Standard)              | Yes (Standard)                  | Yes                                     | Yes + WAF policy                               |
| Event Hubs          | In-process event bus (`npm run dev`)    | Standard ×1                 | Standard ×1                     | Premium ×1                              | Premium ×1 (scale on load test)                |
| PostgreSQL          | PGlite – embedded PostgreSQL            | B1ms, 32 GB                 | B2ms, 64 GB                     | D2ds_v5, 128 GB                         | D4ds_v5, 256 GB, zone-redundant HA, geo backup |
| API replicas        | 1                                       | 1                           | 1                               | 2                                       | 3–10                                           |
| Gateway replicas    | 1                                       | 1                           | 1                               | 2                                       | 2–6                                            |
| Engine replicas     | 1                                       | 1–2                         | 1–2                             | 1–3                                     | 1–6                                            |
| Backups (PITR)      | –                                       | 7 days                      | 7 days                          | 7 days                                  | 35 days + geo                                  |
| Log level           | debug                                   | debug                       | debug                           | debug                                   | info                                           |
| Availability target | –                                       | best effort                 | best effort                     | business hours                          | 99.5 %                                         |

## Ports (all environments use the same container ports)

| Component                         | Port                                                                                |
| --------------------------------- | ----------------------------------------------------------------------------------- |
| UI                                | **3000** (Vite dev / preview, nginx container) – served via Static Web App in Azure |
| API                               | **6200**                                                                            |
| WebSocket gateway                 | 6300                                                                                |
| UI mock API (front-end-only mode) | 6201                                                                                |
| Zabbix simulator (local)          | 8081                                                                                |
| Postgres / Kafka (local)          | 5432 / 9094                                                                         |

## URLs (to be confirmed with CNH DNS)

| Env  | UI                                              | API              | WebSocket       |
| ---- | ----------------------------------------------- | ---------------- | --------------- |
| DEV  | https://ep-zabbixcnh-dev-<hash>.z01.azurefd.net | same host `/api` | same host `/ws` |
| QA   | https://ep-zabbixcnh-qa-<hash>.z01.azurefd.net  | same host `/api` | same host `/ws` |
| UAT  | https://zabbix-cnh-uat.<cnh-domain>             | same host `/api` | same host `/ws` |
| PROD | https://zabbix-cnh.<cnh-domain>                 | same host `/api` | same host `/ws` |

Every environment uses Front Door, so the UI, `/api` and `/ws` share one origin: `VITE_API_BASE_URL=/api`,
`VITE_WS_URL=/ws`, no CORS configuration, and `ALLOWED_ORIGINS` = the Front Door / custom domain URL.

## Environment promotion checklist

- [ ] All CI checks green, coverage thresholds met
- [ ] DB migration reviewed (additive)
- [ ] Release notes + changed API endpoints listed
- [ ] QA: regression + smoke passed (QA → UAT)
- [ ] UAT sign-off form (UAT → PROD)
- [ ] CNH change ticket approved, rollback plan attached (PROD)
- [ ] Post-deploy smoke: sign-in, overview, problems live, acknowledge on a test host, incident open
