import assert from 'node:assert/strict';

const expected = process.argv[2];
assert.ok(expected, 'Pass the saved display name as the first argument');
const base = 'http://127.0.0.1:' + (process.env.PORT || 3000);

async function checkPage(path) {
  const response = await fetch(base + path);
  assert.equal(response.status, 200, path);
  const html = (await response.text()).replaceAll('<!-- -->', '')
    .replaceAll('&amp;', '&').replaceAll('&#x27;', "'").replaceAll('&quot;', '"')
    .replaceAll('&lt;', '<').replaceAll('&gt;', '>');
  for (const tag of ['title', 'header', 'footer']) {
    const content = html.split('<' + tag + '>')[1]?.split('</' + tag + '>')[0];
    assert.ok(content?.includes(expected), path + ' missing name in ' + tag);
  }
  // Next can stream completed sections after the initial main element.
  const main = html.replace(/<script[^>]*>.*?<\/script>/gs, '')
    .match(/<section class="(?:hero|artist-note|page-section)[^"]*">.*?<\/section>/gs)?.join('');
  if (path === '/' || path.startsWith('/gallery/')) {
    assert.ok(main?.includes(expected.toUpperCase()), path + ' missing artist credit');
  }
  if (path === '/about' || path === '/') assert.ok(main?.includes(expected), path);
  console.log('Passed', path);
  return html;
}

await checkPage('/');
await checkPage('/about');
const gallery = await checkPage('/gallery');
const detail = gallery.match(/href="(\/gallery\/[a-f0-9-]+)"/)?.[1];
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
    assert.doesNotMatch(html, /name="display_name"|Create a painting/);
  }
  console.log('Signed-out redirect passed', path);
}
