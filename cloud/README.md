# FOCUS V3 cloud preview

Development branch only. The public V2.1 website remains local-first and is not connected to a cloud database.

## Included

- `cloud/schema.sql`: proposed Supabase/Postgres table, owner-scoped read policy and compare-and-swap write RPC.
- `cloud/workspace.mjs`: client adapter for an authenticated Supabase JavaScript v2 client, with explicit upload and deletion confirmation.
- `cloud/workspace.test.mjs`: isolated mock tests (Node 18+ with `node --test cloud/workspace.test.mjs`).

## Provisioning and release gate

An eligible project owner must provision a dedicated test backend. If applicable, use a parent or guardian to manage the service account and review its terms. Do not put admin, database or service-role credentials in GitHub or the browser. A configured frontend may use only the Supabase project URL and publishable key; enforce authorization in database policies, not JavaScript.

Before connecting real student data: review the privacy policy and applicable youth privacy requirements; keep sign-ups disabled for the test; run the SQL migration on a dedicated empty test project; create two approved test accounts with synthetic records; test that unauthenticated callers cannot read or write, that each account cannot read the other's rows or write with the other's owner UUID, and that stale concurrent writes and deleted snapshots cannot be silently resurrected. Test account deletion and recovery, backup/export, token expiry, sign-out, and session/account changes in real browsers. Review auth configuration, abuse limits and retention. Do not enable public sign-ups or upload real student records until these gates pass.

## UI integration design

Keep guest data and each authenticated user's local data separately keyed. Require deliberate confirmation before transferring a guest snapshot. Display revision and last successful sync; preserve local edits when offline or on conflicts. Export before replacing a local copy, and never auto-retry a stale revision. Do not log passwords, auth tokens or workspace contents. Update the privacy and deletion guide before launch. A server-side tombstone prevents stale overwrite after cloud deletion; account deletion should remove the row via cascade.

The adapter requires an injected workspace validator and configured Supabase client. There is no live service, automatic synchronization, sign-up UI or production deployment in this branch yet. The mock tests are not database security tests.
