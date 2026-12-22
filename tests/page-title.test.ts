import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pageTitle } from '../lib/metadata/page-title';

test('absolute titles preserve literal artist and artwork text', () => {
  for (const text of ['%s', '$&', "Painter’s 'Studio'!", '春 🎨', '<Art> & "Light"', '$1 %s']) {
    assert.deepEqual(pageTitle(text), { absolute: text + ' — Original paintings' });
    assert.deepEqual(pageTitle(text, 'The gallery'), { absolute: 'The gallery | ' + text });
    assert.deepEqual(pageTitle('Studio', text), { absolute: text + ' | Studio' });
  }
});
