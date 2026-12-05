# QA08a — contract cases01/12/2026

Sources: BE17 `8969979` docs/api.md§8.1–8.6; latest member implementation `4389256` (includes BE13 `325dd77`, BE14 `e17ab8f`, BE16 `26e8aef`, BE15 `68f4155`); DB `3b8fbf6`; main still1652374. Endpoint availability below comes from code, overriding stale “chưa triển khai” on BE17 snapshot; behavior assertions remain from contract, implementation differences are findings rather than silently rewritten expected. Every row is a plan (NOT RUN here); partial execution belongs to QA08.

Fixtures: guest(no token), active USER A/B, active ADMIN, LOCKED account with existing token, missing-profile account, PUBLIC/HIDDEN/DELETED post/comment, PENDING report, known/nonexistent allergy group, QA-only ingredient IDs. Never use real accounts for mutations. All errors use `{error:{code,message,...}}`, no DB internals; numeric resource IDs positive safe integers, user UUID. Cases iterate relevant endpoints/roles where indicated.

| Case | Method/path | Input/steps | Expected/status | Trace |
|---|---|---|---|---|
| C01 | GET /api/me | Guest, active USER/ADMIN, locked, missing profile |401 UNAUTHORIZED;200 profile with vai_tro;403 FORBIDDEN locked;409 missing |§2.6,8.2 |
| C02 | GET /api/me/profile | Active USER own token |200 data has display_name/avatar_url/dietary_notes; no other user's data |§8.1 |
| C03 | PUT /api/me/profile | All3 fields valid; name padded; avatar HTTP(S) |200 persisted trimmed values |§8.1 |
| C04 | PUT /api/me/profile | avatar_url/dietary_notes null |200 clears both values |§8.1 |
| C05 | PUT /api/me/profile | Missing field, blank name, non-HTTP URL, notes empty/2001 chars, extra user_id/vai_tro/status |400 VALIDATION_ERROR; no partial write |§8.1 |
| C06 | GET/PUT /api/me/profile | Guest/bad token, LOCKED, missing own row |401/403/409 respectively;500 mapped internal failure |§8.1 |
| C07 | GET /api/me/allergies | Active member; existing/empty lists |200 data contains allergy_group_ids and ingredient_restrictions |§8.1 |
| C08 | PUT /api/me/allergies | groups:[valid ID], restrictions:[{ingredient_id,type:ALLERGY/AVOID}] |200 replaces both lists atomically for caller |§8.1 |
| C09 | PUT /api/me/allergies | Both arrays[] |200 clears caller lists; other owner unchanged |§8.1 |
| C10 | PUT /api/me/allergies | Missing array, duplicate group/ingredient, unknown ID, invalid type, extra field |400; prior lists preserved |§8.1 |
| C11 | GET/PUT /api/me/allergies | Guest, locked, missing profile |401/403/409; DB internal500 sanitized |§8.1 |
| C12 | Profile routes + direct RLS | USER A attempts B; ADMIN attempts B private dietary profile |No cross-user access; JWT identity governs. HTTP paths have no client user ID |§8.1–2 |
| C13 | POST /api/reports | Active USER, PUBLIC POST then COMMENT, nonblank reason |201 data{id,target_type,target_id,status:PENDING}; actor from JWT |§8.3 |
| C14 | POST /api/reports | Same caller reports same target twice |409 REPORT_ALREADY_EXISTS; one effective report |§8.3 |
| C15 | POST /api/reports | Missing/blank reason, invalid target_type, malformed ID, identity extra fields |400 VALIDATION_ERROR (strict-body behavior checked against schema) |§8.3 |
| C16 | POST /api/reports | Missing/nonvisible target |404 NOT_FOUND, no inserted report |§8.3 |
| C17 | POST /api/reports | Guest, LOCKED with existing token |401/403; no write |§8.2–3 |
| C18 | PUT /api/admin/reports/:id/resolution | ADMIN, PENDING, decision:RESOLVED, nonblank reason |200{id,status:RESOLVED}; content hidden, audit and resolution atomic |§8.3 |
| C19 | same | decision:DISMISSED |200 statusDISMISSED; content remains visible; audit |§8.3 |
| C20 | same | USER/guest/locked ADMIN; pending absent, malformed ID/body |403/401/403;404;400 respectively |§8.2–3 |
| C21 | same + SQL fixture | Inject DB failure between hide/audit/resolve in isolated transaction |No partial update;500 sanitized, rollback |§8.3 |
| C22 | PUT /api/admin/users/:id/status | ADMIN locks another QA user then unlocks |200{id,status:LOCKED/ACTIVE}; audit on actual state change |§8.3 |
| C23 | same | Self-lock, non-UUID, invalid status, blank reason |400, current account unchanged |§8.3 |
| C24 | same | Guest/USER/LOCKED ADMIN; unknown target UUID |401/403/403;404 respectively |§8.3 |
| C25 | Protected APIs after lock | Reuse previously valid JWT, then unlock |Locked account denied every protected request; unlock allows; Auth login revocation separately confirmed |§8.2–3 |
| C26 | POST /api/posts | No PRIMARY (omitted/default/allSECONDARY) |400 VALIDATION_ERROR with ingredients detail, no insert |§8.4 |
| C27 | POST /api/posts |≥1 PRIMARY and valid recipe |201; returned/stored role preserved; owner from JWT |§2.2,8.4 |
| C28 | Create-post frontend | Toggle PRIMARY, clear all, submit; server400 |Role payload correct; noPRIMARY stops submit; server field error visible |PO03§1, BE15/FE branch |
| C29 | Match legacy recipe | Legacy user recipe missingPRIMARY, has100% ingredients |Incomplete warning, never ready group; Q4 and best-recipe selection enforced |§8.4, PO03§1 |
| C30 | Match two recipes | Different ratio; equal score dataset vs user |Best match, dataset tie preference. Current migration divergence tracked for owner |PO03§1, BE17 note |
| C31 | GET /api/posts/:id/comments | Public post, page/limit valid; empty list |200 flat data/meta sorted created_at,id;parent_id always present (null allowed) |§8.5 |
| C32 | POST /api/posts/:id/comments | Active member; root omit/null parent; valid same-post PUBLIC parent |201 Comment, caller author; nested reply relationship preserved |§8.5 |
| C33 | same | Blank content; parent wrong post/hidden/absent; bad params |400; missing/nonpublic post404;guest401;locked403 |§8.5 |
| C34 | GET comments after parent hide | Public child, hidden parent |Child retains parent_id, hidden parent content absent |§8.5 |
| C35 | GET /api/dishes | Guest allergy_group_ids=CSV valid; pages |200 filtered before pagination, meta.total matches retained set |§8.6 |
| C36 | same | Empty/invalid/duplicate/>1000/unknown group IDs |400 VALIDATION_ERROR |§8.6 |
| C37 | same | Active member with stored group + explicit extra group; bad/expired bearer |Union of query/profile groups and direct ALLERGY/AVOID; bad token401 (not guest fallback) |§8.6 |
| C38 | same + both suggestion tabs | Known conflict, unknown mapping or chua_ro marker |Exclude conflicting recipe; keep if alternate eligible recipe; unknown retained with unknown_allergy_ingredient_ids warning |§8.6 |
| C39 | Frontend both tabs | Unknown IDs nonempty/empty; guest selection/reload/login |Unknown warning, no “an toàn” claim; sessionStorage for guest; login uses profile and removes temporary query |PO03§2.2–3,8.6 |
| C40 | Public/secured routes | Guest public read; protected route redirect incl query; loading and denied roles |Public usable; login returns exact local route; admin content withheld until authorized |PO03§2 |
| C41 | Reactions + share | Repeat reaction/concurrent calls; guest share call |No duplicate reaction, guest401 for protected actions; endpoint/verb/body remain unresolved |BE19 task, contract GAP |

