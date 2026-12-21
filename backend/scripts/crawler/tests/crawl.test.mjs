
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync, mkdirSync, writeFileSync, readFileSync,
  copyFileSync, rmSync, existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// DA05: Kiểm thử crawler thật bằng HTTP/DB giả lập.
// Không truy cập Điện Máy Xanh hay Supabase thật.
//
// Chạy tại thư mục backend:
// node --test scripts/crawler/tests/crawl.test.mjs

const here = dirname(fileURLToPath(import.meta.url));
const crawlerSource = resolve(here, '../crawl.mjs');

const BASE = 'https://www.dienmayxanh.com';

const A = `${BASE}/vao-bep/cach-lam-ga-kho-gung-12345`;
const B = `${BASE}/vao-bep/cach-lam-ca-kho-to-23456`;

const HTML =
  '<!doctype html><html><head><title>Mon an</title></head>' +
  '<body><h1>Nguyen lieu va cach che bien</h1></body></html>';

// =====================================
// 1. TẠO CÁC MODULE GIẢ
// =====================================

function putModule(root, name, source, extra = {}) {
  const folder = join(root, 'node_modules', name);

  mkdirSync(folder, { recursive: true });

  writeFileSync(
    join(folder, 'package.json'),
    JSON.stringify({
      name,
      type: 'module',
      exports: './index.js',
      ...extra,
    })
  );

  writeFileSync(join(folder, 'index.js'), source);
}

// =====================================
// 2. MOCK POSTGRESQL
// =====================================

const pgMock = `
import {
  readFileSync,
  writeFileSync,
  appendFileSync
} from 'node:fs';

const load = path =>
  JSON.parse(readFileSync(path, 'utf8'));

const log = (event, url) =>
  appendFileSync(
    process.env.DA05_TEST_TRACE,
    JSON.stringify({event, url}) + '\\n'
  );

class Client {
  async connect() {
    if (
      load(process.env.DA05_TEST_SCENARIO).connectError
    ) {
      throw Error('MOCK_CONNECT_FAILED');
    }
  }

  async end() {}

  async query(sql, values) {
    const s = load(process.env.DA05_TEST_SCENARIO);
    const rows = load(process.env.DA05_TEST_DB);

    // SELECT: kiểm tra URL đã tồn tại.
    if (
      /SELECT\\s+id\\s+FROM\\s+app_private\\.du_lieu_tho/i
        .test(sql)
    ) {
      log('DB_SELECT', values[1]);

      const found = rows.find(
        r =>
          r.nguon === values[0] &&
          r.url_nguon === values[1]
      );

      return {
        rowCount: found ? 1 : 0,
        rows: found ? [{id: found.id}] : []
      };
    }

    // INSERT: lưu HTML thô vào DB giả.
    if (
      /INSERT\\s+INTO\\s+app_private\\.du_lieu_tho/i
        .test(sql)
    ) {
      log('DB_INSERT', values[1]);

      if (s.dbInsertError) {
        throw Error('MOCK_INSERT_FAILED');
      }

      const id =
        rows.reduce(
          (m, r) => Math.max(m, r.id),
          0
        ) + 1;

      rows.push({
        id,
        nguon: values[0],
        url_nguon: values[1],
        html: values[2]
      });

      writeFileSync(
        process.env.DA05_TEST_DB,
        JSON.stringify(rows)
      );

      return {
        rowCount: 1,
        rows: [{id}]
      };
    }

    throw Error('UNEXPECTED_SQL: ' + sql);
  }
}

export default {Client};
`;

// =====================================
// 3. MOCK ROBOTS.TXT
// =====================================

const robotsMock = `
import {readFileSync} from 'node:fs';

export default function robotsParser() {
  const s = JSON.parse(
    readFileSync(
      process.env.DA05_TEST_SCENARIO,
      'utf8'
    )
  );

  return {
    getCrawlDelay: () => 0,

    isAllowed: url =>
      !(s.robotsDisallow || []).includes(url)
  };
}
`;

// =====================================
// 4. MOCK CHEERIO
// =====================================

const cheerioMock = `
export function load(html) {
  const matches = [
    ...html.matchAll(
      /<a\\s+[^>]*href=["']([^"']+)["']/gi
    )
  ];

  return selector => {
    if (selector === 'a[href]') {
      return {
        each: cb =>
          matches.forEach(
            (m, i) => cb(i, {href: m[1]})
          )
      };
    }

    return {
      attr: name =>
        name === 'href'
          ? selector.href
          : undefined
    };
  };
}
`;

// =====================================
// 5. MOCK HTTP FETCH
// =====================================

