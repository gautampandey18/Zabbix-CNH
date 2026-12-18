# Kafka

Topic names and message types are defined once in `packages/contracts/src/topics.ts`.

| Topic                | Key                      | Producer                                              | Consumers                        | Partitions | Retention |
| -------------------- | ------------------------ | ----------------------------------------------------- | -------------------------------- | ---------- | --------- |
| `zabbix.events.raw`  | host (connector default) | Zabbix Kafka connector / simulator                    | `aiops-engine`                   | 6          | 7 d       |
| `zabbix.metrics.raw` | host                     | Zabbix Kafka connector (tag-filtered) / simulator     | `aiops-anomaly`                  | 12         | 1 d       |
| `aiops.problems`     | tenantId                 | engine, API (ack)                                     | `ws-gateway-*`                   | 6          | 3 d       |
| `aiops.incidents`    | tenantId                 | engine, API (status, assign, comment), ITSM connector | `ws-gateway-*`, `itsm-connector` | 6          | 7 d       |
| `aiops.rca`          | tenantId                 | engine                                                | `ws-gateway-*`                   | 3          | 7 d       |
| `aiops.summary`      | tenantId                 | engine                                                | `ws-gateway-*`                   | 3          | 1 d       |
| `portal.actions`     | tenantId                 | API                                                   | audit / model training           | 3          | 30 d      |

## Message formats

`zabbix.events.raw` – one Zabbix event per message (see `ZabbixStreamEvent`):

```json
{
  "clock": 1765267200,
  "ns": 0,
  "value": 1,
  "eventid": 1042,
  "name": "MSSQL: Too many deadlocks",
  "severity": 5,
  "hosts": [{ "host": "erp-db-01", "name": "erp-db-01" }],
  "groups": ["AGRI/ERP"],
  "tags": [{ "tag": "service", "value": "ERP" }]
}
```

Recovery events have `"value":0` and `"p_eventid"` = the problem's event id.

`zabbix.metrics.raw` – one numeric item value per message (see `ZabbixStreamItemValue`), keyed by host so each host's
baseline stays on one engine replica:

```json
{
  "host": { "host": "erp-db-01", "name": "erp-db-01" },
  "groups": ["AGRI/ERP"],
  "item_tags": [{ "tag": "service", "value": "ERP" }],
  "itemid": 100011,
  "name": "CPU utilization",
  "clock": 1765267200,
  "ns": 0,
  "value": 42.7,
  "type": 0
}
```

`aiops.*` – exactly what the browser receives (minus `seq`):

```json
{ "type": "incident.updated", "tenantId": "cnh-agri", "payload": { "id": "INC-1042", "...": "Incident" } }
```

## Consumer groups

- `aiops-engine` – one group; scale replicas up to the partition count.
- `ws-gateway-<hostname>` – **one group per gateway replica** so every replica sees every message. Offsets start at
  "latest"; history is served by REST. Clean up idle groups after scale-in (Event Hubs: consumer groups per hub are limited
  by tier – use Premium or put Azure Web PubSub behind a single gateway consumer if you need many replicas).

## Azure Event Hubs

Event Hubs exposes a Kafka endpoint; only configuration changes:

```
KAFKA_BROKERS=<namespace>.servicebus.windows.net:9093
KAFKA_SSL=true
KAFKA_SASL_MECHANISM=plain
KAFKA_SASL_USERNAME=$ConnectionString
KAFKA_SASL_PASSWORD=<connection string from Key Vault>
```

Use **Premium** (or Dedicated) for full Kafka compatibility; Basic tier has no Kafka endpoint. Create the event hubs
(topics) with Bicep/CLI – the Kafka AdminClient can't create them. Event hub names allow dots.
