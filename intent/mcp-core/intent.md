# Intent: MCP-first personal inventory

## Problem

Possessions is a web app with a large feature surface (moving, insurance, trackers, commerce, native apps) built around manual capture. Its durable value is the inventory model — places, containers, items and their history — and that model is not reachable by the AI assistants people now use to run their lives.

## Outcome

A hosted, multi-user inventory that a personal AI assistant can read and manage over MCP. The assistant answers "where is X", adds and moves things, records loans and disposals, and every change is visible and reversible by the owner. The website shows the inventory, the agent's activity, and the user's connections.

## Users and systems

- Owner of an inventory: one user per inventory; no sharing.
- Agents: Claude Desktop and Code, claude.ai, ChatGPT, Gemini, Grok, Muse — over remote MCP with OAuth, or stdio/API key locally.
- Systems: Next.js app, PostgreSQL, Claude vision, object storage for photos.

## Constraints

- Agents write directly; every change is recorded with its actor and can be undone.
- Postgres is the only stateful service.
- Everything outside the core inventory is removed.
- Hosting platform is chosen before public connectors go live.

## Open questions

- Hosting platform and budget (owner).
- Muse's MCP support and auth requirements.
- How each chat client passes user photos to a tool.
