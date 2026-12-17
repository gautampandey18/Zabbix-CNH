# Roles, permissions and tenancy

A user can belong to several tenants with **different roles in each**. The UI always evaluates permissions
for the **active tenant** only (`selectPermissions`).

| Permission              | viewer | operator | engineer | tenant_admin | platform_admin |
| ----------------------- | :----: | :------: | :------: | :----------: | :------------: |
| monitoring:read         |   ✓    |    ✓     |    ✓     |      ✓       |       ✓        |
| problems:ack            |        |    ✓     |    ✓     |      ✓       |       ✓        |
| incidents:read          |   ✓    |    ✓     |    ✓     |      ✓       |       ✓        |
| incidents:update        |        |    ✓     |    ✓     |      ✓       |       ✓        |
| incidents:assign        |        |          |    ✓     |      ✓       |       ✓        |
| correlation:read        |        |    ✓     |    ✓     |      ✓       |       ✓        |
| rca:read / rca:feedback |        |          |    ✓     |      ✓       |       ✓        |
| tenant:admin            |        |          |          |      ✓       |       ✓        |
| platform:admin          |        |          |          |              |       ✓        |

## What changes in the UI

| Screen                                  | Permission gate        | Without it                                       |
| --------------------------------------- | ---------------------- | ------------------------------------------------ |
| Problems → "Acknowledge" button         | problems:ack           | "Open" chip, read-only                           |
| Incident status selector                | incidents:update       | Status badge                                     |
| Correlation tab / page                  | correlation:read       | Tab and nav item hidden; direct URL → /forbidden |
| Root-cause tab / page, feedback buttons | rca:read, rca:feedback | Hidden / /forbidden                              |

## Rules for developers

1. Never check role names in components – check a `Permission` with `usePermission`/`<Can>`.
2. Add a new permission in `auth/permissions.ts` and the table above in the same PR.
3. Gate routes with `<RequirePermission>` _and_ hide the nav item (it is derived automatically from `navigation.tsx`).
4. Front-end checks are UX; every protected endpoint must also be enforced in the Next.js API.
