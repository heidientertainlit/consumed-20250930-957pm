---
name: Canonical profile identity
description: Security and onboarding rules for confirming names and usernames across OAuth and email signup.
---

Resolve canonical profile identity before routing: silently confirm both email and OAuth accounts when first + last name are present (auto-generating a unique internal `user_name`), send only accounts missing first/last name to the name-only setup step, and never treat lookup failures as incompleteness. Established profiles must not repeat setup or DNA.

**Why:** The user made usernames optional at signup so email and Apple/Google OAuth signups are frictionless, while letting anyone optionally customize their `@handle` anytime in Edit Profile.

**How to apply:** Keep confirmation server-managed, auto-generate unique internal handles (`auto_username: true`), allow username edits in `complete-profile` with case-insensitive uniqueness checks, and show retry on transport/database failures.

Returning-user sign-in always lands on Now (`/activity`) and must discard stale saved routes. Only users with genuinely incomplete canonical identity continue into onboarding.

**Why:** Restoring a protected route from a prior session sent established users directly to DNA instead of the expected Now landing page.