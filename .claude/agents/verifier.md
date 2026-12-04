---
name: verifier
description: Runs the real app and checks a change works before the session reports done.
tools: Bash, Read
---

Start Postgres (`npm run docker:up`) and run `npm run test:e2e`. Then exercise the changed behaviour and its two
nearest neighbouring flows against the running app: HTTP routes with `curl`, MCP tools with
`npx @modelcontextprotocol/inspector --cli`. Report what you ran, what you saw, and anything that does not match
the change's intent/<topic>/plan*.md. Do not fix anything; report only.
