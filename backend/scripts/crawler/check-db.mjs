
import 'dotenv/config';
import pg from 'pg';

const connectionString = process.env.CRAWLER_DATABASE_URL;

if (!connectionString) {
  console.error('Missing CRAWLER_DATABASE_URL in backend/.env');
  process.exit(1);
}

const db = new pg.Client({
  connectionString,
  connectionTimeoutMillis: 10000
});

try {
  await db.connect();

  const info = await db.query(`
    SELECT
      current_database() AS database_name,
      current_user AS role_name,
      to_regclass('app_private.du_lieu_tho')::text AS raw_table
  `);

  const result = {
    ...info.rows[0],
    can_use_schema: false,
    can_insert: false,
    can_select: false
  };

  if (result.raw_table === 'app_private.du_lieu_tho') {
    const permissions = await db.query(`
      SELECT
        has_schema_privilege(
          current_user,
          'app_private',
          'USAGE'
        ) AS can_use_schema,
        has_table_privilege(
          current_user,
          'app_private.du_lieu_tho',
          'INSERT'
        ) AS can_insert,
        has_table_privilege(current_user, 'app_private.du_lieu_tho', 'SELECT') AS can_select
    `);

    Object.assign(result, permissions.rows[0]);
  }

  console.log('Database connection result:');
  console.log(result);

  if (!result.raw_table) {
    throw new Error(
      'DB20 table not found. Check the target database.'
    );
  }

  if (!result.can_use_schema || !result.can_insert || !result.can_select) {
    throw new Error(
      'Current database role has insufficient permissions.'
    );
  }

  console.log('DB20 connection check passed.');
} catch (error) {
  console.error('Database check failed:', error.message);
  process.exitCode = 1;
} finally {
  await db.end().catch(() => {});
}
