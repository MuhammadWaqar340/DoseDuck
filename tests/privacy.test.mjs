// The public privacy policy page must match the policy the app shows.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { URL } from 'node:url';

import { renderPolicyPage } from '../scripts/privacy/build-page.mjs';
import { POLICY_SECTIONS } from '../src/lib/privacy-policy.ts';

describe('privacy policy', () => {
  it('web page is up to date (run scripts/privacy/build-page.mjs after editing the policy)', () => {
    const page = readFileSync(new URL('../docs/privacy/index.html', import.meta.url), 'utf8');
    assert.equal(page, renderPolicyPage());
  });

  it('has the sections the Play Store asks about', () => {
    const ids = POLICY_SECTIONS.map((s) => s.id);
    for (const id of ['what-we-collect', 'who-can-see-it', 'delete-your-data', 'children', 'contact']) {
      assert.ok(ids.includes(id), id);
    }
    assert.equal(new Set(ids).size, ids.length, 'section ids are unique');
  });
});
