# Zabbix setup (production)

Tested assumptions: Zabbix **7.0 LTS or later**. Verify every step against the client's exact version.

## 1. Host groups → tenants

Every host must be in at least one host group that maps to a tenant, e.g. `AGRI/ERP`, `CONS/Network`.
Maintain the mapping in Postgres:

```sql
INSERT INTO tenants (id, name) VALUES ('cnh-agri', 'Agriculture Plants');
INSERT INTO tenant_host_groups (tenant_id, group_name) VALUES ('cnh-agri', 'AGRI/ERP'), ('cnh-agri', 'AGRI/MES');
```

Events from unmapped groups are ignored by the engine; hosts in unmapped groups are invisible in the portal.
Tag triggers with `service=<name>` where possible – the engine uses it for correlation (falls back to the group suffix).

## 2. Stream events to Kafka

1. Deploy the **Zabbix Kafka connector** (official Go service) next to the Zabbix server, pointing at the Kafka /
   Event Hubs brokers, writing events to `zabbix.events.raw` (and optionally item values to `zabbix.metrics.raw`).
2. In `zabbix_server.conf` set `StartConnectors` to at least the number of connectors, restart Zabbix server.
3. _Administration → General → Connectors → Create_: data type **Events**, URL = the Kafka connector's events endpoint,
   optional **tag filter** to limit what is streamed, attempts ≥ 3. Reload config cache.
4. For metrics, add a second connector with data type **Item values** and a strict tag filter (only AIOps-relevant items).

## 3. API service account

- Create user `svc-aiops` in a user group with **read** permission on the mapped host groups (no write).
- Role must allow the API methods: `host.get`, `hostgroup.get`, `item.get`, `history.get`, `trend.get`,
  `problem.get`, `event.acknowledge`, `apiinfo.version`, and the _Acknowledge problems_ / _Close problems_ actions.
- Create an **API token** for it (_Users → API tokens_), store it in Key Vault as `zabbix-api-token`.
- The API sends it as `Authorization: Bearer <token>` (not the legacy `auth` field).

## 4. Check

```bash
curl -s -X POST https://<zabbix>/api_jsonrpc.php -H 'Content-Type: application/json-rpc' \
  -d '{"jsonrpc":"2.0","method":"apiinfo.version","params":{},"id":1}'
curl -s https://<api>/api/healthz    # {"ok":true,"checks":{"postgres":"ok","zabbix":"ok (7.0.x)"}}
```

## Local development

`services/zabbix-simulator` replaces all of the above: it writes connector-format events to Kafka and answers the
JSON-RPC calls listed above on `http://localhost:8081/api_jsonrpc.php` (token `dev-zabbix-token`).
