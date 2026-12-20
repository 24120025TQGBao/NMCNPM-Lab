# Hosted Supabase Schema Bootstrap & Verification

All canonical hosted migrations now live in a single directory:
**[`supabase/migrations/`](../migrations/)**. Pre-baseline Sprint 1–2 files are
archived in [`supabase/legacy-migrations/`](../legacy-migrations/).

## Fresh Supabase project

Connect as the database owner and run:

```sh
psql -X -v ON_ERROR_STOP=1 --file supabase/hosted/apply.sql
```

This applies the hosted baseline (`202612100001_hosted_baseline.sql`), installs
the Supabase Auth profile trigger (`auth.sql`), runs every incremental Sprint 3
and Sprint 4 migration in `supabase/migrations/` in chronological order, and
executes the read-only verifier (`verify.sql`).

## Existing hosted database

Apply only the missing incremental migrations from `supabase/migrations/` after
checking the live schema, then rerun the read-only verifier:

```sh
psql -X -v ON_ERROR_STOP=1 --file supabase/hosted/verify.sql
```

### Sprint 4 migrations (applied on hosted Supabase)

1. `202612150001_db18_restaurants.sql` — adds restaurant hours, description,
   demo flag and provenance fields (`quan_an`) plus demo-metadata guard trigger.
2. `202612170002_restaurant_review_score.sql` — adds `bai_dang.diem_danh_gia`
   (`1–5` check for `REVIEW` posts). Version `202612170001` is reserved for
   ingredient search in the combined sequence.
3. `202612180001_be22_restaurants_read.sql` — installs public restaurant search
   and detail RPCs (`search_public_restaurants`, `get_public_restaurant`).
4. `202612200001_draft_post_constraints.sql` — relaxes `NOT NULL` and non-blank
   checks on `bai_dang.tieu_de`/`noi_dung` for `DRAFT` (and soft-deleted drafts)
   and allows soft-deleting `RECIPE` drafts whose `ma_ct` is `NULL`.
5. `20261220104123_post_reactions_like_only.sql` — restores Like-only reaction
   semantics on `public.cam_xuc` and post read RPCs.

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
