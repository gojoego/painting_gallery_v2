import assert from 'node:assert/strict';

// Reuse the parser bundled with the installed Next.js version.
import parser from 'next/dist/compiled/node-html-parser/index.js';

const expected = process.argv[2];
assert.ok(expected, 'Pass the saved display name as the first argument');
const base = 'http://127.0.0.1:' + (process.env.PORT || 3000);

async function checkPage(path) {
  const response = await fetch(base + path);
  assert.equal(response.status, 200, path);
  const document = parser.parse(await response.text());
  for (const element of document.querySelectorAll('script, style, template')) {
    element.remove();
  }
  for (const tag of ['title', 'header', 'footer']) {
    const content = document.querySelector(tag)?.text;
    assert.ok(content?.includes(expected), path + ' missing name in ' + tag);
  }
  // Next can stream completed sections after the initial main element.
  const main = document.querySelectorAll('section.hero, section.artist-note, section.page-section')
    .map(section => section.text).join('\n');
  if (path === '/' || path.startsWith('/gallery/')) {
    assert.ok(main.includes(expected.toUpperCase()), path + ' missing artist credit');
  }
  if (path === '/about' || path === '/') assert.ok(main.includes(expected), path);
  console.log('Passed', path.startsWith('/gallery/') ? 'artwork detail' : path);
  return document;
}

await checkPage('/');
const about = await checkPage('/about');
const expectedBio = process.env.EXPECTED_BIOGRAPHY;
if (expectedBio !== undefined) {
  const bio = about.querySelector('section.about .artist-biography');
  if (expectedBio) {
    assert.ok(bio && bio.text === expectedBio, 'Saved biography differs from About text');
    assert.equal(bio.querySelectorAll("*").length, 0, 'Biography must contain only text');
  } else {
    assert.ok(!bio, 'Empty biography should be omitted');
  }
  console.log('Biography passed');
}
const gallery = await checkPage('/gallery');
const detail = gallery.querySelectorAll('a[href]')
  .map(link => link.getAttribute('href'))
  .find(href => /^\/gallery\/[a-f0-9-]+$/.test(href));
if (detail) await checkPage(detail);
else console.log('Skipped artwork detail — no published link found');
await checkPage('/');
for (const path of ['/admin', '/admin/profile']) {
  const response = await fetch(base + path, { redirect: 'manual' });
  if (response.status === 307) {
    assert.equal(new URL(response.headers.get('location'), base).pathname, '/admin/login');
  } else {
    // A redirect after streaming starts is encoded in the response body.
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /NEXT_REDIRECT;replace;\/admin\/login;307;|url=\/admin\/login/);
    assert.doesNotMatch(html, /name="display_name"|name="biography"|Create a painting/);
  }
  console.log('Signed-out redirect passed', path);
}
