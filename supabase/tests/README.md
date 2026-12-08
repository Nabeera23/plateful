# Database tests

These run the migrations on a plain local PostgreSQL 16 and check every security rule and workflow (98 checks).
`bootstrap.sql` imitates the parts of Supabase the migrations rely on (roles and `auth.uid()`).

```bash
createdb plateful_test
psql -d plateful_test -f supabase/tests/bootstrap.sql
for f in 0001_core_schema 0003_lock_down_internal_functions 0004_marketplace_foundation; do
  psql -v ON_ERROR_STOP=1 -d plateful_test -f supabase/migrations/2026120800${f}.sql
done
psql -v ON_ERROR_STOP=1 -d plateful_test -f supabase/tests/workflow_test.sql
psql -v ON_ERROR_STOP=1 -d plateful_test -f supabase/tests/marketplace_test.sql
```

Migrations 0002 and 0005 need Supabase's storage schema, so they are skipped here.
Each suite ends with "... TESTS PASSED".
