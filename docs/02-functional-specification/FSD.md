# Functional Specification Document (FSD) – Zabbix-CNH

Traceability: each use case (UC) references the business requirement (BR) in [BRD](../01-business-requirements/BRD.md).
Validation rules: [VALIDATION.md](../08-development/VALIDATION.md). Screens: UI mockups (design canvas) and `UI/src/features`.

## 1. Global behaviour

| Item            | Behaviour                                                                                                                                                                                                                                                                                                                                                                                          |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-in (BR-01) | Unauthenticated users see the sign-in page (“Sign in with Microsoft”); after Entra ID sign-in they return to the page they opened. Failure shows “We couldn't sign you in”, the Entra error and “Try again”. When the API rejects the token (401) or silent renew fails, a “Your session has expired” dialog opens over the page; typed text is kept and “Sign in again” returns to the same page. |
| Tenant (BR-02)  | Top-bar selector lists the user's tenants (hidden if only one). Remembered between visits. Switching clears all cached data and re-subscribes live updates. If the current page is not allowed in the new tenant the user lands on Overview.                                                                                                                                                       |
| Roles (BR-03)   | Menu items, buttons and pages follow the role in the active tenant. Direct links to forbidden pages show “You don't have access to this page”.                                                                                                                                                                                                                                                     |
| Live connection | Top-bar chip: Live / Reconnecting / Disconnected. While reconnecting, lists show “Live updates paused” and refresh automatically afterwards.                                                                                                                                                                                                                                                       |
| States          | Every list/chart has loading skeleton, error with Retry, empty state. Reads time out after 8 s and are retried once. A reference page (Reference → System states) shows each state.                                                                                                                                                                                                                |
| Layout          | Desktop (≥ 900 px): sidebar always visible and fixed, header fixed at the top. Tablet: sidebar opens as a drawer from the menu button. Phone (< 600 px): drawer + two-row header (page, live status, bell, account / search, tenant); every table becomes labelled cards with a “Sort by” menu. No page scrolls sideways at 360 px.                                                                |
| Search          | Header search across hosts, active problems and incidents of the active tenant (5 each, from 2 characters, max 100). `/` focuses it; ↑ ↓ choose, Enter opens, Esc clears. Incidents appear only for roles that may read them.                                                                                                                                                                      |
| Tables          | Sortable columns; pagination with first / previous / next / last and 10, 25, 50 or 100 rows. Filters and paging reset to page 1; live rows never move the user to another page.                                                                                                                                                                                                                    |
| Time            | Times shown in the browser's time zone; durations as “1h 32m”.                                                                                                                                                                                                                                                                                                                                     |

## 2. Use cases

### UC-M1 Monitoring overview (BR-04) – Viewer+

1. User opens **Monitoring › Overview**.
2. System shows KPIs (hosts monitored, hosts down, active problems, availability for the range), problems-by-severity bar
   chart, availability trend with SLA line (99.5 %), and the live list of High+ problems.
3. User changes the time range (1h/6h/24h/7d) → KPIs and charts reload.
4. Clicking a KPI opens Hosts or Problems; clicking a severity bar opens Problems filtered to that severity.
   _Rules:_ summary refreshes every 60 s and on live updates.

### UC-M2 Find a host (BR-05) – Viewer+

1. **Hosts** lists all hosts of the tenant: status, name, IP, group, active problems, CPU, memory, last seen.
2. User searches (name/IP/group), filters by group, sorts any column, pages 25 per page.
3. Clicking a row opens Host detail.
   _Rules:_ search max 100 chars, applied after 300 ms; “No hosts match …” when empty.

### UC-M3 Host metrics (BR-05) – Viewer+

1. Host detail shows status, problems, CPU, memory KPIs and utilisation charts (CPU/memory, traffic) for the range.
2. Problems on this host are listed with Acknowledge (role permitting).
   _Rules:_ ≤ 24 h uses raw history, 7 d uses trends; “No metric history for …” when empty.

### UC-M4 Live problems (BR-06) – Viewer+

1. **Problems** lists active problems: severity, host, problem, duration, started, ack state.
2. Filters: minimum severity (default Warning), “Unacknowledged only”; filters are kept in the URL.
3. New problems appear at the top highlighted “NEW”; resolved problems disappear.
   _Role:_ Viewer sees “Open” instead of the Acknowledge button and an explanatory note.

### UC-M5 Acknowledge (BR-07, BR-13) – Operator+

