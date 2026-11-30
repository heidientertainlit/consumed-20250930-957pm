---
name: Supabase management permission inspection
description: Avoid false missing-grant conclusions when inspecting the live database through the read-only Management API
---

Management API database queries with `read_only: true` execute as a restricted
read-only role. `information_schema.role_table_grants` can omit grants to other
roles; an empty result does not prove that authenticated users lack access.

**Why:** A correctly applied feature migration granted authenticated SELECT,
but that information-schema view hid it from the management read-only caller.
The table ACL and effective privilege functions confirmed the actual grants.

**How to apply:** Inspect `pg_class.relacl` with `aclexplode` and use
`has_table_privilege` / `has_function_privilege` for explicit target roles.
Keep inspection read-only; do not regrant or redeploy merely to satisfy an
incomplete information-schema view.
