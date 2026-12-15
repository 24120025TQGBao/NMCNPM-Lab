
import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import { realpathSync } from 'node:fs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import pg from 'pg';
import robotsParser from 'robots-parser';
import * as cheerio from 'cheerio';

const { Client } = pg;

const args = new Set(process.argv.slice(2));

const dryRun =
  args.has('--dry-run') ||
  args.has('--discover-only');

const discover =
  args.has('--discover') ||
  args.has('--discover-only');

const userAgent =
  process.env.CRAWLER_USER_AGENT ||
  'HomNayAnGi-Crawler/1.0';

const configPath = resolve(
  process.env.CRAWLER_SOURCES_FILE ||
  './scripts/crawler/sources.json'
);

const reportPath = resolve(
  process.env.CRAWLER_REPORT_FILE ||
  './scripts/crawler/reports/da05-report.json'
);

const timeoutMs = Number(
  process.env.CRAWLER_TIMEOUT_MS || 20000
);

const maxBytes = Number(
  process.env.CRAWLER_MAX_BYTES || 5000000
);

const minDelayMs = Number(
  process.env.CRAWLER_MIN_DELAY_MS || 3000
);

const allowedOrigin = 'https://www.dienmayxanh.com';

// Mã bài viết Điện Máy Xanh dài 4–6 chữ số.
const articlePattern =
  /^\/vao-bep\/[^/?#]+-\d{4,6}$/i;

// =====================================
// 1. CHUẨN HÓA URL
// =====================================

export function canonicalRecipe(raw, base = allowedOrigin) {
  let url;

  try {
    url = new URL(raw, base);
  } catch {
    return null;
  }

  if (
    url.origin !== allowedOrigin ||
    url.username ||
    url.password ||
    url.pathname.startsWith('/vao-bep/xem-truoc') ||
    !articlePattern.test(url.pathname)
  ) {
    return null;
  }

  // Bỏ query và hash, giữ nguyên đường dẫn.
  return `${url.origin}${url.pathname.replace(/\/$/, '')}`;
}

// =====================================
// 2. KHÁM PHÁ URL CÔNG THỨC
// =====================================

function isLikelyRecipeUrl(url) {
  const slug = new URL(url)
    .pathname
    .split('/')
    .at(-1)
    .replace(/-\d{4,6}$/, '');

  // Hỗ trợ:
  // cach-lam-...
  // cach-nau-...
  // 2-cach-lam-...
  // 3-cach-nau-...

  return /^(?:\d+-)?cach-(lam|nau|kho|rang|rim|chien|xao|hap|nuong|luoc|om)-/.test(slug);
}

export function discoverLinks(html, currentUrl) {
  const $ = cheerio.load(html);
  const found = new Set();

  $('a[href]').each((_, element) => {
    const url = canonicalRecipe(
      $(element).attr('href'),
      currentUrl
    );

    if (url && isLikelyRecipeUrl(url)) {
      found.add(url);
    }
  });

  return [...found];
}

// =====================================
// 3. KIỂM TRA NGUỒN HỢP LỆ
// =====================================

// Không yêu cầu các trường phê duyệt trong JSON.
// Chỉ kiểm tra crawler đang sử dụng đúng nguồn.

export function validSource(cfg) {
  return (
    cfg.nguon === 'DIENMAYXANH_VAO_BEP' &&
    cfg.base_url === allowedOrigin &&
    (
      cfg.giay_phep == null ||
      (
        typeof cfg.giay_phep === 'string' &&
        cfg.giay_phep.trim().length > 0
      )
    )
  );
}

// =====================================
// 4. ĐỌC HTTP RESPONSE CÓ GIỚI HẠN
// =====================================

export async function boundedText(response, limit = maxBytes) {
  const declared = Number(
    response.headers.get('content-length')
  );

  if (Number.isFinite(declared) && declared > limit) {
    await response.body?.cancel().catch(() => {});
    throw Error('BODY_TOO_LARGE');
  }

  if (!response.body) {
    throw Error('EMPTY_BODY');
  }

  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();

      if (done) break;

      size += value.byteLength;

      if (size > limit) {
        throw Error('BODY_TOO_LARGE');
      }

      chunks.push(Buffer.from(value));
    }
  } finally {
    await reader.cancel().catch(() => {});
  }

  const contentType =
    response.headers.get('content-type') || '';

  const charset =
    /charset\s*=\s*["']?([\w-]+)/i
      .exec(contentType)?.[1] || 'utf-8';

  return new TextDecoder(
    charset,
    { fatal: true }
  ).decode(Buffer.concat(chunks));
}

