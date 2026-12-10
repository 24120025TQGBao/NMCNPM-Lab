# Sprint 3 evidence archive

This branch is an immutable reference for generated Sprint 3 evidence. Do not merge it into `main`. It contains no database backup or private credentials.

| Artifact | Purpose |
|---|---|
| `docs/sprint3-hosted-schema-manifest.json` | Read-only snapshot of application catalog, ACL, RLS, functions and dependencies from project `zccymzcmljwqurdgfvul` on 10/12/2026. No table data. |
| `docs/sprint3-qa07-oracle.json` | Fifteen public recipe matching cases, independent weighted expectations and read-only RPC observations. No user data. |
| `docs/qa08-ui-regression-evidence-2026-12-06.json` | Historical UI regression output from QA candidate. Does not replace QA08 acceptance on PR #49. |

The integration branch retains source code, official migrations, rollback scripts, a minimal QA07 fixture, plans and concise reports. The schema auditor accepts this manifest as an explicit input. Evidence links from the integration branch must pin this archive commit SHA.

Read-only schema catalog parity was verified on the local baseline for 47 relations, 161 table attributes, 170 constraints, 65 indexes, 226 policies, 34 triggers, 49 functions and definitions, 49 function ACLs, 17 sequence ACLs, 81 public table grant groups and six private grants. PostgreSQL 17.11 versus 17.12 formatting differences were normalized only for redundant parentheses, CRLF and ACL order.

The live database backup/restore rehearsal is pending a suitable direct or session pooled read-only connection with full dump privileges and a PO controlled encrypted storage location. No hosted database write occurred.
