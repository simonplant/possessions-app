# MCP best practices for the Possessions remote server

Quotation marks mean spec or Claude-docs wording returned verbatim. Text without them is paraphrased from fetched pages. **Unverified** marks third-party or snippet-only claims.

## 1. Spec: current revision 2026-07-28

The [changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog) lists the main changes:

- Stateless core, with no `initialize` and no `Mcp-Session-Id`.
- Per-request `_meta` carries the protocol version and capabilities.
- `server/discover` is a **MUST**.
- No GET stream and no resumability.
- Elicitation moves to MRTR.
- DCR is deprecated in favour of CIMD.
- Authorization servers **SHOULD** send `iss` (RFC 9207).

SDK: the [1.32.2 README](https://unpkg.com/@modelcontextprotocol/sdk@1.32.2/README.md) says "It implements the MCP spec up to 2025-11-25. Support for the 2026-07-28 spec is not planned for v1.x: it is in v2, the current stable release". npm shows `@modelcontextprotocol/server` latest 2.4.0. Its `createMcpHandler` serves both eras from one endpoint ([migration](https://ts.sdk.modelcontextprotocol.io/v2/migration/support-2026-07-28.md)). Which hosts send 2026-07-28 traffic today is **unverified**. Claude's auth docs still cite 2025-11-25.

**Transport** ([Streamable HTTP](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http)):

- "Servers **MUST** validate the `Origin` header … If the `Origin` header is present and invalid, servers **MUST** respond with HTTP 403 Forbidden."
- Header/body mismatch: return 400 with `-32020`.
- From a legacy client, GET or DELETE gets 405, and `Mcp-Session-Id` is ignored.

**Auth** ([authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization), [security considerations](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/security-considerations), [client registration](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/client-registration)):

- "MCP servers **MUST** implement OAuth 2.0 Protected Resource Metadata (RFC9728)." The authorization server must offer RFC 8414 or OIDC discovery.
- CIMD: "**SHOULD** support". DCR: "**MAY** … deprecated and retained for backwards compatibility".
- PKCE: "If `code_challenge_methods_supported` is absent … MCP clients **MUST** refuse to proceed." R12's S256-only rule is correct.
- RFC 8707: clients "**MUST**" send `resource` in both the authorization and token requests. Servers "**MUST** validate that access tokens were issued specifically for them as the intended audience" and "**MUST NOT** accept or transit any other tokens". R12 is correct here.
- `iss`: authorization servers "**SHOULD** include the `iss` parameter in authorization responses, including error responses". If they do, they **MUST** advertise `authorization_response_iss_parameter_supported`.
- "For public clients, authorization servers **MUST** rotate refresh tokens." R12 is correct.
- "Authorization servers **MUST** validate exact redirect URIs." For CIMD they "**MUST** clearly display the redirect URI hostname" and "**SHOULD** display additional warnings for `localhost`-only redirect URIs".
- CIMD fetches: authorization servers "**MUST** validate that the fetched document's `client_id` matches the URL exactly" and "**SHOULD** cache metadata respecting HTTP cache headers".
- Scopes: servers "**SHOULD** include a `scope` parameter in the `WWW-Authenticate` header". On insufficient scope they **SHOULD** answer 403 with `error="insufficient_scope"`. Servers "**SHOULD NOT** include `offline_access`" in `scopes_supported`.

**Tools** ([tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools)):

- [schema.ts](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/schema/2026-07-28/schema.ts) annotation defaults:
  - `readOnlyHint` false
  - **`destructiveHint` true**
  - `idempotentHint` false
  - **`openWorldHint` true**
- `outputSchema`: "Servers **MUST** provide structured results that conform to this schema."
- "A tool that returns structured content SHOULD also return the serialized JSON in a TextContent block."
- `title`, `icons` and `resource_link` are optional.
- `tools/list` "**MAY** vary by the authorization presented". Deterministic order is a **SHOULD**.
- Servers **MUST** "Validate all tool inputs … Rate limit tool invocations … Sanitize tool outputs".

**Other features:**

- `instructions` travel in `server/discover` ([discover](https://modelcontextprotocol.io/specification/2026-07-28/server/discover)).
- Progress "**MAY**" be sent, and `progress` "**MUST** increase" ([progress](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/progress)).
- Pagination uses an opaque `cursor`.

## 2. Security ([best practices](https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices))

- **SSRF.** The spec covers OAuth discovery and authorization servers fetching CIMD. `imageUrl` and `fileUrl` fall under it by analogy. The guidance:
  - Use HTTPS only.
  - Block `10/8`, `172.16/12`, `192.168/16`, `127/8`, `169.254/16`, `::1`, `fc00::/7`, `fe80::/10`.
  - Validate each redirect hop.
  - Pin DNS between check and use.
  - Use an egress proxy such as Smokescreen.
  - "Avoid implementing IP validation manually."
  - Our additions: size cap, timeout, magic-byte check, and no upstream error bodies in replies.
- **Confused deputy and consent.** The consent page **MUST**:
  - name the client
  - show the `redirect_uri`
  - carry CSRF protection
  - set `frame-ancestors`
  - use `__Host-` Secure HttpOnly SameSite=Lax cookies
  - use a single-use `state`
- **Tokens.**
  - Hash them at rest.
  - Never accept them in the query string; the spec says tokens "**MUST NOT** be included in the URI query string".
  - Authorization servers "**SHOULD** issue short-lived access tokens".
  - No passthrough. The vision call uses our own key.
- **State handles.** "MCP servers **MUST NOT** treat possession of a state handle as authentication." Bind `captureIds`, `changeId` and link tokens to the token's `userId`, and mint them with a CSPRNG.
- **Indirect prompt injection.** Item names, descriptions, notes and `counterparty` come from users or other agents.
  - Return them only as data fields.
  - Strip control and bidi characters, and cap their length.
  - Never interpolate them into descriptions, `instructions` or errors.
  - Say in `instructions` that item text is data.
- **Rate limits.** Also rate-limit `/authorize`, `/token`, `/register`, CIMD fetches and uploads per IP.
- **Logs.** Record principal, client, tool, outcome and latency. Never record tokens, signed URLs or item text.

## 3. Tool design

From [Writing effective tools for agents](https://www.anthropic.com/engineering/writing-tools-for-agents):

- Consolidate workflows.
- Prefer search over list.
- Return meaningful names rather than bare IDs.
- Offer `response_format` concise or detailed.
- Paginate, filter and truncate with sensible defaults. Claude Code caps tool output at 25k tokens.
- Write actionable errors.
- Use unambiguous parameter names.
- Develop against eval tasks: realistic, multi-call and verifiable, measured on held-out sets.

Claude's [review criteria](https://claude.com/docs/connectors/building/review-criteria.md) add:

- Separate read and write tools.
- Names ≤64 characters.
- No behavioural instructions in descriptions.
- "generic errors such as 'Internal Server Error' … fail review".

Proposed changes:

1. Merge `list_items` into `search_items`. `query` becomes optional, and the tool gains a cursor and `response_format`.
2. Merge `get_item_history` and `recent_changes` into `get_history`, with optional `itemId`, `since` and a cursor.
3. `add_item` takes `items[]` with photos or `captureIds`. Then `analyze_photo` followed by adding N items is one call and one `changeId`.
4. Every result names places as well as IDs.
5. Build an agent eval suite over seeded inventories, run in at least two hosts.

## 4. Clients

| Client                                                                                                     | Remote MCP / auth                                                                                                                                                                                                                                                                                                                                           | Quirks                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | MCP Apps                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Claude (web, Desktop, mobile, Code; [auth](https://claude.com/docs/connectors/building/authentication.md)) | Yes. DCR, CIMD, Anthropic-held client, static headers (custom connectors), none.                                                                                                                                                                                                                                                                            | Sign-in starts only on a **401**. Uses only the first `authorization_servers` entry. Uses CIMD only if metadata has `client_id_metadata_document_supported: true` **and** `"none"` in `token_endpoint_auth_methods_supported`, otherwise DCR, with one client per connection. Redirect `https://claude.ai/api/mcp/auth_callback`. Claude Code uses a loopback on any port, for `localhost` and `127.0.0.1`. OAuth endpoints get 10 s, refresh 30 s. Token endpoint must accept form-urlencoded. Refresh errors must be `invalid_grant`. Requests only the scope in the 401 challenge. Egress `160.79.104.0/21`. | Yes ([overview](https://modelcontextprotocol.io/extensions/apps/overview)). Embedded sites need Verified.                 |
| ChatGPT ([auth](https://developers.openai.com/apps-sdk/build/auth))                                        | Yes. Prefers CIMD (`https://chatgpt.com/oauth/client.json`), then DCR, then a predefined client. No API keys and no M2M grants.                                                                                                                                                                                                                             | `iss` must appear in every response and exactly match the metadata `issuer`. Redirect `https://chatgpt.com/connector_platform_oauth_redirect`, or a per-callback URI without RFC 9207. Per-tool `securitySchemes`. Linking needs a tool error carrying `_meta["mcp/www_authenticate"]`. The model sees `structuredContent`; `_meta` is hidden ([mcp-server](https://developers.openai.com/apps-sdk/build/mcp-server)).                                                                                                                                                                                          | Yes: "ChatGPT implements the open MCP Apps standard" ([page](https://developers.openai.com/apps-sdk/mcp-apps-in-chatgpt)) |
| Gemini app ([help](https://support.google.com/gemini/answer/17209137))                                     | Yes, by URL. DCR, otherwise credentials entered by hand. CIMD is not mentioned.                                                                                                                                                                                                                                                                             | US only, 18+, personal accounts only, English only, Activity must be on. Writes need confirmation. Forum reports of OAuth stalling before `/token` are **unverified**.                                                                                                                                                                                                                                                                                                                                                                                                                                          | **Unverified**                                                                                                            |
| Grok ([docs](https://docs.grok.com/grok/connectors.md))                                                    | Yes: grok.com/connectors > Custom. OAuth and header details are **unverified**.                                                                                                                                                                                                                                                                             | Must be reachable from the public internet. Business plans need an admin.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | **Unverified**                                                                                                            |
| Meta Muse                                                                                                  | **Unverified.** Third parties report custom connectors over Streamable HTTP with bearer or API keys ([Parallel](https://parallel.ai/articles/meta-muse-custom-integrations.md)). The listing form offers "API keys / OAuth with PKCE / Other" ([Stacktree](https://stacktr.ee/blog/muse-connector-platform); [muse.ai/platform](https://muse.ai/platform)). | Meta publishes no technical requirements.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | **Unverified**                                                                                                            |

**MCP Apps** is stable at 2026-01-26 under the identifier `io.modelcontextprotocol/ui` ([spec](https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx)):

- MIME type `text/html;profile=mcp-app`.
- Tools reference UI through `_meta.ui.resourceUri`.
- CSP is declared with `connectDomains` and `resourceDomains`.
- Check the client's capability, and keep a text `content` fallback.

**Net.**

- Keep DCR: Gemini and Claude's fallback need it.
- Add CIMD and `iss`.
- Keep header API keys for Claude `static_headers` and possibly Muse (**unverified**). ChatGPT cannot use them.

## 5. Listing

**Anthropic** ([submission](https://claude.com/docs/connectors/building/submission.md), [criteria](https://claude.com/docs/connectors/building/review-criteria.md)):

- Remote HTTPS server with OAuth 2.0.
- Each tool has a `title` and `readOnlyHint` or `destructiveHint`.
- Separate read and write tools; names ≤64 characters.
- No prompt-injection patterns.
- Responses of reasonable size, and no collection of conversation data.
- Documentation URL, privacy policy URL, support contact, icon.
- 3–5 PNG screenshots for an MCP App.
- 7 compliance acknowledgments.
- Test access for Verified review.
- The Software Directory Terms and Policy apply.

**OpenAI** ([guidelines](https://developers.openai.com/apps-sdk/app-submission-guidelines)):

- Verified organization and support contact.
- Published privacy policy.
- **Explicit `readOnlyHint`, `destructiveHint` and `openWorldHint` booleans** on every tool.
- Data minimization.
- A fully featured demo account with sample data and no 2FA.
- Suitable for ages 13+.
- A public HTTPS endpoint.

**Muse** (**unverified**): privacy policy URL, terms URL, support contact.

## Prioritized contract changes

1. **Tools preamble.**
   - Change: every tool sets `title` and all four hints explicitly.
     - Read tools: `readOnly` true, `openWorld` false.
     - `create_place`, `add_item`, `create_capture_link`: `destructive` false, `openWorld` false.
     - `attach_photo`, `attach_document`, `analyze_photo`: `destructive` false, `openWorld` true, because they fetch URLs.
     - `update_*`, `move_items`, `set_item_state`, `delete_item`, `undo_change`: `destructive` true.
   - Sources: [schema.ts](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/schema/2026-07-28/schema.ts), [OpenAI](https://developers.openai.com/apps-sdk/app-submission-guidelines)
2. **R11.**
   - Change: authorization server metadata adds:
     - `issuer`
     - `token_endpoint_auth_methods_supported: ["none"]`
     - `authorization_response_iss_parameter_supported: true`
     - `scopes_supported`
   - Keep `registration_endpoint`, marked deprecated.
   - PRM adds `scopes_supported`, without `offline_access`.
   - Sources: [Claude auth](https://claude.com/docs/connectors/building/authentication.md), [ChatGPT auth](https://developers.openai.com/apps-sdk/build/auth)
3. **R12.**
   - Change: send `iss` in every authorization response, success or error. Match loopback redirects ignoring the port, for `127.0.0.1` and `localhost`. The consent page shows the redirect host, warns on loopback-only redirects, and meets the consent-UI rules in §2. The token endpoint accepts form-urlencoded, returns `invalid_grant`, and answers in under 10 s.
   - Sources: [security considerations](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/security-considerations), [Claude auth](https://claude.com/docs/connectors/building/authentication.md)
4. **R2a.**
   - Change: the 401 challenge names `scope="inventory:read inventory:write"`. Claude requests only the challenged scope, and step-up support in hosts is **unverified**. Consent may narrow the grant. A read-only token calling a write tool gets a `FORBIDDEN` tool error naming the missing scope, plus `_meta["mcp/www_authenticate"]` for ChatGPT.
   - Sources: [authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization), [Claude auth](https://claude.com/docs/connectors/building/authentication.md)
5. **R20 (new) SSRF.**
   - Change: outbound fetches of `imageUrl`, `fileUrl` and CIMD documents follow the §2 rules.
   - Source: [best practices](https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices#server-side-request-forgery-ssrf)
6. **R21 (new) Untrusted text.**
   - Change: stored user or agent text is returned only as sanitised, length-capped data fields.
   - Source: [tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools)
7. **Tools preamble.**
   - Change: add an `outputSchema` per tool. `content` is a compact text rendering with names, paths and IDs, rather than one line. Whether Claude shows `structuredContent` to the model is **unverified**.
   - Source: [tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools)
8. **R19 (new) Protocol.**
   - Change: validate `Origin`. Serve 2025-11-25 now. Move to SDK v2 `createMcpHandler` (stable 2.4.0) for dual-era serving and `server/discover`.
   - Sources: [transport](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http), [README](https://unpkg.com/@modelcontextprotocol/sdk@1.32.2/README.md)
9. **R6 and R7.**
   - Change: the merges, `add_item` batch and `response_format` from §3.
   - Source: [Anthropic](https://www.anthropic.com/engineering/writing-tools-for-agents)
10. **R22 (new) Instructions.**
    - Change: server `instructions` cover the hierarchy, `placeId` resolution, undo, `webUrl` and view links, and the rule that item text is data.
    - Source: [discover](https://modelcontextprotocol.io/specification/2026-07-28/server/discover)
11. **R9 and R10.**
    - Change: error messages name the field and the fix. `RATE_LIMITED` carries `retryAfterSeconds`. OAuth and upload endpoints are limited per IP.
    - Source: [criteria](https://claude.com/docs/connectors/building/review-criteria.md)
12. **R17.**
    - Change: check `captureIds` and link tokens against `userId`, mint them with a CSPRNG, and let them expire.
    - Source: [state handles](https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices#state-handle-hijacking)
13. **R18.**
    - Change: use a `ui://` resource with `text/html;profile=mcp-app` and `_meta.ui.resourceUri`. Declare CSP domains. Attach UI only when the client advertises `io.modelcontextprotocol/ui`, and keep the `content` fallback.
    - Source: [ext-apps](https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx)
14. **R23 (new) Logging.**
    - Change: hash tokens and keys at rest, and apply the §2 log rules.
    - Source: [security considerations](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/security-considerations)
15. **R24 (new) Listing.**
    - Change: provide a privacy policy, terms, docs URL, support contact, icon, a seeded demo account without 2FA, and App screenshots.
    - Sources: [Anthropic](https://claude.com/docs/connectors/building/submission.md), [OpenAI](https://developers.openai.com/apps-sdk/app-submission-guidelines)
16. **R8.**
    - Change: send `analyze_photo` progress when the client supplies a `progressToken`.
    - Source: [progress](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/progress)
