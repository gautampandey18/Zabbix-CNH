# Design system (`src/design-system`)

Import from `@/design-system`. Components wrap MUI so screens stay consistent and theming lives in one place
(`src/theme/theme.ts` – brand colours, radius, typography, Zabbix severity palette, light/dark).

| Component                                                     | Purpose                                                                                        | Key props                                                        |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `PageHeader`                                                  | Title, subtitle, breadcrumbs, right-side actions                                               | `title`, `breadcrumbs`, `actions`                                |
| `SectionCard`                                                 | Titled card section                                                                            | `title`, `action`, `noPadding`                                   |
| `KpiCard`                                                     | Single metric tile with tone + skeleton                                                        | `label`, `value`, `tone`, `loading`, `onClick`                   |
| `SeverityChip`                                                | Zabbix severity (colour **and** text)                                                          | `severity`                                                       |
| `StatusBadge`                                                 | Host / incident status dot + label                                                             | `status`                                                         |
| `ConfidenceBar`                                               | 0..1 model confidence                                                                          | `value`                                                          |
| `DataTable<T>`                                                | Sortable table with first/prev/next/last paging; labelled **cards + “Sort by” menu on phones** | `rows`, `columns`, `getRowId`, `onRowClick`, `caption`, `layout` |
| `EChart`                                                      | Theme-aware ECharts wrapper (resize, dispose, loading, events)                                 | `option`, `ariaLabel`, `height`, `loading`                       |
| `TimeRangeSelect`                                             | 1h / 6h / 24h / 7d toggle                                                                      | `value`, `onChange`                                              |
| `EmptyState`, `ErrorState`, `SectionLoader`, `FullPageLoader` | Standard async states                                                                          | –                                                                |

## Layout components (`src/layout`)

| Component               | Purpose                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------- |
| `AppShell`              | Fixed sidebar (desktop) / drawer (tablet, phone), fixed header (one row; two rows on phones)      |
| `SideNav` + `BrandMark` | Navy sidebar: brand, permission-filtered navigation, developer tools at the bottom                |
| `GlobalSearch`          | Header type-ahead (combobox/listbox ARIA, `/` shortcut, ↑ ↓ Enter Esc)                            |
| `NotificationsBell`     | Unread badge, recent + live items, mark all as read (per tenant)                                  |
| `UserMenu`              | Name, email, tenant, role, sign-in method, links, sign out                                        |
| `TenantSwitcher`        | Tenant select (`compact` on phones)                                                               |
| `ConnectionIndicator`   | Live / Reconnecting / Disconnected (`compact` = dot only)                                         |
| `SessionExpiredDialog`  | Opens on 401 or silent-renew failure; page and typed text stay                                    |
| `DevTools`              | Local runtime only: raise problem, drop live connection, fail next call, expire session, sign out |

## Conventions

- Every async view handles **loading → error (with retry) → empty → data** using the components above.
- Charts: build options in pure functions (`chartOptions.ts`, `correlationOption.ts`) and unit-test them;
  always pass a meaningful `ariaLabel` (canvas is invisible to screen readers).
- Colour is never the only signal (severity chips have text; status badges have labels).
- Filters that define a view go in the URL (`useSearchParams`) so links can be shared in tickets.
