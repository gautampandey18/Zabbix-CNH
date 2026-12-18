# AIOps logic (`packages/aiops-core`)

All logic is pure and unit-tested (`npm test -w @zabbix-cnh/aiops-core`). The engine and API only do I/O around it,
so a machine-learning model can replace any function without touching services or UI.

## Enrichment

- Tenant = first host group of the event found in `tenant_host_groups`.
- Service = `service` tag, else the host-group suffix (`AGRI/ERP` → `ERP`).
- Problem id = Zabbix event id (idempotent – replayed Kafka messages are ignored).

## Correlation (`correlate`)

For a new problem _p_ and each open incident seen in the last 30 min:

```
score = max over incident problems q of  topology(p,q) × e^(−Δt/10min) + 0.2 × textual(p,q) + 0.1 × tagOverlap(p,q)
topology: same host 1.0 · same service 0.7 · otherwise 0.15
```

- score ≥ 0.45 → attach (reasons recorded on the timeline: `topology:host`, `temporal`, `textual`, `tag`)
- otherwise, severity ≥ Average → new incident; lower severities stay stand-alone problems
- “Grouping confidence” = running mean of attach scores.

## Root cause (`analyzeRootCause`)

Each host in the incident is a candidate:

```
score = Σ severityWeight × e^(−(t − t₀)/5min)  (+0.5 if it raised the first alert)
confidence = score / Σ scores   (top 3 shown)
```

Evidence and suggested actions come from a keyword playbook (DB, CPU, memory, disk, network, HTTP, queue).
User feedback (confirm / reject + reason) is stored in `rca_feedback` and on `portal.actions` – the training set
for a learned ranker.

## Anomaly detection (`observe`)

One baseline per host item from `zabbix.metrics.raw` (exponentially weighted mean and variance, α = 0.1):

```
z = (x − mean) / std        std floored at 2 % of |mean|
|z| ≥ 4 after 12 samples → anomaly opens (baseline frozen while open)
|z| < 2                  → closes · still open after 30 samples → new level accepted as normal, closes
```

An open anomaly becomes a problem (`AN-…` id, tag `source=aiops-anomaly`, Warning; Average if |z| ≥ 8) and goes
through the same pipeline as Zabbix problems: correlation, incident, RCA, portal. Acknowledging it skips Zabbix (no
Zabbix event exists). Baselines are in engine memory and re-learn after a restart.

## ITSM connector (`services/aiops-engine/src/itsm.ts`)

Consumes `aiops.incidents`. An incident with severity ≥ High (`ITSM_MIN_SEVERITY`) gets a ticket (Disaster → P1,
High → P2); later status changes update it (open → New, investigating/mitigated → In Progress, resolved → Resolved).
The ticket carries the incident id as `correlationId`, so the connector keeps no state and every incident message
re-syncs its ticket. Ticket events appear on the incident timeline. Locally it talks to the mock ITSM in the Zabbix
simulator; the **Integrations** page shows the connector's health, ticket counts and the newest tickets of the active
tenant (only tickets of that tenant's incidents). For a real tool, map the three calls (find by correlationId, create,
update) in `services/aiops-engine/src/itsm.ts`.

## Availability (`availability`)

`1 − merged outage time / (hosts × window)` from problems matching “not available / unreachable / ping loss”.
If the client defines Zabbix SLAs, switch the API to `sla.getsli`.

## Upgrading to ML

| Function                                                                                               | Candidate model                                                            | Training data                             |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- | ----------------------------------------- |
| `correlate`                                                                                            | Pairwise classifier (same incident?) on topology, Δt, text embedding, tags | Incident membership after human edits     |
| `analyzeRootCause`                                                                                     | Learning-to-rank over candidates                                           | `rca_feedback`, `incidents.root_cause_id` |
| `observe` (metric anomalies)                                                                           | Seasonal decomposition / isolation forest per item                         | `zabbix.metrics.raw`                      |
| Keep the output types in `@zabbix-cnh/contracts` unchanged and the rest of the platform keeps working. |