## Contract gaps and owner questions (not blockers invented by QA)

1. BE18 task requires `/api/suggestions` and `/api/dishes/match`; BE17§8.6 specifies `/api/dishes` only. Need Hương/BE18 confirm exact query/response and auth semantics on BOTH tab APIs, including missing/unknown warning IDs. Do not assume new fields in current adapters or claim allergy RTL done.
2. BE19 reaction/share contract missing; comments are specified. Need verbs, URL, request, response, uniqueness/idempotency error semantics.
3. Depth3 is explicitly an assumption, not PO approval; C32 tests nested relationship without asserting depth3 until resolved.
4. PO03 locked-login goal vs BE17 notes: DB lock denies protected APIs but Supabase Auth sessions/login may remain valid. Need separate Auth Admin implementation/decision; C25 must not count DB lock alone as login-revocation PASS.
5. Best recipe/dataset tie preference not implemented by current migration per BE17. Legacy100% readiness warning also has known layer difference; verify actual selection/group rather than changing expected.
6. Need canonical Sprint3 AC list/IDs from PO to prove every AC covered. Local C01–C41 are test IDs, not invented official AC identifiers.

## Remaining manual plan work

PO reviews this revision and maps official AC IDs; BE17/BE18/BE19 owners settle items1–4. Link their answers/SHA; update cases on contract change. QA08 records actual evidence, so a case appearing here is not automatically PASS. No messages or Jira changes sent by QA agent. User approval required for new push; after approval PR39 remains draft until plan signoff.