const fetchMock = `
import {
  readFileSync,
  appendFileSync
} from 'node:fs';

const s = JSON.parse(
  readFileSync(
    process.env.DA05_TEST_SCENARIO,
    'utf8'
  )
);

const log = url =>
  appendFileSync(
    process.env.DA05_TEST_TRACE,
    JSON.stringify({
      event: 'HTTP',
      url
    }) + '\\n'
  );

globalThis.fetch = async (input) => {
  const url = String(input);
  log(url);

  // robots.txt giả.
  if (
    url ===
    'https://www.dienmayxanh.com/robots.txt'
  ) {
    return new Response(
      'User-agent: *\\nAllow: /\\n',
      {
        status: s.robotsStatus || 200,
        headers: {
          'content-type': 'text/plain'
        }
      }
    );
  }

  const page = (s.pages || {})[url];

  if (!page) {
    throw Error('UNMOCKED_HTTP: ' + url);
  }

  if (page.networkError) {
    throw Error('MOCK_NETWORK_FAILED');
  }

  return new Response(
    page.body ??
      '<html><title>OK</title></html>',
    {
      status: page.status || 200,
      headers: {
        'content-type':
          page.contentType ||
          'text/html; charset=utf-8'
      }
    }
  );
};
`;

// =====================================
// 6. HÀM CHẠY TEST CASE
// =====================================

