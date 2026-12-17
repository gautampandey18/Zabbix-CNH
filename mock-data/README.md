# Mock data

All fake data used outside production lives here – nothing in `UI/`, `API/` or `services/` hard-codes sample records.

| Folder      | Used by                                       | Content                                                                                      |
| ----------- | --------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `zabbix/`   | `services/zabbix-simulator`, `UI/mock-server` | Host groups (→ tenant, service, host names) and problem templates with cascades              |
| `ui/`       | `UI/mock-server` (front-end-only mode)        | Session/tenants/roles, incidents with timelines, root-cause analysis                         |
| `database/` | Postgres container (local only)               | `seed_dev.sql` – tenants, host-group mapping, users and roles. **Never run in QA/UAT/Prod.** |

Change a JSON file and restart the simulator / mock server – no code changes needed.
