import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { it } from 'vitest';

async function sqlFile(url) {
  const source = await readFile(url, 'utf8');
  let sql = '';
  for (const line of source.split('\n')) {
    if (line.startsWith('\\ir ')) sql += await sqlFile(new URL(line.slice(4).trim(), url));
    else if (!line.startsWith('\\set ')) sql += `${line}\n`;
  }
  return sql;
}

it('enforces DB17 community RLS, retained reports/audit and admin lock/unlock RPCs', async () => {
  const db = await PGlite.create();
  try {
    await db.exec(await sqlFile(new URL('../../supabase/tests/db17_community_security.sql', import.meta.url)));
  } finally {
    await db.close();
  }
}, 60000);
