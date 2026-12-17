import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateDisplayName } from '../lib/display-name';

test('normalizes whitespace and preserves punctuation and Unicode', () => {
  assert.equal(validateDisplayName("  Zoë\t\n O’Neil ").value, "Zoë O’Neil");
  const limit = '🎨'.repeat(80);
  assert.equal(validateDisplayName(limit).value, limit);
});

test('rejects missing, blank, non-text and overlong names', () => {
  for (const input of [undefined, null, 42, '', ' \n\t ', 'a'.repeat(81)]) {
    assert.ok(validateDisplayName(input).error);
  }
});
