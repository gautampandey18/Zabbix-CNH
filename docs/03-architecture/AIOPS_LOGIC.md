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

## Availability (`availability`)

`1 − merged outage time / (hosts × window)` from problems matching “not available / unreachable / ping loss”.
If the client defines Zabbix SLAs, switch the API to `sla.getsli`.

## Upgrading to ML

| Function                                                                                               | Candidate model                                                            | Training data                             |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- | ----------------------------------------- |
| `correlate`                                                                                            | Pairwise classifier (same incident?) on topology, Δt, text embedding, tags | Incident membership after human edits     |
| `analyzeRootCause`                                                                                     | Learning-to-rank over candidates                                           | `rca_feedback`, `incidents.root_cause_id` |
| Metric anomalies                                                                                       | Seasonal decomposition / isolation forest per item                         | `zabbix.metrics.raw`                      |
| Keep the output types in `@zabbix-cnh/contracts` unchanged and the rest of the platform keeps working. |
