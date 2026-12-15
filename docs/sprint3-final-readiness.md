# Sprint 3 final integration review — 10/12/2026

> Cập nhật 15/12/2026: code #49 đã vào main qua squash #43. Xem [báo cáo closeout hiện tại](sprint3-closeout-2026-12-15.md) về PR đã đóng, CI, lỗi Supabase Preview và các gate nghiệm thu còn lại. Nội dung và trạng thái kiểm tra bên dưới là bằng chứng lịch sử, không xác nhận hosted đã đạt.

This is a technical review of draft PR #49 and Jira labels `Sprint3`/`Sprint4`, not an owner sign-off. PO decision on 10/12/2026 supersedes the older Sprint 4 entry condition and license-completeness gate below: Sprint 4 starts now on temporary `integration/sprint4` from fixed, CI-verified Sprint 3 head `09928d5`. PR #49 remains draft, base `huong/sprint3`, and hosted migration, production deployment, main merge and Sprint 3 acceptance remain **NO-GO** until DB/QA gates pass. Bảo owns hosted operations; Hiền continues QA. [Handoff](sprint3-db-owner-handoff.md).

## Verified

- PR #49 CI, GitGuardian and Vercel backend/frontend **preview** checks passed on `39809bb` (CI run `48555034362`); Supabase Preview was skipped. Preview success is not production deployment.
- Earlier full backend/frontend suites and QA07 15/15 hosted GET oracle passed. After the new post-RPC migration, local direct-RPC, signup-trigger, PGlite 21/21, selected frontend 51/51, local API/JWT/RLS E2E and local Security Advisor passed. The revised chain `002`–`007` also passed on a fresh restored hosted copy under 5s/60s timeout settings; rollback after `007` preserved synthetic data and the security guard. The local copies were removed after testing.
- The encrypted backup is under `~/it/nmcnpm/th/backup`, mode 700/600; destination checksum passed. Retain it for at least 30 days after Sprint 3 acceptance and assess recovery need before deletion. The acceptance date is not yet established.
- Hosted migration history is empty. Hosted has 72 dishes, 90 recipes, 296 ingredients, 350 allergy mappings (75 marked unclear), 10 crawler raw rows, 13 users. All 296 ingredients have at least one mapping. All 72 dishes and 90 recipes lack at least one provenance/license field; all 10 raw rows have URL/date but `giay_phep=NULL`. These are aggregate read-only checks, not publication approval.

## Jira acceptance categories

**A — implementation evidence is sufficient for technical review; keep existing Jira status until the named owner/PO accepts:** KAN-262 PO03; KAN-263 BE15 after migration `007` is rehearsed/hosted; KAN-264 BE13; KAN-265 BE14; KAN-266 BE16; KAN-267 BE17; KAN-268–273 FE12–FE17 source and component tests; KAN-289 QA09 risk suite/CI. A means the code exists and has relevant automated evidence, not that the feature is live on hosted.

**B — release blocker or missing mandatory acceptance evidence:** KAN-276–278 DB15/DB16/DB17 and KAN-290–295 DB15a–e/DB20 remain In Review; the baseline has their schema/RLS but owner acceptance and relevant real integration gates remain. KAN-281 DA05 and KAN-284 DA07 still need data-quality, source-preservation, count/error and allergy-mapping evidence; specialized license verification and non-NULL `giay_phep` are removed from current acceptance by PO. PR #42 is not integrated; NULL license alone is not the reason to reject it. KAN-280 DB19 lacks an import count/error report. KAN-283 DA08(a) has mapping coverage but requires TV3/TV1 approval; KAN-300 DA08b lacks new-crawl normalization/approval evidence. KAN-285 BE18 and KAN-286 BE19 code passed local tests but require hosted migration and QA acceptance. KAN-287 QA07 needs owner acceptance of the 15-case oracle; KAN-301 QA08a needs PO-approved test plan; KAN-288 QA08 needs the integrated pass/total and bug report including UI/roles/regression. KAN-296 INT03 requires final production gate and Bảo handoff. This review does not change assignees or statuses.

**C — propose for Sprint 4 if PO approves, without weakening the Sprint 3 safety gates:** KAN-274 FE18 (P1 OpenStreetMap base map, absent from integrated code); KAN-297 category/flavor search and categories permission, KAN-298 middle-word ingredient search, KAN-299 legacy migration cleanup (all P1 Sprint 2 carryovers; verify each independently before moving); KAN-275 SM03 Review/Retrospective should be completed as process work at Sprint 3 closure, not marked Done by code tests. KAN-261 low-priority 0/0 ingredient display has a source fix but still needs ticket verification; KAN-282 DA06 demo cleanup needs data owner verification. KAN-279 DB18 already has label `Sprint4` and remains proposed there.

## Open PR disposition

| PR | Current relationship to #49 | Action |
|---|---|---|
| #37, #43 | Base/schema/backend commits are represented in #49, with later integration edits. | Compare final behavior; do not merge again. |
| #44, #47 | UI and QA08 regression code largely matches #49; a few files have later integration edits. | Verify through final UI QA; do not merge again. |
| #45, #46 | BE18 and BE19 files are present with later fixes/migrations in #49. | Use integrated implementation; do not merge stale PRs. |
| #48 | Search-on-submit behavior is present in #49; #49 adds allergy handling on top. | Do not merge again. |
| #38–#41 | QA09/QA08a/QA07/QA08 evidence and scripts are not fully in #49. | Review evidence against final head, bring in only current material; obtain owner/PO sign-off. |
| #42 | Crawler code is absent from #49; source config has `giay_phep:null`. | NULL license is allowed under the new PO decision. Review remaining data quality, source preservation, DB20 dependency and scope before integration; no new hosted crawl from this review. |
| #49 | Draft integration PR, base `huong/sprint3`. | Keep draft until all GO gates pass. Prepare a squash of the complete integration tree into current `main` only after reviewing the main↔integration diff; preserve the archive branch and keep JSON snapshots out of main history. |

No duplicate PR should be closed until its code is confirmed on final `main`; no branch with unintegrated work should be deleted.

A detached worktree from current `origin/main` (`b253f63`) accepted a **squash rehearsal** of `39809bb` with no merge conflict. The staged tree had 262 changed paths, no `docs/*.json` snapshot or database dump. Four pre-existing whitespace warnings were present in the staged diff. The worktree was deleted without commit or push; main is unchanged. Recheck this rehearsal against the final head before any merge.

## GO/NO-GO and Sprint 4 foundation

PO conditional approval permits baseline `001` metadata and migrations only when the [migration checklist](sprint3-go-nogo-checklist.md) passes. Remaining gates: fresh backup/drift check at the window, completed security/QA/data acceptance, complete writer stop, 60-minute window and two operators confirmed, hosted lock/transaction preflight, compatible backend/frontend production releases and permitted account smoke tests. Proposed `lock_timeout=5s`, `statement_timeout=60s` passed copy rehearsal but still require hosted preflight before use.

If a hosted safety/QA gate fails, keep Sprint 3 hosted rollout and main merge at NO-GO. This does not delay Sprint 4 planning or local feature development: PO explicitly authorized `integration/sprint4` from fixed `09928d5` as a temporary base. After Sprint 3 squash into accepted main, create a new branch and cherry-pick Sprint 4-only commits after `09928d5`; verify no code or archive artifacts are lost before switching branches. Do not force push. See the [Sprint 4 plan for PO review](sprint4-backlog-proposal.md).
