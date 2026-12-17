# WebSocket protocol – Zabbix-CNH gateway

Endpoint: `ws://localhost:6300/ws` (local) · `wss://<env-host>/ws` (Azure, via Front Door).
Implementation: `services/ws-gateway` (server), `UI/src/services/realtime/RealtimeClient.ts` (client).
Frame types: `packages/contracts/src/topics.ts`.

## Handshake

```
client → {"type":"auth","token":"<access token>","tenantId":"cnh-agri"}     (first frame; token never in the URL)
server → {"type":"ready","tenantId":"cnh-agri","seq":120,"epoch":"m3x9-ab12"}
client → {"type":"subscribe","topic":"problems"}                           (after ready, one per topic)
```

Re-send `auth` with another `tenantId` to switch tenant on the same socket.

## Topics and permissions

| Topic       | Permission      | Messages                                                 |
| ----------- | --------------- | -------------------------------------------------------- |
| `problems`  | monitoring:read | `problem.created`, `problem.updated`, `problem.resolved` |
| `summary`   | monitoring:read | `summary.updated`                                        |
| `incidents` | incidents:read  | `incident.created`, `incident.updated`                   |
| `rca`       | rca:read        | `rca.updated`                                            |

Server frame: `{ "type": "...", "tenantId": "...", "seq": 121, "payload": { ... } }` – `seq` increases per tenant per gateway instance.

## Reliability

| Situation                      | Behaviour                                                                                        |
| ------------------------------ | ------------------------------------------------------------------------------------------------ |
| Connection lost                | Client reconnects with exponential backoff 1 s → 30 s (±30 % jitter)                             |
| Reconnected to same instance   | `{"type":"resume","since":<lastSeq>,"epoch":"…"}` → missed frames replayed (buffer 2,000/tenant) |
| Other instance / gap too large | Server sends `{"type":"resync"}` → client refetches over REST                                    |
| Heartbeat                      | Client `ping` every 25 s → `pong`; server protocol ping every 30 s, dead sockets terminated      |
| Slow client                    | > 1 MB buffered → close 1013, client reconnects                                                  |

## Close codes

| Code | Meaning                                         | Client action                      |
| ---- | ----------------------------------------------- | ---------------------------------- |
| 4401 | Invalid / expired token, or no auth within 10 s | Stop; REST 401 flow signs in again |
| 4403 | Not a member of the tenant                      | Stop                               |
| 1012 | Gateway restarting                              | Reconnect                          |
| 1013 | Too slow                                        | Reconnect                          |
