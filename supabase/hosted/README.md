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
