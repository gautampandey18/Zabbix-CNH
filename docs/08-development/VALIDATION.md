# Validation rules

Single source: `packages/contracts/src/validation.ts`, used by the **portal** (instant feedback) and the **API**
(enforcement, 400 with `fieldErrors`). Unit tests: `packages/contracts/src/validation.test.ts`.

| Screen       | Field / action  | Rule                                                                                                                              | Message                                                            |
| ------------ | --------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Hosts        | Search          | Trimmed, max 100 chars                                                                                                            | —                                                                  |
| Problems     | Min severity    | 0–5; anything else ignored                                                                                                        | —                                                                  |
| Acknowledge  | Message         | Required, 5–2,048 chars (trimmed)                                                                                                 | “Enter at least 5 characters so the team knows what is happening.” |
| Acknowledge  | Server          | 409 already acknowledged · 403 role changed · 502 Zabbix                                                                          | Dialog keeps the text                                              |
| Incident     | Status          | Allowed: open→investigating/mitigated/resolved; investigating→mitigated/resolved; mitigated→investigating/resolved; resolved→open | “Cannot change status from X to Y.”                                |
| Incident     | Any change      | `version` must match                                                                                                              | 409 “… changed this incident. Reload …”                            |
| Resolve      | Root cause      | Required (hypothesis id or `other`)                                                                                               | “Choose the confirmed cause.”                                      |
| Resolve      | Resolution note | Required, 20–2,000 chars                                                                                                          | “Describe the fix in at least 20 characters.”                      |
| Resolve      | Active problems | If any correlated problem is active, `acceptActiveProblems` must be true                                                          | “Confirm that N problem(s) are still active.”                      |
| Reopen       | Window / reason | Within 7 days of resolve; reason 10–500 chars                                                                                     | “Resolved more than 7 days ago – create a new incident instead.”   |
| Assign       | Assignee        | Engineer+ only; must be an Operator+ user of the tenant                                                                           | “User not found in this tenant.”                                   |
| Comment      | Text            | 1–1,000 chars, stored and shown as plain text                                                                                     | “Comment is empty.”                                                |
| RCA feedback | Reject reason   | One of the listed reasons; details 10–500 chars when “Other”                                                                      | “Pick a reason so the model learns from it.”                       |

UI conventions: errors appear on blur or submit (never on the first keystroke), counters turn amber near the limit,
submit buttons show a spinner and lock fields while saving, server errors keep the user's input.