function runCase({
  seeds = [A],
  pages = {[A]: {body: HTML}},
  args = [],
  maxPages = seeds.length,
  existing = [],
  robotsDisallow = [],
  robotsStatus,
  dbInsertError = false,
  connectError = false,
  maxBytes = 5000000,
} = {}) {
  // Mỗi test dùng một thư mục tạm.
  const root = mkdtempSync(
    join(tmpdir(), 'da05-offline-test-')
  );

  try {
    mkdirSync(
      join(root, 'node_modules'),
      {recursive: true}
    );

    writeFileSync(
      join(root, 'package.json'),
      '{"type":"module"}'
    );

    // Copy crawler thật sang thư mục test.
    copyFileSync(
      crawlerSource,
      join(root, 'crawl.mjs')
    );

    // Thay thư viện bằng mock.
    putModule(root, 'pg', pgMock);
    putModule(root, 'robots-parser', robotsMock);
    putModule(root, 'cheerio', cheerioMock);

    putModule(
      root,
      'dotenv',
      'export default {};',
      {
        exports: {
          './config': './index.js'
        }
      }
    );

    const configFile = join(root, 'sources.json');
    const scenarioFile = join(root, 'scenario.json');
    const dbFile = join(root, 'test-db.json');
    const traceFile = join(root, 'trace.jsonl');
    const reportFile = join(root, 'report.json');
    const seedsFile = join(root, 'urls.txt');

    // Seed URLs giả.
    writeFileSync(
      seedsFile,
      seeds.join('\n') + '\n'
    );

    // DB giả chứa các URL đã tồn tại.
    writeFileSync(
      dbFile,
      JSON.stringify(
        existing.map((url, i) => ({
          id: i + 1,
          nguon: 'DIENMAYXANH_VAO_BEP',
          url_nguon: url,
          html: HTML
        }))
      )
    );

    writeFileSync(traceFile, '');

    // Kịch bản HTTP và DB cho test.
    writeFileSync(
      scenarioFile,
      JSON.stringify({
        pages,
        robotsDisallow,
        robotsStatus,
        dbInsertError,
        connectError
      })
    );

    writeFileSync(
      join(root, 'fetch-mock.mjs'),
      fetchMock
    );

    // Cấu hình sources.json mới,
    // không còn trường phê duyệt.
    writeFileSync(
      configFile,
      JSON.stringify({
        nguon: 'DIENMAYXANH_VAO_BEP',
        base_url: BASE,
        seed_file: seedsFile,
        max_pages: maxPages,
        giay_phep: null
      })
    );

    // Chạy crawler trong tiến trình riêng.
    // pathToFileURL sửa lỗi đường dẫn Windows.
    const proc = spawnSync(
      process.execPath,
      [
        '--import',

        pathToFileURL(
          join(root, 'fetch-mock.mjs')
        ).href,

        join(root, 'crawl.mjs'),

        ...args
      ],
      {
        cwd: root,
        encoding: 'utf8',
        timeout: 20000,

        env: {
          ...process.env,

          CRAWLER_SOURCES_FILE: configFile,
          CRAWLER_REPORT_FILE: reportFile,

          // Địa chỉ giả, không phải DB thật.
          CRAWLER_DATABASE_URL:
            'postgresql://mock-only/da05',

          CRAWLER_TIMEOUT_MS: '3000',
          CRAWLER_MAX_BYTES: String(maxBytes),
          CRAWLER_MIN_DELAY_MS: '2000',

          DA05_TEST_SCENARIO: scenarioFile,
          DA05_TEST_DB: dbFile,
          DA05_TEST_TRACE: traceFile
        }
      }
    );

    // Nếu tiến trình không tạo báo cáo,
    // hiển thị lỗi thật thay vì ENOENT.
    if (!existsSync(reportFile)) {
      throw new Error(
        `Crawler mock failed before generating report.json\n` +
        `Exit status: ${proc.status}\n` +
        `Spawn error: ${proc.error?.message || 'none'}\n` +
        `STDERR:\n${proc.stderr || '(empty)'}\n` +
        `STDOUT:\n${proc.stdout || '(empty)'}`
      );
    }

    return {
      proc,

      report: JSON.parse(
        readFileSync(reportFile, 'utf8')
      ),

      db: JSON.parse(
        readFileSync(dbFile, 'utf8')
      ),

      trace: readFileSync(traceFile, 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map(JSON.parse)
    };
  } finally {
    rmSync(root, {
      recursive: true,
      force: true
    });
  }
}

// =====================================
// 7. CÁC TEST TỰ ĐỘNG
// =====================================

test(
  'Dry-run không kết nối hoặc ghi DB20',
  () => {
    const {proc, report, db, trace} = runCase({
      args: ['--dry-run']
    });

    assert.equal(proc.status, 0, proc.stderr);
    assert.equal(report.counts.preview_ok, 1);
    assert.equal(report.counts.saved, 0);
    assert.equal(db.length, 0);

    assert.equal(
      trace.some(x => x.event.startsWith('DB_')),
      false
    );
  }
);

test(
  'Robots chặn URL thì không gửi HTTP',
  () => {
    const {proc, report, trace} = runCase({
      robotsDisallow: [A]
    });

    assert.equal(proc.status, 0, proc.stderr);
    assert.equal(report.counts.skipped_robots, 1);
    assert.equal(report.counts.attempted, 0);

    assert.equal(
      trace.some(
        x => x.event === 'HTTP' && x.url === A
      ),
      false
    );
  }
);

for (const status of [403, 429, 500]) {
  test(
    `HTTP ${status}: crawler dừng và báo lỗi`,
    () => {
      const {proc, report, db} = runCase({
        pages: {
          [A]: {
            status,
            body: 'Blocked'
          }
        }
      });

      assert.equal(proc.status, 1);
      assert.equal(report.counts.blocked, 1);

      assert.match(
        report.stop_reason,
        new RegExp(
          `SOURCE_BLOCKED_HTTP_${status}`
        )
      );

      assert.equal(db.length, 0);
    }
  );
}

test(
  'DB20 INSERT lỗi thì crawler dừng',
  () => {
    const {proc, report, db, trace} = runCase({
      dbInsertError: true
    });

    assert.equal(proc.status, 1);
    assert.equal(report.counts.failed, 1);

    assert.match(
      report.stop_reason,
      /DB20_OPERATION_FAILED.*MOCK_INSERT_FAILED/
    );

    assert.equal(db.length, 0);

    assert.equal(
      trace.filter(x => x.event === 'DB_INSERT').length,
      1
    );
  }
);

test(
  'URL đã tồn tại thì không INSERT lại',
  () => {
    const {proc, report, db, trace} = runCase({
      existing: [A]
    });

    assert.equal(proc.status, 0, proc.stderr);
    assert.equal(report.counts.skipped_existing, 1);
    assert.equal(report.counts.saved, 0);
    assert.equal(db.length, 1);

    assert.equal(
      trace.filter(x => x.event === 'DB_INSERT').length,
      0
    );
  }
);

test(
  'URL mới được INSERT HTML một lần',
  () => {
    const {proc, report, db, trace} = runCase();

    assert.equal(proc.status, 0, proc.stderr);
    assert.equal(report.counts.saved, 1);
    assert.equal(db.length, 1);
    assert.equal(db[0].url_nguon, A);
    assert.equal(db[0].html, HTML);

    assert.equal(
      trace.filter(x => x.event === 'DB_INSERT').length,
      1
    );
  }
);

test(
  'Seed đã tồn tại vẫn discover được URL mới',
  () => {
    const linked = HTML.replace(
      '</body>',
      `<a href="${B}">Ca kho</a></body>`
    );

    const {proc, report, db} = runCase({
      seeds: [A],
      existing: [A],
      maxPages: 2,
      args: ['--discover'],

      pages: {
        [A]: {body: linked},
        [B]: {body: HTML}
      }
    });

    assert.equal(proc.status, 0, proc.stderr);
    assert.equal(report.counts.discovered_new, 1);
    assert.equal(report.counts.skipped_existing, 1);
    assert.equal(report.counts.saved, 1);
    assert.equal(db.length, 2);
    assert.equal(db[1].url_nguon, B);
  }
);

test(
  'HTTP 404 được bỏ qua và không INSERT',
  () => {
    const {proc, report, db} = runCase({
      pages: {
        [A]: {status: 404}
      }
    });

    assert.equal(proc.status, 0, proc.stderr);
    assert.equal(report.counts.skipped_404, 1);
    assert.equal(report.counts.saved, 0);
    assert.equal(db.length, 0);
  }
);

test(
  'Không đọc được robots.txt thì dừng',
  () => {
    const {proc, report, trace} = runCase({
      robotsStatus: 403
    });

    assert.equal(proc.status, 1);

    assert.match(
      report.stop_reason,
      /ROBOTS_UNAVAILABLE_HTTP_403/
    );

    assert.equal(
      trace.some(
        x => x.event === 'HTTP' && x.url === A
      ),
      false
    );
  }
);

test(
  'HTTP 429 không truy cập URL tiếp theo',
  () => {
    const {proc, report, db, trace} = runCase({
      seeds: [A, B],

      pages: {
        [A]: {status: 429},
        [B]: {body: HTML}
      }
    });

    assert.equal(proc.status, 1);
    assert.equal(report.counts.attempted, 1);
    assert.equal(report.counts.blocked, 1);

    assert.match(
      report.stop_reason,
      /SOURCE_BLOCKED_HTTP_429/
    );

    assert.equal(
      trace.some(
        x => x.event === 'HTTP' && x.url === B
      ),
      false
    );

    assert.equal(db.length, 0);
  }
);

test(
  'Discover-only tìm URL nhưng không ghi DB',
  () => {
    const linked = HTML.replace(
      '</body>',
      `<a href="${B}">Ca kho</a></body>`
    );

    const {proc, report, db, trace} = runCase({
      seeds: [A],
      args: ['--discover-only'],
      maxPages: 2,

      pages: {
        [A]: {body: linked},
        [B]: {body: HTML}
      }
    });

    assert.equal(proc.status, 0, proc.stderr);
    assert.equal(report.dry_run, true);
    assert.equal(report.discover, true);
    assert.equal(report.counts.discovered_new, 1);
    assert.equal(report.counts.preview_ok, 2);
    assert.equal(db.length, 0);

    assert.equal(
      trace.some(x => x.event.startsWith('DB_')),
      false
    );
  }
);

for (const [name, page, reason] of [
  ['redirect', {status: 302}, /UNEXPECTED_STATUS_OR_REDIRECT_302/],
  ['non HTML', {contentType: 'application/json'}, /NON_HTML_RESPONSE/],
  ['empty HTML', {body: '   '}, /EMPTY_HTML/],
  ['challenge page', {body: '<title>Access denied</title>'}, /SOURCE_BLOCKED_CHALLENGE_PAGE/],
  ['network failure', {networkError: true}, /HTTP_NETWORK_ERROR/],
]) {
  test(name + ' stops before the next URL without saving', () => {
    const {proc, report, db, trace} = runCase({seeds: [A, B], pages: {[A]: page, [B]: {body: HTML}}});
    assert.equal(proc.status, 1);
    assert.match(report.stop_reason, reason);
    assert.equal(db.length, 0);
    assert.equal(trace.some(x => x.event === 'HTTP' && x.url === B), false);
  });
}

test('database connection failure is counted and no article is requested', () => {
  const {proc, report, trace} = runCase({connectError: true});
  assert.equal(proc.status, 1);
  assert.match(report.stop_reason, /MOCK_CONNECT_FAILED/);
  assert.equal(report.counts.failed, 1);
  assert.equal(trace.some(x => x.event === 'HTTP' && x.url === A), false);
});

test('oversized HTML stops without saving', () => {
  const {proc, report, db} = runCase({maxBytes: 10});
  assert.equal(proc.status, 1);
  assert.match(report.stop_reason, /BODY_TOO_LARGE/);
  assert.equal(db.length, 0);
});

test('canonical seed duplicates produce one saved record', () => {
  const {proc, report, db} = runCase({seeds: [A, A + '?ref=test#fragment']});
  assert.equal(proc.status, 0, proc.stderr);
  assert.equal(report.counts.seed_urls, 1);
  assert.equal(report.counts.saved, 1);
  assert.equal(db.length, 1);
});
