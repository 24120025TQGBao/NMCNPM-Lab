// Rebuild the column/constraint/index reference from a disposable local schema.
// Requires existing backend dev dependencies: npm ci --prefix backend.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { PGlite } from '../../backend/node_modules/@electric-sql/pglite/dist/index.js';
const root = new URL('../', import.meta.url);
const db = await PGlite.create();
const code = value => `\`${String(value).replaceAll('|', '\\|').replaceAll('\n', ' ')}\``;
try {
  await db.exec(await readFile(new URL('tests/fixture.sql', root), 'utf8'));
  for (const name of (await readdir(new URL('migrations/', root))).filter(n => n.endsWith('.sql')).sort()) {
    await db.exec(await readFile(new URL(`migrations/${name}`, root), 'utf8'));
  }
  const { rows: tables } = await db.query(`SELECT c.oid,n.nspname,c.relname,c.relrowsecurity,
    obj_description(c.oid) AS description FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname IN ('public','app_private') AND c.relkind='r' ORDER BY n.nspname,c.relname`);
  let md = '# Tham chiếu cột và ràng buộc schema v2\n\n';
  md += 'Sinh bằng `node supabase/tools/export_v2_dictionary.mjs` từ fixture Sprint 2 và toàn bộ migration trong repo. Đây là schema tham chiếu local, không phải bản kiểm kê Supabase đã triển khai. Xem [data dictionary v2](data-dictionary-v2.md) để biết ý nghĩa nghiệp vụ, quyền và bàn giao TV4. Không sửa tay file sinh này.\n\n';
  for (const t of tables) {
    md += `## ${t.nspname}.${t.relname}\n\nRLS: ${t.relrowsecurity ? 'bật' : 'tắt'}.${t.description ? ` ${t.description}` : ''}\n\n`;
    const { rows: cols } = await db.query(`SELECT a.attname,format_type(a.atttypid,a.atttypmod) AS type,
      a.attnotnull,pg_get_expr(d.adbin,d.adrelid) AS default_expr,a.attidentity,a.attgenerated,
      col_description(a.attrelid,a.attnum) AS description FROM pg_attribute a
      LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
      WHERE a.attrelid=$1 AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum`, [t.oid]);
    md += '| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |\n|---|---|---|---|---|\n';
    for (const c of cols) {
      const def = c.attidentity ? `IDENTITY ${c.attidentity === 'a' ? 'ALWAYS' : 'BY DEFAULT'}`
        : c.attgenerated ? `GENERATED ${c.default_expr}` : c.default_expr;
      md += `| ${code(c.attname)} | ${code(c.type)} | ${c.attnotnull ? 'Không' : 'Có'} | ${def ? code(def) : '—'} | ${(c.description ?? '—').replaceAll('|', '\\|').replaceAll('\n',' ')} |\n`;
    }
    const { rows: constraints } = await db.query(`SELECT conname,pg_get_constraintdef(oid) AS def
      FROM pg_constraint WHERE conrelid=$1 ORDER BY conname`, [t.oid]);
    if (constraints.length) {
      md += '\n| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |\n|---|---|\n';
      for (const c of constraints) md += `| ${code(c.conname)} | ${code(c.def)} |\n`;
    }
    const { rows: indexes } = await db.query(`SELECT indexdef FROM pg_indexes WHERE schemaname=$1 AND tablename=$2 ORDER BY indexname`, [t.nspname,t.relname]);
    md += '\nIndex:\n\n';
    for (const i of indexes) md += `- ${code(i.indexdef)}\n`;
    md += '\n';
  }
  await writeFile(new URL('../docs/data-dictionary-v2-reference.md', root), md);
  console.log(`Exported ${tables.length} tables`);
} finally {
  await db.close();
}
