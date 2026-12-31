# Hosted Supabase Schema Bootstrap & Verification

All canonical hosted migrations live in a single directory:
**[`supabase/migrations/`](../migrations/)**. Pre-baseline Sprint 1–2 files are
archived in [`supabase/legacy-migrations/`](../legacy-migrations/).

## Fresh Supabase project

Connect as the database owner and run:

```sh
psql -X -v ON_ERROR_STOP=1 --file supabase/hosted/apply.sql
```

This applies the hosted baseline (`202612100001_hosted_baseline.sql`), installs
the Supabase Auth profile trigger (`auth.sql`), runs every incremental Sprint 3
and Sprint 4 migration in `supabase/migrations/` in filename order, and
executes the read-only verifier (`verify.sql`).

## Existing hosted database

Back up the live database first, check `supabase_migrations.schema_migrations`
and the live schema, apply only the missing incremental migrations from
`supabase/migrations/` in filename order, then rerun the read-only verifier:

```sh
psql -X -v ON_ERROR_STOP=1 --file supabase/hosted/verify.sql
```

The verifier expects the complete list below. It fails on a database that has not
received every migration yet.

## Migrations (25)

`apply.sql` runs these in this order. `backend/tests/hosted-apply.test.js` fails
when a numbered file in `supabase/migrations/` is missing from `apply.sql`.

### Sprint 3 migrations

See [`docs/sprint3-migration-plan.md`](../../docs/sprint3-migration-plan.md) for
the hosted history of this group.

1. `202612100001_hosted_baseline.sql` — schema captured from the hosted project.
2. `202612100002_be13_profile_allergy.sql` — profile and allergy RPCs.
3. `202612100003_resolve_reports.sql` — report resolution RPC.
4. `202612100004_like_dislike.sql` — reaction types (superseded by migration 14).
5. `202612100005_match_recipe_priority.sql` — recipe ordering in dish matching.
6. `20261210044605_secure_recipe_view.sql` — recipe view runs with caller rights.
7. `20261210131208_secure_post_recipe_rpc.sql` — requires a primary ingredient
   when publishing a recipe post.
8. `202612110001_post_comments_read_reply.sql` — comment reader and reply RPCs.
9. `202612130001_categories_service_role_read.sql` — category read grant for
   `service_role`.

### Sprint 4 migrations (applied on hosted Supabase)

10. `202612150001_db18_restaurants.sql` — adds restaurant hours, description,
    demo flag and provenance fields (`quan_an`) plus demo-metadata guard trigger.
11. `202612170002_restaurant_review_score.sql` — adds `bai_dang.diem_danh_gia`
    (`1–5` check for `REVIEW` posts). Version `202612170001` is reserved for
    ingredient search in the combined sequence.
12. `202612180001_be22_restaurants_read.sql` — installs public restaurant search
    and detail RPCs (`search_public_restaurants`, `get_public_restaurant`).
13. `202612200001_draft_post_constraints.sql` — relaxes `NOT NULL` and non-blank
    checks on `bai_dang.tieu_de`/`noi_dung` for `DRAFT` (and soft-deleted drafts)
    and allows soft-deleting `RECIPE` drafts whose `ma_ct` is `NULL`.
14. `20261220104123_post_reactions_like_only.sql` — restores Like-only reaction
    semantics on `public.cam_xuc` and post read RPCs.

### Approved Sprint 4 migrations (pending hosted Supabase rollout)

All 11 migrations below are approved, numbered, and verified against the full
25-migration PGlite replay + `verify.sql`. Back up hosted Supabase and verify
live migration history before applying them in order.

15. `20261221000000_revoke_legacy_profile_rpc.sql` — revokes API access to the
    old three-argument `update_own_profile`, if it exists.
16. `20261221000100_ingredient_search_infix.sql` — `search_ingredients` also
    matches inside a name, ranked after exact and prefix matches (KAN-298).
17. `20261221000200_be25_post_search.sql` — `search_public_posts` RPC (BE25).
18. `20261221000300_be25_comment_mutations.sql` — `update_post_comment` and
    `delete_post_comment` RPCs (BE25).
19. `20261222000100_be21_restaurants.sql` — `find_duplicate_restaurants`,
    `get_restaurant_ratings` and guard triggers for hidden or inactive
    restaurants (BE21).
20. `20261222000200_be23_reviews.sql` — `create_review_post`,
    `get_public_reviews` and `get_public_review` (BE23, Like-only compatible).
21. `20261222000300_be24_post_edit_drafts.sql` — `update_post_with_recipe`,
    `update_review_post`, and the six recipe draft RPCs (BE24).
22. `202612260001_fix_s46_recipe_visibility.sql` — excludes non-public recipes
    from `match_dishes_v2` matching and allergy-filtered suggestions (KAN-321 S46).
23. `202612260002_fix_s50_review_interactions.sql` — blocks reactions, comments,
    shares, reports, and public attachment reads on `REVIEW` posts of `HIDDEN` or
    `DELETED` restaurants (KAN-321 S50).
24. `202612260003_dish_category_grants.sql` — grants full `SELECT` on
    `public.thuoc_tinh_mon` to `service_role` (KAN-297 / DO05 reconciliation).
25. `202612260004_fs03_supabase_storage.sql` — Supabase Storage buckets
    (`avatars`, `post-media`), storage RLS policies, `tep_dinh_kem` path guard
    trigger, `attach_post_media`, and attachment-aware post RPCs (FS03).

## DB18 restaurant demo seed

After the dish catalog is loaded, use an active profile dedicated to demo data
as the restaurant owner:

```sh
psql -X -v ON_ERROR_STOP=1 -v db18_owner_id="$DB18_DEMO_OWNER_ID" \
  --file supabase/seeds/db18_demo_restaurants.sql
```

The seed creates 12 fictional restaurants and 17 menu entries using existing
active catalog dishes. Rerunning with the same owner keeps original restaurant
IDs, edited menu prices, and any moderation state.