// =====================================
// 5. GỬI HTTP REQUEST
// =====================================

async function httpGet(url, accept = 'text/html') {
  return fetch(url, {
    method: 'GET',
    redirect: 'manual',
    signal: AbortSignal.timeout(timeoutMs),

    headers: {
      'User-Agent': userAgent,
      'Accept-Language': 'vi-VN,vi;q=0.9',
      'Accept': accept
    }
  });
}

// =====================================
// 6. ĐỌC ROBOTS.TXT
// =====================================

async function readRobots() {
  const url = `${allowedOrigin}/robots.txt`;

  const response = await httpGet(
    url,
    'text/plain'
  );

  if (response.status !== 200) {
    throw Error(
      `ROBOTS_UNAVAILABLE_HTTP_${response.status}`
    );
  }

  const text = await boundedText(
    response,
    500000
  );

  return robotsParser(url, text);
}

// =====================================
// 7. GHI NHẬN LỖI
// =====================================

function addError(report, url, reason) {
  report.errors.push({
    url,
    reason
  });
}

// =====================================
// 8. CRAWLER CHÍNH
// =====================================

async function main() {

  // -------------------------------------
  // 8.1. KIỂM TRA CẤU HÌNH
  // -------------------------------------

  if (
    ![timeoutMs, maxBytes, minDelayMs]
      .every(Number.isFinite) ||
    timeoutMs <= 0 ||
    maxBytes <= 0 ||
    minDelayMs < 2000
  ) {
    throw Error('INVALID_CRAWLER_LIMITS');
  }

  const cfg = JSON.parse(
    await readFile(configPath, 'utf8')
  );

  if (!validSource(cfg)) {
    throw Error('INVALID_CRAWLER_SOURCE');
  }

  if (
    !Number.isInteger(cfg.max_pages) ||
    cfg.max_pages < 1 ||
    cfg.max_pages > 200
  ) {
    throw Error('INVALID_MAX_PAGES');
  }

  if (
    typeof cfg.seed_file !== 'string' ||
    !cfg.seed_file.trim()
  ) {
    throw Error('SEED_FILE_REQUIRED');
  }

  // -------------------------------------
  // 8.2. ĐỌC SEED URL
  // -------------------------------------

  const seeds = (
    await readFile(
      resolve(cfg.seed_file),
      'utf8'
    )
  )
    .split(/\r?\n/)
    .map(x => x.trim())
    .filter(
      x => x && !x.startsWith('#')
    );

  if (!seeds.length) {
    throw Error('EMPTY_SEEDS');
  }

  // Hàng đợi duyệt theo BFS.
  const queue = [];

  // Set chống URL trùng trong cùng lượt chạy.
  const queued = new Set();

  for (const raw of seeds) {
    const url = canonicalRecipe(raw);

    if (!url) {
      throw Error(
        `INVALID_SEED_URL: ${raw}`
      );
    }

    if (!queued.has(url)) {
      queued.add(url);
      queue.push(url);
    }
  }

  // -------------------------------------
  // 8.3. KHỞI TẠO BÁO CÁO
  // -------------------------------------

  const report = {
    started_at: new Date().toISOString(),
    finished_at: null,

    source: cfg.nguon,
    dry_run: dryRun,
    discover,

    counts: {
      seed_urls: queued.size,
      discovered_new: 0,
      attempted: 0,
      saved: 0,
      preview_ok: 0,
      skipped_robots: 0,
      skipped_404: 0,
      blocked: 0,
      failed: 0,
      skipped_existing: 0
    },

    saved_urls: [],
    discovered_urls: [],
    errors: [],
    stop_reason: null
  };

  let client = null;

  try {

    // -------------------------------------
    // 8.4. KIỂM TRA ROBOTS.TXT
    // -------------------------------------

    const robots = await readRobots();

    const crawlDelaySeconds = Number(
      robots.getCrawlDelay(userAgent) || 0
    );

    const waitMs = Math.max(
      minDelayMs,
      crawlDelaySeconds * 1000
    );

    if (
      !Number.isFinite(waitMs) ||
      waitMs > 60000
    ) {
      throw Error(
        'CRAWL_DELAY_REVIEW_REQUIRED'
      );
    }

    // -------------------------------------
    // 8.5. KẾT NỐI DB20
    // -------------------------------------

    // Chỉ kết nối DB khi không phải dry-run.

    if (!dryRun) {
      if (!process.env.CRAWLER_DATABASE_URL) {
        throw Error(
          'MISSING_CRAWLER_DATABASE_URL'
        );
      }

      client = new Client({
        connectionString:
          process.env.CRAWLER_DATABASE_URL,

        connectionTimeoutMillis: 10000
      });

      await client.connect();
    }

    // -------------------------------------
    // 8.6. DUYỆT CÁC URL
    // -------------------------------------

    let previousRequestAt = Date.now(); // robots.txt is also a request to this origin.
    let processed = 0;

    for (
      let index = 0;
      index < queue.length &&
      processed < cfg.max_pages;
      index++
    ) {
      const url = queue[index];

      processed++;

      // -----------------------------------
      // KIỂM TRA ROBOTS CHO TỪNG URL
      // -----------------------------------

      if (
        robots.isAllowed(
          url,
          userAgent
        ) !== true
      ) {
        report.counts.skipped_robots++;

        addError(
          report,
          url,
          'ROBOTS_DISALLOW'
        );

        continue;
      }

      // -----------------------------------
      // GIỚI HẠN TỐC ĐỘ REQUEST
      // -----------------------------------

      const elapsed =
        Date.now() - previousRequestAt;

      if (elapsed < waitMs) {
        await sleep(waitMs - elapsed);
      }

      previousRequestAt = Date.now();

      report.counts.attempted++;

      // -----------------------------------
      // TẢI HTML
      // -----------------------------------

      let response;

      try {
        response = await httpGet(url);
      } catch (error) {
        report.counts.failed++;

        throw Error(
          `HTTP_NETWORK_ERROR ${url}: ${error.message}`
        );
      }

      // -----------------------------------
      // DỪNG NẾU BỊ NGUỒN CHẶN
      // -----------------------------------

      if (
        [401, 403, 429].includes(response.status) ||
        response.status >= 500
      ) {
        report.counts.blocked++;

        throw Error(
          `SOURCE_BLOCKED_HTTP_${response.status}: ${url}`
        );
      }

      // -----------------------------------
      // BỎ QUA HTTP 404
      // -----------------------------------

      if (response.status === 404) {
        report.counts.skipped_404++;

        addError(
          report,
          url,
          'HTTP_404'
        );

        continue;
      }

      // -----------------------------------
      // KHÔNG TỰ THEO REDIRECT
      // -----------------------------------

      if (response.status !== 200) {
        report.counts.failed++;

        throw Error(
          `UNEXPECTED_STATUS_OR_REDIRECT_${response.status}: ${url}`
        );
      }

      // -----------------------------------
      // KIỂM TRA CONTENT TYPE
      // -----------------------------------

      const mime = (
        response.headers.get(
          'content-type'
        ) || ''
      ).toLowerCase();

      if (
        !mime.includes('text/html') &&
        !mime.includes('application/xhtml+xml')
      ) {
        report.counts.failed++;

        throw Error(
          `NON_HTML_RESPONSE: ${url}`
        );
      }

      // -----------------------------------
      // ĐỌC HTML
      // -----------------------------------

      let html;

      try {
        html = await boundedText(response);
      } catch (error) {
        report.counts.failed++;

        throw Error(
          `HTML_READ_FAILED ${url}: ${error.message}`
        );
      }

      if (!html.trim()) {
        report.counts.failed++;

        throw Error(
          `EMPTY_HTML: ${url}`
        );
      }

      // -----------------------------------
      // PHÁT HIỆN CAPTCHA / CHẶN BOT
      // -----------------------------------

      if (
        /<title[^>]*>\s*(?:access denied|captcha|robot check|truy cập bị từ chối)[^<]*<\/title>/i
          .test(html)
      ) {
        report.counts.blocked++;

        throw Error(
          `SOURCE_BLOCKED_CHALLENGE_PAGE: ${url}`
        );
      }

      // -----------------------------------
      // 8.7. KIỂM TRA TRÙNG VÀ LƯU DB20
      // -----------------------------------

      // DA05 chỉ lưu HTML thô.
      // Không bóc tách nguyên liệu/công thức.

      let action = 'PREVIEW';

      if (dryRun) {

        // Dry-run không truy vấn hoặc ghi DB.
        report.counts.preview_ok++;

      } else {

        try {

          // Kiểm tra URL đã tồn tại chưa.
          const existing = await client.query(
            `SELECT id
             FROM app_private.du_lieu_tho
             WHERE nguon = $1
               AND url_nguon = $2
             LIMIT 1`,
            [
              cfg.nguon,
              url
            ]
          );

          if (existing.rowCount > 0) {

            // URL đã tồn tại.
            // Không tạo bản ghi mới.

            report.counts.skipped_existing++;

            action = 'SKIPPED_EXISTING';

          } else {

            // URL chưa tồn tại.
            // Lưu HTML thô vào DB20.

            const { rows } = await client.query(
              `INSERT INTO app_private.du_lieu_tho
               (
                 nguon,
                 url_nguon,
                 loai_noi_dung,
                 noi_dung_tho,
                 ngay_thu_thap,
                 giay_phep
               )
               VALUES ($1, $2, 'HTML', $3, $4, $5)
               RETURNING id`,
              [
                cfg.nguon,
                url,
                html,
                new Date(),
                cfg.giay_phep ?? null
              ]
            );

            report.counts.saved++;

            report.saved_urls.push({
              id: String(rows[0].id),
              url
            });

            action = 'SAVED';
          }

        } catch (error) {

          report.counts.failed++;

          throw Error(
            `DB20_OPERATION_FAILED: ${error.message}`
          );
        }
      }

      console.log(
        `[${action}] ${url}`
      );

      // -----------------------------------
      // 8.8. KHÁM PHÁ THÊM URL
      // -----------------------------------

      // Dù URL đã tồn tại trong DB20,
      // vẫn tìm URL mới từ HTML hiện tại.

      if (discover) {

        const links = discoverLinks(
          html,
          url
        );

        for (const next of links) {

          if (
            !queued.has(next) &&
            queued.size < 3000
          ) {
            queued.add(next);
            queue.push(next);

            report.counts.discovered_new++;

            report.discovered_urls.push(next);
          }
        }
      }
    }

  } catch (error) {

    // -------------------------------------
    // 8.9. LƯU LÝ DO DỪNG
    // -------------------------------------

    if (report.counts.failed === 0 && report.counts.blocked === 0) {
      report.counts.failed++;
    }

    report.stop_reason =
      error.message || String(error);

    addError(
      report,
      null,
      report.stop_reason
    );

    process.exitCode = 1;

  } finally {

    // -------------------------------------
    // 8.10. ĐÓNG DB VÀ XUẤT BÁO CÁO
    // -------------------------------------

    if (client) {
      await client.end().catch(() => {});
    }

    report.finished_at =
      new Date().toISOString();

    await mkdir(
      dirname(reportPath),
      { recursive: true }
    );

    await writeFile(
      reportPath,
      JSON.stringify(report, null, 2) + '\n',
      'utf8'
    );

    console.log(
      'REPORT:',
      reportPath,
      JSON.stringify(report.counts)
    );

    if (report.stop_reason) {
      console.error(
        'STOPPED:',
        report.stop_reason
      );
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) main().catch(error => {
  console.error(
    'CONFIG_ERROR:',
    error.message || error
  );

  process.exitCode = 1;
});
