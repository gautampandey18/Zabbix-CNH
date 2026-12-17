# Testing – Zabbix-CNH

Jest everywhere. **Test cases live in `<workspace>/tests/`, never in `src/`; coverage is written to
`<workspace>/coverage/`** (git-ignored; CI publishes `cobertura-coverage.xml` and `junit.xml`).

| Workspace             | Tests                                                                                | Environment                   | Coverage threshold             |
| --------------------- | ------------------------------------------------------------------------------------ | ----------------------------- | ------------------------------ |
| `UI`                  | `UI/tests/unit/**` (mirrors `src/`), helpers in `tests/{utils,mocks,fixtures,setup}` | jsdom + React Testing Library | 70 % lines / 60 % branches     |
| `API`                 | `API/tests/{core,modules}`                                                           | node                          | 70 % lines (raise per release) |
| `packages/contracts`  | validation, permissions                                                              | node                          | 90 %                           |
| `packages/aiops-core` | enrichment, correlation, RCA, availability, graph                                    | node                          | 90 %                           |
| `services/ws-gateway` | hub fan-out, permissions, resume                                                     | node                          | 80 %                           |

```bash
npm test                         # all workspaces
npm run test:coverage            # + coverage → */coverage/
npm run test:coverage -w @zabbix-cnh/ui
npx jest UI/tests/unit/store     # one folder (run from the workspace)
```

## What to test where

| Layer             | Examples                                                                                                                                       | Tools                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Pure logic        | permissions, validation, correlation, RCA, host mapper, range parsing, chart options                                                           | Jest                                           |
| Infrastructure    | RealtimeClient (auth → ready → subscribe, resume, backoff, close codes), gateway hub                                                           | Jest fake timers, fake sockets                 |
| Components        | design-system components, lazy ECharts wrapper                                                                                                 | RTL + user-event, `tests/mocks/echartsMock.ts` |
| Integration (UI)  | LiveProblemsTable with RTK Query + mocked fetch; RBAC nav/guards; tenant switch                                                                | `renderWithProviders`, `mockFetch`             |
| Integration (API) | route handler auth/tenant/permission → status codes                                                                                            | `jest.mock('@zabbix-cnh/server-common')`       |
| End-to-end        | sign-in, search, notifications, filters, acknowledge, incident workflow, correlation, RCA, integrations, dev tools, roles, phone/tablet layout | Playwright against `npm run dev` (no Docker)   |

## Helpers

- `tests/utils/renderWithProviders.tsx` – Redux store, theme, fake auth, MemoryRouter, tenant + roles.
- `tests/utils/renderWithProviders.tsx#mockFetch` – route-based `fetch` stub; assert on headers (`X-Tenant-Id`).
- `tests/mocks/envMock.ts` – replaces `@/config/env` (no `import.meta` in Jest).
- `tests/mocks/echartsMock.ts` – canvas-free ECharts; `lastInstance().setOption.mock.calls`.
- `tests/fixtures/*.fixture.ts` – object builders; larger sample data belongs in `/mock-data`.

## Rules

- Query by role/label, not CSS classes. Every permission-gated control: one “allowed” and one “denied” test.
- Lazy-loaded UI (dialogs, charts) → use `findBy…` / `waitFor`.
- A bug fix starts with a failing test.
