# Build mandate: MCP-first inventory

Goal, scope and requirements: `intent/mcp-core/intent.md`, `docs/CONTRACT.md`. Testing: `docs/TESTING.md`. Deleted when every row below is done.

## Constraints

- One owner per inventory. Agents write directly; history + undo on every change.
- Postgres only (no Redis/BullMQ). Everything outside the core inventory is removed.
- Tests come from CONTRACT.md, exercise the real path (Next server + Postgres + MCP client), and cite R numbers.

## Non-goals

Sharing/households, billing, native apps, offline sync, moving/insurance/commerce/tracker features, the `/api/v1` REST API, an in-app chat.

## Owner decisions

- Hosting platform (before W4 goes public).
- Rate limit value (`MCP_RATE_LIMIT_PER_MINUTE`).
- Website brief rewrite.

## Workstreams

| #   | Workstream                                                                                                                                                            | R                    | Status         | Evidence |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | -------------- | -------- |
| W1  | Cut to core: delete peripheral features, Redis/BullMQ, Capacitor, v1 API, pending actions; Postgres-only compose; baseline migration                                  | —                    | todo           |          |
| W2  | Domain core: actor on every write, ownership checks, `changeId` history, undo, soft delete, inline photos, vision URL fix                                             | R2–R5                | todo           |          |
| W3  | MCP server: tool factory, Streamable HTTP at `/api/mcp`, bearer principal, Postgres rate limit, stdio wrapper                                                         | R1, R2a, R6–R10, R14 | todo           |          |
| W4  | OAuth for remote connectors: metadata, CIMD + DCR, consent page, PKCE S256, resource binding, refresh rotation; verify Claude, ChatGPT, Gemini, Grok, Muse via tunnel | R11–R12              | todo           |          |
| W5  | Web app as visibility layer: trimmed pages, Activity with undo, Connections, Account                                                                                  | R13                  | todo           |          |
| W6  | Docs for the MCP-first product                                                                                                                                        | —                    | todo           |          |
| W7  | Hosting: single image + Postgres + TLS on the chosen platform                                                                                                         | —                    | owner decision |          |

## Risks

- Client OAuth quirks (CIMD vs DCR, `resource` handling); Muse MCP support unverified.
- Chat clients may not pass user photos into tools; URL/base64 input plus web upload as fallback.
- Cross-tenant leakage; guarded by R2 e2e tests on every tool.
