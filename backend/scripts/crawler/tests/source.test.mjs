import test from 'node:test';
import assert from 'node:assert/strict';
import robotsParser from 'robots-parser';
import { canonicalRecipe, discoverLinks, validSource, boundedText } from '../crawl.mjs';

const base = 'https://www.dienmayxanh.com';
const article = `${base}/vao-bep/cach-lam-pho-bo-12345`;

test('real URL/HTML parser preserves source and removes tracking duplicates', () => {
  assert.equal(canonicalRecipe(article + '?tracking=1#part'), article);
  assert.equal(canonicalRecipe('https://attacker.test/vao-bep/cach-lam-pho-bo-12345'), null);
  assert.equal(canonicalRecipe('https://user:password@www.dienmayxanh.com/vao-bep/cach-lam-pho-bo-12345'), null);
  assert.deepEqual(discoverLinks(`<a href="${article}?x=1">A</a><a href="${article}#x">B</a><a href="https://attacker.test/vao-bep/cach-lam-pho-bo-12345">C</a>`, base), [article]);
});

test('real robots parser enforces disallow and crawl delay for our agent', () => {
  const robots = robotsParser(base + '/robots.txt', 'User-agent: *\nDisallow: /vao-bep/\nCrawl-delay: 8\n');
  assert.equal(robots.isAllowed(article, 'HomNayAnGi-Crawler/1.0'), false);
  assert.equal(robots.getCrawlDelay('HomNayAnGi-Crawler/1.0'), 8);
});

test('unknown license stays NULL; known source/license remain unchanged', () => {
  const cfg = {nguon: 'DIENMAYXANH_VAO_BEP', base_url: base, giay_phep: null};
  assert.equal(validSource(cfg), true);
  assert.equal(cfg.giay_phep, null);
  assert.equal(validSource({...cfg, giay_phep: 'Known terms reference'}), true);
  assert.equal(validSource({...cfg, giay_phep: ' '}), false);
  assert.equal(validSource({...cfg, base_url: 'https://attacker.test'}), false);
});

test('stream size limits and UTF-8 contents are enforced without network', async () => {
  const html = '<h1>Phở bò</h1>';
  assert.equal(await boundedText(new Response(html), 100), html);
  await assert.rejects(boundedText(new Response(html), 4), /BODY_TOO_LARGE/);
  await assert.rejects(boundedText(new Response(html, {headers: {'content-length': '999'}}), 100), /BODY_TOO_LARGE/);
});
