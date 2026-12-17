# Zabbix-CNH – UI (port 3000)

React 18 · TypeScript · Redux Toolkit / RTK Query · MUI · ECharts · OIDC (Entra ID) · WebSocket.

| Command (from repo root)                  | Runs                                                                                    |
| ----------------------------------------- | --------------------------------------------------------------------------------------- |
| `npm run dev:ui`                          | UI on http://localhost:3000 against the local API (6200) + gateway (6300), mock sign-in |
| `npm run dev:mock`                        | UI + mock API on 6201 (data from `/mock-data`), no backend needed                       |
| `npm run test -w @zabbix-cnh/ui`          | Jest + React Testing Library (cases in `tests/`)                                        |
| `npm run test:coverage -w @zabbix-cnh/ui` | Coverage report in `UI/coverage/`                                                       |

Structure, conventions and lazy-loading rules: [PROJECT_STRUCTURE](../docs/08-development/PROJECT_STRUCTURE.md),
[CODING_STANDARDS](../docs/08-development/CODING_STANDARDS.md). All UI constants are in `src/constants/`.
