-- Run once as the database owner against a fresh Supabase project.
\set ON_ERROR_STOP on
\ir migrations/202612100001_hosted_baseline.sql
\ir auth.sql
\ir migrations/202612100004_like_dislike.sql
\ir migrations/202612110001_post_comments_read_reply.sql
\ir migrations/202612130001_categories_service_role_read.sql
\ir migrations/202612150001_db18_restaurants.sql
\ir migrations/202612170002_restaurant_review_score.sql
\ir migrations/202612200001_draft_post_constraints.sql
\ir verify.sql
