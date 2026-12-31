-- Run once as the database owner against a fresh Supabase project.
-- Single source of truth: all canonical migrations live in supabase/migrations/.
\set ON_ERROR_STOP on
\ir ../migrations/202612100001_hosted_baseline.sql
\ir auth.sql
\ir ../migrations/202612100002_be13_profile_allergy.sql
\ir ../migrations/202612100003_resolve_reports.sql
\ir ../migrations/202612100004_like_dislike.sql
\ir ../migrations/202612100005_match_recipe_priority.sql
\ir ../migrations/20261210044605_secure_recipe_view.sql
\ir ../migrations/20261210131208_secure_post_recipe_rpc.sql
\ir ../migrations/202612110001_post_comments_read_reply.sql
\ir ../migrations/202612130001_categories_service_role_read.sql
\ir ../migrations/202612150001_db18_restaurants.sql
\ir ../migrations/202612170002_restaurant_review_score.sql
\ir ../migrations/202612180001_be22_restaurants_read.sql
\ir ../migrations/202612200001_draft_post_constraints.sql
\ir ../migrations/20261220104123_post_reactions_like_only.sql
\ir ../migrations/20261221000000_revoke_legacy_profile_rpc.sql
\ir ../migrations/20261221000100_ingredient_search_infix.sql
\ir ../migrations/20261221000200_be25_post_search.sql
\ir ../migrations/20261221000300_be25_comment_mutations.sql
\ir ../migrations/20261222000100_be21_restaurants.sql
\ir ../migrations/20261222000200_be23_reviews.sql
\ir ../migrations/20261222000300_be24_post_edit_drafts.sql
\ir ../migrations/202612260001_fix_s46_recipe_visibility.sql
\ir ../migrations/202612260002_fix_s50_review_interactions.sql
\ir ../migrations/202612260003_dish_category_grants.sql
\ir ../migrations/202612260004_fs03_supabase_storage.sql
\ir verify.sql
