# Sprint 4 backlog proposal — for PO review

**Entry condition:** Sprint 3 main is accepted and production database/application are compatible. Create `integration/sprint4` only from the accepted main commit, then have members branch from that commit. Jira is Kanban with `Sprint3`/`Sprint4` labels; do not create or close a Scrum sprint. Current hosted read-only count: `quan_an=0`, `thuc_don=0`.

| Order | Proposed work | Dependency | Acceptance criteria for PO review |
|---|---|---|---|
| 1 | KAN-279 DB18: restaurant foundation and 10–15 explicitly labeled demo records | Accepted Sprint 3 DB15 and data-source decision | Schema for creator, coordinates, hours, menu/price and four provenance fields; RLS limits editing to creator; seed records are marked demo and have source/license/date; duplicate checks and restore rehearsal pass. No Google Maps/Foody/delivery-app crawl. |
| 2 | Restaurant source and permission review | PO approval before any external collection | Source terms and `robots.txt` reviewed; OSM attribution and ODbL obligations recorded; menu/prices come from creator or direct consent. No unapproved data is published. |
| 3 | Restaurant read/write API and contract | DB18 schema/RLS | Guest read returns only publishable restaurants; authenticated creator can create/edit own restaurant/menu; cross-user write and guest write fail; pagination, validation and error codes documented/tested. |
| 4 | Restaurant map and detail UI, including deferred KAN-274 FE18 | Restaurant read API; approved map source | Base map loads with `© OpenStreetMap contributors`; failure does not block other content; markers/details show only approved records; keyboard/mobile checks pass. |
| 5 | Deferred Sprint 2 P1 carryovers KAN-297, KAN-298, KAN-299, if PO moves them | Sprint 3 closeout and owner assignment | Categories endpoint 200 and combined AND filters; middle-word ingredient search preserves exact/prefix priority; migration cleanup can rebuild a fresh DB without duplicate versions. Each gets automated tests and contract update where needed. |
| 6 | Restaurant and carryover QA | Final Sprint 4 integration branch | Guest/member/creator/admin role matrix, RLS, provenance, map failure, API/UI regression and bug report with pass/total and owners. |

Do not move Sprint 3 release blockers such as DA07/DB19 provenance, QA08 acceptance, migration rehearsal or the direct-RPC fix into Sprint 4 merely to close Sprint 3. No Sprint 4 feature implementation is authorized by this proposal.
