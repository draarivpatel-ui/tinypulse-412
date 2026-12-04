import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = ['test', 'tests'].includes(path.basename(here)) ? path.resolve(here, '..') : here;
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

function printBlocks(css) {
  const blocks = [];
  const re = /@media\s+(?:only\s+)?print\b[^{]*\{/gi;
  for (const match of css.matchAll(re)) {
    const start = match.index + match[0].length;
    let depth = 1;
    let end = start;
    while (end < css.length && depth > 0) {
      if (css[end] === '{') depth += 1;
      if (css[end] === '}') depth -= 1;
      end += 1;
    }
    blocks.push(css.slice(start, end - 1));
  }
  return blocks.join('\n');
}

test('static accessibility and print integrity', () => {
  const sources = [
  "style.css"
  ].map(read);
  const printCss = printBlocks(sources.join('\n'));
  assert.notEqual(printCss, '', 'an @media print block is present');
  assert.match(printCss, /@page/, 'print block defines page margins');
  assert.match(printCss, /background:\s*(?:#fff|#ffffff|white)\b/, 'print resets ink-heavy surfaces to white paper');
  assert.match(printCss, /color:\s*(?:#111|#111111|black)\b/, 'print resets text to dark ink');
  assert.match(printCss, /button[\s\S]*display:\s*none !important/, 'print hides interactive buttons');
  assert.match(printCss, /max-height:\s*none !important/, 'print keeps scrollable content unclipped');
  assert.match(printCss, /overflow:\s*visible !important/, 'print makes clipped overflow visible');

  const readme = read('README.md');
  assert.match(readme, /test\.js`, `batch6-hardening\.test\.mjs`, and `static-integrity\.test\.mjs`/, 'README names every Node test file');
  assert.match(readme, /node --test\n/, 'README test command runs the complete Node suite, not only test.js');
  assert.match(readme, /static-integrity\.test\.mjs\s+# Static print/, 'README repository map lists the static regression file');
});

test('social preview card points at the committed 1200x630 PNG', () => {
  const html = read('index.html');
  const preview = 'docs/og-preview.png';
  const imageUrl = 'https://aariv.xyz/tinypulse-412/' + preview;
  const metaContent = (kind, name) => {
    const tag = html.match(new RegExp(`<meta\\b(?=[^>]*\\b${kind}="${name}")[^>]*>`, 'i'));
    const content = tag && tag[0].match(/\bcontent="([^"]+)"/i);
    return content && content[1];
  };
  assert.equal(metaContent('property', 'og:image'), imageUrl);
  assert.equal(metaContent('name', 'twitter:image'), imageUrl);
  assert.equal(metaContent('name', 'twitter:card'), 'summary_large_image');
  assert.equal(metaContent('property', 'og:image:width'), '1200');
  assert.equal(metaContent('property', 'og:image:height'), '630');
  // Pages publishes the repository root, so the URL path is the committed file path.
  assert.equal(new URL(imageUrl).pathname, '/tinypulse-412/' + preview);

  const png = readFileSync(path.join(root, preview));
  assert.ok(png.length > 1000, 'preview image is present and not a stub');
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], 'png signature');
  assert.equal(png.toString('ascii', 12, 16), 'IHDR', 'first chunk is IHDR');
  assert.equal(png.readUInt32BE(16), 1200, 'width');
  assert.equal(png.readUInt32BE(20), 630, 'height');
  assert.equal(png.toString('ascii', png.length - 8, png.length - 4), 'IEND', 'png is complete');
});
