# Coding standards – Zabbix-CNH

Enforced by tooling – a PR cannot merge unless `npm run verify` passes (Prettier, ESLint, typecheck, tests with coverage).

## Tooling

| Tool         | Config                 | Notes                                                                                          |
| ------------ | ---------------------- | ---------------------------------------------------------------------------------------------- |
| Prettier     | `.prettierrc.json`     | single quotes, semicolons, trailing commas, width 120                                          |
| ESLint 9     | `eslint.config.mjs`    | `@eslint/js` + `typescript-eslint` + React, hooks, jsx-a11y, import order; Prettier-compatible |
| TypeScript   | `tsconfig.base.json`   | `strict`, no unused locals/params                                                              |
| EditorConfig | `.editorconfig`        | UTF-8, LF, 2 spaces                                                                            |
| Jest         | `jest.config.base.cjs` | tests in `tests/`, coverage in `coverage/`                                                     |

## Key ESLint rules

| Rule                                            | Why                                                                         |
| ----------------------------------------------- | --------------------------------------------------------------------------- |
| `@typescript-eslint/no-explicit-any` (error)    | Types are the contract between UI, API and services                         |
| `@typescript-eslint/consistent-type-imports`    | Type-only imports are erased; smaller bundles                               |
| `import/order`, `import/no-duplicates`          | Predictable imports: builtin → external → `@zabbix-cnh/*` / `@/` → relative |
| `no-restricted-imports` `../../*`               | Use the `@/` alias or a workspace package – keeps modules relocatable       |
| `react-hooks/rules-of-hooks`, `exhaustive-deps` | Correct effects / memoisation                                               |
| `jsx-a11y/*`                                    | WCAG 2.1 AA                                                                 |
| `eqeqeq`, `prefer-const`, `no-var`, `curly`     | Basic correctness                                                           |
| `max-lines` 300 (warn), `complexity` 15 (warn)  | Forces splitting large modules                                              |

## TypeScript

- No `any`; use `unknown` + narrowing. Shared shapes come from `@zabbix-cnh/contracts`.
- Prefer `type`/`interface` for props and DTOs; `as const` objects instead of enums for new code.
- Functions that can be pure must be pure and live in mappers / `aiops-core` – they get unit tests.

## Constants

- **No magic strings/numbers in components or services.** UI constants: `UI/src/constants/*`; API constants:
  `API/src/constants/*`; service constants: `services/*/src/constants/*`.
- Routes only via `ROUTES` / `routeTo`, endpoints only via `API_ENDPOINTS`, storage keys only via `STORAGE_KEYS`.

## React (UI)

- Function components + hooks; one component per file; props typed.
- Server state: **RTK Query** only (no `fetch` in components). Client/UI state: Redux Toolkit slices. Local state: `useState`.
- **Lazy loading**: every page is `React.lazy` in the route table; heavy, rarely used parts (dialogs, analysis tabs,
  ECharts) are lazy too. Vendor chunks: react, mui, echarts, auth.
- Design-system components are presentational: no Redux, no API calls.
- Permissions only through `usePermission` / `<Can>` / `<RequirePermission>` – never compare role names.
- Accessibility: real buttons/links, labels for inputs, `aria-label` on icon buttons, colour never the only signal.
- Validation rules come from `@zabbix-cnh/contracts` (same rules as the API).

## API

- Route files are thin: authenticate/authorise via `tenantRoute(permission, …)`, parse input, call a module service.
- Services own business logic; SQL lives in `server-common` repositories or the module service; Zabbix calls go
  through `core/zabbix/zabbix.client.ts` only.
- Throw `HttpError` (badRequest, forbidden, notFound, conflict) – never return error responses manually.
- Every write publishes the realtime message and an audit event.

## Git & reviews

- Branches: `feature/<ticket>-short-name`, `bugfix/…`, `release/x.y`.
- Conventional commits: `feat(ui): …`, `fix(api): …`, `chore(infra): …`.
- PR checklist: tests added/updated, docs updated (API/DB/FSD if behaviour changed), no secrets, screenshots for UI.

## Logging & errors

- Services log JSON via `createLogger(service)`; never log tokens, passwords or full payloads.
- UI: user-facing messages in plain language; technical details only in logs with the correlation id.
