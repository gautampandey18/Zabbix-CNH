# Delivery plan

| Weeks  | Milestone      | Scope                                                                                      | Status in repo                           |
| ------ | -------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------- |
| 1–3    | Foundations    | Monorepo, CI, Entra ID login, `/api/me`, tenant context, RBAC, Docker stack                | Done (needs client IDs)                  |
| 3–5    | Design system  | KpiCard, SeverityChip, DataTable, EChart, form fields, states                              | Done + tests                             |
| 4–8    | Data pipeline  | Zabbix connector → Kafka, engine (enrich, store, correlate), gateway                       | Done with simulator; connect real Zabbix |
| 5–9    | R1 screens     | Overview, hosts, host metrics, live problems, acknowledge                                  | Done against real API                    |
| 9–12   | R1 hardening   | Real Zabbix integration test, load test (events/s, sockets), a11y audit, E2E smoke, UAT    | To do                                    |
| **13** | **R1 release** | Monitoring in production                                                                   |                                          |
| 12–16  | R2             | Incidents, timeline, resolve/reopen, comments, correlation graph, RCA + feedback           | Done (baseline models)                   |
| 16–17  | R2 hardening   | Tune correlation thresholds on real data, RCA review with SMEs, admin UI for tenants/roles | To do                                    |
| **18** | **R2 release** | AIOps in production                                                                        |                                          |

## Open items to agree with the client

1. Host-group naming → tenant mapping, and who maintains it.
2. Roles: managed in the portal DB (current) or derived from Entra groups (sync job).
3. Zabbix version and whether the Kafka connector can run next to the Zabbix server.
4. Event Hubs Premium vs. Confluent Cloud.
5. Data retention for problems/incidents (GDPR, audit).
6. Brand guidelines (theme tokens are placeholders).
