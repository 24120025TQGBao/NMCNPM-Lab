# Sprint 3 migration GO/NO-GO — working checklist

Target project: `zccymzcmljwqurdgfvul`. Draft PR #49 head at preparation: `868f427`. This checklist is **NO-GO** until all mandatory rows pass and the PO approves hosted writes separately. No hosted migration or migration-history repair is authorized by this document.

| Gate | Current evidence | Status |
|---|---|---|
| Connection and tool version | Session Pooler authentication succeeded in the owner's Terminal; server 17.11. Existing local container has `pg_dump`/`pg_restore` 17.12. | PASS |
| Full logical backup | Run `scripts/sprint3-hosted-backup.sh` interactively. Preserve encrypted custom archive, schema archive, checksum and TOC outside repo. Any `pg_dump` permission error stops the gate. | PENDING |
| Restore real copy | Run `scripts/sprint3-restore-hosted-copy.sh` against the encrypted archive. Restore into a new local database only; verify counts and archive integrity. | PENDING |
| Independent schema diff | Use the same 17.12 `pg_dump` on hosted and restored copy, preserving ACL/RLS in `public` and `app_private`; review any difference. Compare baseline catalog against the archived hosted manifest. | PENDING |
| Preflight and migration rehearsal | On the restored copy only, check empty hosted migration history and row counts, record baseline version on the copy, run `002`–`006` in order with `ON_ERROR_STOP=1`, timestamps and duration per step. | PENDING |
| Rollback rehearsal | On a second restored copy, test reverse compatibility scripts before and after new test data. Preserve historical restriction/reaction/report rows. | PENDING |
| API/JWT and security | Existing local tests: 143/143 BE13/BE18 tests PASS; BE13/D4 SQL tests PASS; earlier local API/JWT and Security Advisor PASS. Re-run on a service connected to the restored copy, or explicitly record any unverified gap. | PENDING on real copy |
| QA and dependencies | QA07 hosted read-only oracle 15/15 PASS (single-recipe sample). DA08(a), DB15, DB16 are In Review; BE17 Done. Obtain QA owner sign-off and multi-recipe verification on the migrated copy. | PENDING |
| Hosted rollout controls | DB owner confirms writer stop, lock/timeout window from measured rehearsal, rollback plan, encrypted backup retention and operators. PO authorizes baseline-history repair and migration separately. | PENDING |

Never commit the backup, plaintext schema exports, TOC, restore logs or row snapshots. The working scripts keep them outside the repository. A PASS on local or a restored copy does not authorize hosted writes.
