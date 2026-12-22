import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Biography } from '../app/about/biography';
import { profilePresentation } from '../lib/profile/profile-presentation';

const render = (text: string) => renderToStaticMarkup(createElement(Biography, { text }));

test('About renders saved paragraphs and HTML-like input as literal text', async () => {
  const biography = 'A fictional studio 🎨\n\n<script>alert("art")</script> & light';
  const profile = await profilePresentation(async () => ({ display_name: 'Studio', biography }));
  const html = render(profile.biography);
  assert.match(html, /whitespace-pre-wrap/);
  assert.ok(html.includes('A fictional studio 🎨\n\n&lt;script&gt;alert(&quot;art&quot;)&lt;/script&gt; &amp; light'));
  assert.ok(!html.includes('<script>'));
});

test('About omits the biography paragraph when empty or unavailable', async () => {
  const unavailable = await profilePresentation(async () => null);
  for (const text of ['', ' \n ', unavailable.biography]) assert.equal(render(text), '');
});
