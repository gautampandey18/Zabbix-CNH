# Business Requirements Document (BRD) – Zabbix-CNH

|          |                                                  |
| -------- | ------------------------------------------------ |
| Product  | Zabbix-CNH – AIOps portal for CNH Zabbix support |
| Delivery | YASH Technologies                                |
| Version  | 1.0 (draft for CNH review)                       |
| Releases | R1 Monitoring – week 13 · R2 AIOps – week 18     |

## 1. Background

CNH's infrastructure (ERP, MES, dealer portal, telematics, network across plants and business units) is monitored with
Zabbix. Support teams today work directly in the Zabbix frontend:

- one alert storm produces dozens of separate problems for what is a single outage;
- engineers manually decide which alerts belong together and what caused them;
- business units (tenants) cannot get a scoped view of only their systems;
- there is no shared incident record, timeline or feedback loop to improve diagnosis.

## 2. Business objectives

| #    | Objective                   | Measure of success                                                                                     |
| ---- | --------------------------- | ------------------------------------------------------------------------------------------------------ |
| BO-1 | Faster detection and triage | Median time-to-acknowledge for High/Disaster problems ↓ 30 % within 3 months of R1                     |
| BO-2 | Less alert noise            | ≥ 70 % of correlated alerts grouped into incidents automatically (R2)                                  |
| BO-3 | Faster diagnosis            | Root-cause top-1 hypothesis confirmed by engineers in ≥ 50 % of resolved incidents after 3 months (R2) |
| BO-4 | Business-unit visibility    | Each tenant sees only its own hosts, problems and incidents                                            |
| BO-5 | Auditability                | Every acknowledge, status change and feedback is traceable to a named user                             |

## 3. Scope

**In scope (R1):** SSO sign-in, tenant selection, role-based UI, monitoring overview, hosts, host metrics, live problems,
acknowledge in Zabbix.
**In scope (R2):** incidents (automatic grouping), incident workflow (status, assignee, comments, resolve/reopen),
correlation graph, root-cause hypotheses with feedback.
**Out of scope:** changing Zabbix configuration (templates, triggers), ticketing integration (ServiceNow – candidate for R3),
mobile apps, automated remediation.

## 4. Stakeholders

| Role                        | Interest                                     |
| --------------------------- | -------------------------------------------- |
| CNH IT Operations / NOC     | Day-to-day users; fast triage                |
| CNH business-unit IT leads  | Tenant-scoped visibility, SLA                |
| CNH Zabbix administrators   | Stable integration, no load issues on Zabbix |
| CNH Security & Architecture | SSO, data isolation, Azure standards         |
| YASH delivery team          | Build, test, run                             |

## 5. User roles (per tenant)

| Role           | Can                                                                      |
| -------------- | ------------------------------------------------------------------------ |
| Viewer         | Read monitoring data and incidents                                       |
| Operator       | + acknowledge problems, change incident status, comment, see correlation |
| Engineer       | + assign incidents, see root cause, give root-cause feedback             |
| Tenant admin   | + manage tenant users (admin UI – R3)                                    |
| Platform admin | All tenants, platform settings                                           |

A user can hold different roles in different tenants (e.g. Engineer in Agriculture, Viewer in Construction).

## 6. Business requirements

| ID    | Requirement                                                                                | Priority | Release |
| ----- | ------------------------------------------------------------------------------------------ | -------- | ------- |
| BR-01 | Users sign in with their CNH Entra ID (Azure AD) account; no separate passwords            | Must     | R1      |
| BR-02 | Data is isolated per tenant (business unit) based on Zabbix host groups                    | Must     | R1      |
| BR-03 | What a user can see and do depends on their role in the selected tenant                    | Must     | R1      |
| BR-04 | Overview of health: hosts monitored/down, active problems by severity, availability vs SLA | Must     | R1      |
| BR-05 | Find a host and see its CPU, memory and network trends for 1 h / 6 h / 24 h / 7 d          | Must     | R1      |
| BR-06 | See problems live (no manual refresh), filter by severity and acknowledgement              | Must     | R1      |
| BR-07 | Acknowledge a problem with a message that is written back to Zabbix                        | Must     | R1      |
| BR-08 | Related alerts are grouped into incidents automatically, with an explanation               | Must     | R2      |
| BR-09 | Incidents have a status workflow, assignee, timeline and comments                          | Must     | R2      |
| BR-10 | The system proposes ranked root-cause hypotheses with evidence and actions                 | Must     | R2      |
| BR-11 | Engineers confirm or reject hypotheses; feedback improves the model                        | Should   | R2      |
| BR-12 | Resolving requires a confirmed cause and a resolution note                                 | Must     | R2      |
| BR-13 | Every user action is audited                                                               | Must     | R1      |
| BR-14 | Hosted on CNH's Azure with DEV, QA, UAT and PROD environments                              | Must     | R1      |

## 7. Non-functional requirements

| ID     | Area            | Requirement                                                                                                                |
| ------ | --------------- | -------------------------------------------------------------------------------------------------------------------------- |
| NFR-01 | Performance     | First screen interactive < 3 s on corporate network; route chunks lazy-loaded; API p95 < 800 ms (excluding Zabbix latency) |
| NFR-02 | Real time       | New/changed problems visible in the UI < 5 s after Zabbix raises them                                                      |
| NFR-03 | Scale           | 2,000 hosts, 50 events/s peak, 300 concurrent users per environment (PROD)                                                 |
| NFR-04 | Availability    | PROD 99.5 % monthly (business hours 24×5 support)                                                                          |
| NFR-05 | Security        | Entra ID SSO, tokens validated on every API/WS call, secrets in Key Vault, TLS 1.2+, OWASP ASVS L2                         |
| NFR-06 | Accessibility   | WCAG 2.1 AA                                                                                                                |
| NFR-07 | Browser         | Latest Chrome and Edge (corporate standard)                                                                                |
| NFR-08 | Maintainability | ESLint/Prettier standards, ≥ 70 % unit-test line coverage, documented APIs                                                 |
| NFR-09 | Data retention  | Problems/incidents 13 months, audit events 30 days in Kafka then archived (to be confirmed by CNH)                         |

## 8. Assumptions and dependencies

- Zabbix 7.0 LTS or later; CNH provides an API service account (read + acknowledge) and allows the Zabbix Kafka connector.
- Host groups follow a tenant naming convention (e.g. `AGRI/ERP`) or CNH supplies the mapping.
- Azure subscription(s), Entra ID app registrations and network connectivity to Zabbix are provided by CNH.

## 9. Risks

| Risk                           | Impact               | Mitigation                                                                     |
| ------------------------------ | -------------------- | ------------------------------------------------------------------------------ |
| Inconsistent host-group naming | Wrong tenant scoping | Mapping table maintained in DB; validation report in QA                        |
| Zabbix API load                | Slow Zabbix frontend | Event streaming via connector (not polling); cached group ids; API rate limits |
| Low trust in AI hypotheses     | Low adoption         | Explainable scoring, evidence shown, feedback loop, “AI-generated” label       |
| Connectivity Azure ↔ Zabbix    | No data              | Early network test in week 2; VPN/private link                                 |

## 10. Sign-off

| Name | Role                   | Date | Signature |
| ---- | ---------------------- | ---- | --------- |
|      | CNH Business owner     |      |           |
|      | CNH IT Operations lead |      |           |
|      | YASH Delivery manager  |      |           |
