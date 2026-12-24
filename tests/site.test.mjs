// The website in site/ must match what the app says (privacy policy, support email, links).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { URL } from 'node:url';

import { renderSite } from '../scripts/site/build-site.mjs';
import { POLICY_SECTIONS, CONTACT_EMAIL, PRIVACY_POLICY_URL } from '../src/lib/privacy-policy.ts';
import { SITE_PAGES, SUPPORT_EMAIL, supportMailto } from '../src/lib/site.ts';

describe('website', () => {
  const files = renderSite();

  for (const [file, content] of Object.entries(files)) {
    it(`site/${file} is up to date (run scripts/site/build-site.mjs)`, () => {
      assert.equal(readFileSync(new URL(`../site/${file}`, import.meta.url), 'utf8'), content);
    });
  }

  it('has a page for every address the app opens', () => {
    for (const url of Object.values(SITE_PAGES)) {
      const path = new URL(url).pathname.replace(/^\//, '');
      assert.ok(`${path}index.html` in files, url);
    }
  });

  it('links only to files that exist', () => {
    for (const [file, html] of Object.entries(files)) {
      if (!file.endsWith('.html')) continue;
      const base = new URL(file, 'file:///site/');
      for (const [, ref] of html.matchAll(/(?:href|src)="([^"#:]+)(?:#[^"]*)?"/g)) {
        let target = new URL(ref, base).pathname.replace(/^\/site\//, '');
        if (target === '' || target.endsWith('/')) target += 'index.html';
        const exists = target in files || (() => {
          try {
            readFileSync(new URL(`../site/${target}`, import.meta.url));
            return true;
          } catch {
            return false;
          }
        })();
        assert.ok(exists, `${file} links to missing ${ref}`);
      }
    }
  });

  it('the privacy policy has the sections the Play Store asks about', () => {
    const ids = POLICY_SECTIONS.map((s) => s.id);
    for (const id of ['what-we-collect', 'who-can-see-it', 'delete-your-data', 'children', 'contact']) {
      assert.ok(ids.includes(id), id);
    }
    assert.equal(new Set(ids).size, ids.length, 'section ids are unique');
  });

  it('uses the support email everywhere', () => {
    assert.equal(CONTACT_EMAIL, SUPPORT_EMAIL);
    assert.equal(PRIVACY_POLICY_URL, SITE_PAGES.privacy);
    assert.ok(files['privacy/index.html'].includes(`mailto:${SUPPORT_EMAIL}`));
    assert.ok(!Object.values(files).some((f) => f.includes('gmail.com')));
    assert.ok(supportMailto('DoseDuck 1.0.0').startsWith(`mailto:${SUPPORT_EMAIL}?subject=DoseDuck%20help&body=`));
  });
});
