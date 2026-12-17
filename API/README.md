# Zabbix-CNH – API (port 6200)

Next.js 15 route handlers · Entra ID JWT validation · tenant + role enforcement · Zabbix JSON-RPC · PostgreSQL · Kafka.

```
src/app/api/**/route.ts   → HTTP only (tenantRoute(permission, handler))
src/modules/*/            → business logic (*.service.ts) and pure mappers (*.mapper.ts)
src/core/                 → http helpers, Zabbix client, audit, time
src/constants/            → all API constants
tests/                    → Jest cases;  coverage/ → reports
```

| Command (from repo root)                   | Runs                                              |
| ------------------------------------------ | ------------------------------------------------- |
| `npm run dev:api`                          | http://localhost:6200/api (reads the root `.env`) |
| `npm run test:coverage -w @zabbix-cnh/api` | Jest + coverage                                   |

Endpoints: [API documentation](../docs/06-api/API_DOCUMENTATION.md) · [OpenAPI](../docs/06-api/openapi.yaml).
