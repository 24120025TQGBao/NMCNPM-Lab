# Hosted Supabase schema for the QA08 fixes

To reproduce the application schema, start a fresh Supabase project with its standard Auth schema and roles. Connect as the database owner and run:

```sh
psql -X -v ON_ERROR_STOP=1 --file supabase/hosted/apply.sql
```

Supply the connection through your usual psql environment or service configuration. The script creates the application schema from the reviewed PR49 baseline at `6e21839`, installs the application profile trigger on Supabase Auth, applies the post interaction and category fixes, and verifies the resulting RPCs and grants. Hosted rows, Auth users, and project settings are outside this schema bootstrap. With an empty feed, the verifier checks RPCs, grants, and the feed envelope and skips checks that need a public post.

This is the hosted schema path. The repository's `supabase/apply.sql` follows the older `db` branch schema, which uses a different reaction primary key. Use one path per database.

On an existing hosted database, use the matching incremental migrations after checking migration history and the live schema. The baseline is for fresh projects only. The three fixes are `202612100004` for post counts and reactions, `202612110001` for the comment RPCs, and `202612130001` for the category read grant. Rerun the read-only checks with:

```sh
psql -X -v ON_ERROR_STOP=1 --file supabase/hosted/verify.sql
```

## DB18 restaurant demo data

For an existing database on the hosted baseline, apply
`migrations/202612150001_db18_restaurants.sql` after DB15. This adds the
restaurant hours, description, demo flag and provenance fields. The existing
owner relationship, menu price constraints and row-level policies are reused.

Apply `migrations/202612170002_restaurant_review_score.sql` after the DB18
restaurant migration and before installing the restaurant read RPCs. Version
`202612170001` is reserved for ingredient search in the combined sequence.
If the review score migration already ran under its old version, verify
`bai_dang.diem_danh_gia` and `bai_dang_review_score_check` and reconcile
the migration history before combining the sequences. Do not rerun the SQL.

After the dish catalog is loaded, use an active profile dedicated to demo data
as the restaurant owner.

```sh
psql -X -v ON_ERROR_STOP=1 -v db18_owner_id="$DB18_DEMO_OWNER_ID" \
  --file supabase/hosted/seeds/db18_demo_restaurants.sql
```

The seed creates 12 fictional restaurants and 17 menu entries using existing
active catalog dishes. Addresses are illustrative areas and the map pins are
for the demo. The source fields identify the team's DB18 demo data and link to
the Jira ticket. The license stays SQL `NULL` pending a decision on a license
for the seed. Rerunning with the same owner keeps the original restaurant IDs,
menu prices as edited, and any subsequent moderation state.

## Draft post constraints (DB18 / BE24)

Apply `migrations/202612200001_draft_post_constraints.sql` to relax `NOT NULL`
and non-blank checks on `bai_dang.tieu_de` and `bai_dang.noi_dung` for `DRAFT`
rows (and soft-deleted drafts without a recipe/restaurant target) and allow
soft-deleting `RECIPE` drafts whose `ma_ct` is `NULL` (`bai_dang_target`).
`PUBLIC` and `HIDDEN` posts still enforce non-blank title/content and target.
