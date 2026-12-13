-- Fresh database only: base migrations run once; discovery metadata can rerun alone.
-- SQL Editor users run migration files individually, in filename order.
\set ON_ERROR_STOP on
\ir migrations/202611110001_integrity.sql
\ir migrations/202611110002_access.sql
\ir migrations/202611110003_moderation.sql
\ir migrations/202611110004_queries.sql
\ir migrations/202611210001_discovery_metadata.sql
\ir migrations/202611210002_ingredient_dictionary.sql
\ir migrations/202611220001_dish_matching.sql
\ir migrations/202611220002_service_role_recipe_read.sql
\ir migrations/202611230001_service_role_grants.sql
\ir migrations/202611280001_raw_crawler_data.sql
\ir migrations/202611280002_recipe_provenance.sql
\ir migrations/202611280003_profiles_allergies.sql
\ir migrations/202611280004_community_foundation.sql
\ir migrations/202611280005_allergy_queries.sql
\ir migrations/202611290001_schema_v2_security.sql
\ir migrations/202611300001_db17_community_security.sql