1. User clicks **Acknowledge** → dialog with problem, message (required, 5–2,048) and “Also close in Zabbix”.
2. On confirm the row shows Acknowledged immediately; the system writes the acknowledgement + message (signed with the
   user's name) to Zabbix and audits it.
3. Errors: 409 already acknowledged (info toast, row refreshed); 403 role changed; Zabbix down (dialog stays open, text kept, Try again).

### UC-I1 Incidents (BR-08) – Viewer+

1. **Incidents** shows KPIs (open, investigating) and the list: severity, title, services, status, alerts, grouping
   confidence, assignee, age. Filter by status (default Active) and severity.
2. New/updated incidents appear live.

### UC-I2 Work an incident (BR-09) – Operator+

1. Incident detail: summary, correlated problems (active/recovered), timeline, comments.
2. Change status along allowed transitions; every change is on the timeline with the user's name.
3. Add comments (1–1,000 chars, plain text).
4. Concurrent change by someone else → “X changed this incident. Reload …”.

### UC-I3 Assign (BR-09) – Engineer+

Assignee list = Operator+ users of the tenant; others see the assignee read-only.

### UC-I4 Correlation (BR-08) – Operator+

Graph of services, hosts and problems; link thickness = strength; solid = topology, dashed = temporal. Clicking a node
shows details and why alerts were grouped.

### UC-I5 Root cause & feedback (BR-10, BR-11) – Engineer+

1. Up to 3 ranked hypotheses: entity, hypothesis, confidence, evidence, suggested actions, “AI-generated” notice.
2. **Confirm root cause** or **Not the cause…** (reason required; details required for “Other”).
3. Hypotheses update live when new alerts join the incident.

### UC-I6 Resolve / reopen (BR-12) – Operator+

1. **Resolve…** requires the confirmed root cause and a 20–2,000 char resolution note; if correlated problems are still
   active, the user must tick a confirmation. Errors are listed in a summary at the top of the dialog.
2. **Reopen…** only within 7 days, reason 10–500 chars.

## 3. Notifications

| Event                               | UI                                                                                                                                                        |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Action succeeded                    | Green toast (5 s)                                                                                                                                         |
| Action failed                       | Red toast or inline alert; user input kept                                                                                                                |
| New High / Disaster problem (live)  | Amber / red toast “New High problem on host: name”; at most 3 toasts queued                                                                               |
| New Average+ problem, incident, RCA | Bell item (last 24 h + live); unread count on the bell; “Mark all as read”; click opens the host, incident or root-cause page; read state kept per tenant |

## 3a. Integrations (Platform → Integrations, monitoring:read)

Shows how data reaches the portal for the active tenant, refreshed every 3 s:

| Card              | Content                                                                                          | Action                                      |
| ----------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| Data flow         | Zabbix → connector → zabbix.events.raw → AIOps engine → aiops.* → WebSocket → portal             | –                                           |
| Zabbix API        | Endpoint, version (apiinfo.version), latency, host groups mapped to the tenant                   | Test connection (version + token check)     |
| WebSocket gateway | Endpoint, open connections, last sequence for the tenant, epoch, messages sent                   | Check gateway                               |
| Kafka topics      | Per topic: partitions, consumer groups, messages/s, total, consumer lag (amber > 100, red > 500) | Check brokers (leaders for every partition) |

## 3b. Reference pages (monitoring:read)

- **Validation rules** – every field rule and the exact message, generated from `@zabbix-cnh/contracts` (the same code
  the forms and API run), plus the status-transition table and permissions per role.
- **System states** – loading, error, empty, 403, 404, no-tenant, live status, session expired and failed save.

## 3c. Developer tools (local runtime only)

Sidebar panel when `VITE_DEV_TOOLS=true`: raise a test problem in the user's tenant, drop all WebSocket connections,
fail the next API call, expire the session, show the sign-in screen. The API behind it returns 404 outside `npm run dev`.

## 4. Reports & exports

Not in R1/R2. Data is available to CNH via Postgres read replica / Power BI (R3 candidate).

## 5. Acceptance criteria (samples)

| UC    | Given / When / Then                                                                                                                                                                                                         |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UC-M5 | Given an Operator and an unacknowledged problem, when they acknowledge with “Investigating DB” then the row shows Acknowledged, Zabbix shows the acknowledgement with that message, and portal.actions has an audit record. |
| UC-M4 | Given the Problems page is open, when Zabbix raises a High problem, then it appears at the top within 5 s without refresh.                                                                                                  |
| BR-02 | Given a user only in Construction IT, when they call any API with X-Tenant-Id = Agriculture, then the API returns 403.                                                                                                      |
| UC-I6 | Given an incident with 2 active problems, when Resolve is submitted without the confirmation tick, then the API returns 400 and the dialog shows the error.                                                                 |
