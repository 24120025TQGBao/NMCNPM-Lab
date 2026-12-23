import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { it } from 'vitest';

// Expand only the two psql commands used by our checked-in test scripts.
async function sqlFile(url) {
  const source = await readFile(url, 'utf8');
  let sql = '';
  for (const line of source.split('\n')) {
    if (line.startsWith('\\ir ')) sql += await sqlFile(new URL(line.slice(4).trim(), url));
    else if (!line.startsWith('\\set ')) sql += `${line}\n`;
  }
  return sql;
}

it('enforces schema v2 role boundaries on the complete DB15 migration chain', async () => {
  const db = await PGlite.create();
  try {
    await db.exec(await sqlFile(new URL('../../supabase/tests/schema_v2_security.sql', import.meta.url)));
  } finally {
    await db.close();
  }
}, 60000);
