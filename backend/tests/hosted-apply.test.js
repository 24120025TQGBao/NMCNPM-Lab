import { readdir, readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';

// supabase/hosted/apply.sql lists the migrations by hand, so a new file in
// supabase/migrations/ is easy to forget there.
const supabase = new URL('../../supabase/', import.meta.url);

describe('supabase/hosted/apply.sql', () => {
  it('includes every numbered migration once, in filename order', async () => {
    const numbered = (await readdir(new URL('migrations/', supabase)))
      .filter(name => /^\d+_.+\.sql$/.test(name))
      .sort();
    const apply = await readFile(new URL('hosted/apply.sql', supabase), 'utf8');
    const included = [...apply.matchAll(/^\\ir\s+\.\.\/migrations\/(\S+)/gm)]
      .map(match => match[1]);

    expect(numbered.length).toBeGreaterThan(0);
    expect(included).toEqual(numbered);
  });

  it('runs the read-only verifier after the last migration', async () => {
    const apply = await readFile(new URL('hosted/apply.sql', supabase), 'utf8');
    const includes = [...apply.matchAll(/^\\ir\s+(\S+)/gm)].map(match => match[1]);

    expect(includes.at(-1)).toBe('verify.sql');
  });
});
