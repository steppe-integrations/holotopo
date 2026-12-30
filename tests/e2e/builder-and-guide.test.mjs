import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import {
  REPO_ROOT,
  attachPageCollectors,
  launchChromium,
  startVitePreview,
} from './chromium-helper.mjs';

const CATALOG = JSON.parse(
  fs.readFileSync(path.join(REPO_ROOT, 'shared', 'modules_catalog.json'), 'utf8')
);

function assertZeroErrors(collectors, label) {
  const s = collectors.summary();
  assert.deepEqual(s.consoleErrors, [], `${label}: unexpected console errors`);
  assert.deepEqual(s.pageErrors, [], `${label}: unexpected uncaught page errors`);
  assert.deepEqual(s.httpErrors, [], `${label}: unexpected HTTP 4xx/5xx responses`);
  assert.deepEqual(s.failedRequests, [], `${label}: unexpected failed network requests`);
}

function assertNoLegacyBrand(text, label) {
  const legacyBrand = ['north', 'wind'].join('');
  assert.equal(
    text.toLowerCase().includes(legacyBrand),
    false,
    `${label}: must not contain legacy estate brand text`
  );
}

async function verifyVisibleMediaLoaded(page, label) {
  const mediaAudit = await page.evaluate(async () => {
    const brokenImages = [];
    for (const img of Array.from(document.querySelectorAll('img'))) {
      if (!img.complete || img.naturalWidth === 0) {
        brokenImages.push(img.getAttribute('src') || '(inline img)');
      }
    }

    const brokenPosters = [];
    const checkedPosters = [];
    const brokenVideos = [];
    for (const video of Array.from(document.querySelectorAll('video'))) {
      const poster = video.getAttribute('poster');
      if (poster) {
        const loaded = await new Promise((resolve) => {
          const probe = new Image();
          probe.onload = () => resolve({ ok: probe.naturalWidth > 0, w: probe.naturalWidth, h: probe.naturalHeight });
          probe.onerror = () => resolve({ ok: false, w: 0, h: 0 });
          probe.src = new URL(poster, window.location.href).href;
        });
        checkedPosters.push({ poster, ...loaded });
        if (!loaded.ok) brokenPosters.push(poster);
      }

      const srcAttr =
        video.getAttribute('src') ||
        video.querySelector('source')?.getAttribute('src') ||
        '';
      if (srcAttr) {
        try {
          const res = await fetch(new URL(srcAttr, window.location.href).href);
          if (!res.ok) {
            brokenVideos.push(`${srcAttr} (HTTP ${res.status})`);
          } else {
            const buf = await res.arrayBuffer();
            if (buf.byteLength < 512) {
              brokenVideos.push(`${srcAttr} (too small: ${buf.byteLength}B)`);
            }
          }
        } catch (err) {
          brokenVideos.push(`${srcAttr} (${String(err)})`);
        }
      }
    }

    return {
      imgCount: document.querySelectorAll('img').length,
      videoCount: document.querySelectorAll('video').length,
      checkedPosters,
      brokenImages,
      brokenPosters,
      brokenVideos,
    };
  });

  assert.deepEqual(mediaAudit.brokenImages, [], `${label}: broken <img> elements found`);
  assert.deepEqual(mediaAudit.brokenPosters, [], `${label}: broken <video poster> URLs found`);
  assert.deepEqual(mediaAudit.brokenVideos, [], `${label}: broken <video> sources found`);
  return mediaAudit;
}

describe('HoloTopo v2.0 Public Site — Landing, À La Carte Builder, Field Guide, Textbook & Offline GUIDE.html', () => {
  let browser = null;
  let preview = null;

  before(async () => {
    browser = await launchChromium();
    preview = await startVitePreview();
  });

  after(async () => {
    await browser?.close();
    await preview?.stop();
  });

  test('Landing (/): hero media, primary CTAs, Acme Software Factory copy, SiteFooter Field Guide links & Copy feedback', async () => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    try {
      await page.goto(`${preview.url}/`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(300);

      const surface = await page.evaluate(() => document.documentElement.getAttribute('data-surface'));
      assert.equal(surface, 'site', 'Landing page must set data-surface="site"');

      const bodyText = await page.locator('body').innerText();
      assert.match(bodyText, /HoloTopo/i);
      assert.match(bodyText, /Launch Live 3D Demo|Live 3D Demo/i);
      assert.match(bodyText, /Build Your Stack|À La Carte|Builder/i);
      assert.match(bodyText, /holotopo\.py/i);
      assertNoLegacyBrand(bodyText, 'Landing Page');

      // Verify SiteFooter exposes Field Guide links
      const footerText = await page.locator('footer').innerText();
      assert.match(footerText, /Field Guide/i, 'SiteFooter must link to Field Guide');
      assert.match(footerText, /field-guide\.md/i, 'SiteFooter must link to field-guide.md');

      const media = await verifyVisibleMediaLoaded(page, 'Landing');
      assert.ok(media.videoCount >= 1, 'Landing hero must include showcase <video>');
      assert.ok(
        media.checkedPosters.some((p) => p.ok && p.w > 0),
        'Landing hero poster must load with naturalWidth > 0'
      );

      // Click first Copy button and verify explicit post-copy next-step feedback
      const copyBtn = page.locator('button', { hasText: /^Copy|Copy /i }).first();
      await copyBtn.waitFor({ state: 'visible', timeout: 8000 });
      await copyBtn.click();
      await page.waitForTimeout(250);

      const afterCopyText = await page.locator('body').innerText();
      assert.match(
        afterCopyText,
        /Copied/i,
        'Clicking a Copy button on Landing must display visible post-copy feedback'
      );

      assert.deepEqual(collectors.apiRequests, [], 'Landing must make zero /api/* calls');
      assertZeroErrors(collectors, 'Landing Page');
    } finally {
      await context.close();
    }
  });

  test('Builder (#/builder): 1-screen Loadout Bay, ergonomic <=320px proximity, personas, 7 modules, Self-Grill/Big/Modular & Light/Dark switch', async () => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    try {
      await page.goto(`${preview.url}/#/builder`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(350);

      const surface = await page.evaluate(() => document.documentElement.getAttribute('data-surface'));
      assert.equal(surface, 'site', 'Builder page must set data-surface="site"');

      // Ergonomic Oracle Floor: default-open prompt panel, <=320px vertical proximity to Module 1, compact 1-screen height
      const geo = await page.evaluate(() => {
        const mod1 = document.querySelector('[data-testid="module-card-core-topography"]')?.getBoundingClientRect();
        const dock = document.querySelector('[data-testid="builder-output-dock"]')?.getBoundingClientRect();
        const promptPanel = document.querySelector('[data-testid="grill-prompt-panel"]')?.getBoundingClientRect();
        const bodyH = document.documentElement.scrollHeight;
        return {
          bodyH,
          mod1Top: mod1?.top ?? -1,
          dockTop: dock?.top ?? -1,
          promptTop: promptPanel?.top ?? -1,
        };
      });
      assert.ok(geo.promptTop > 0 && geo.promptTop < 700, `Default-open prompt must be visible above the fold: ${JSON.stringify(geo)}`);
      assert.ok(Math.abs(geo.dockTop - geo.mod1Top) <= 320, `Output dock must sit beside modules (<=320px): ${JSON.stringify(geo)}`);
      assert.ok(geo.bodyH < 1500, `Loadout Bay must eliminate the 4000px scroll wall (got ${geo.bodyH}px)`);

      const bodyText = await page.locator('body').innerText();
      assertNoLegacyBrand(bodyText, 'Builder Page');
      for (const mod of CATALOG.modules) {
        assert.ok(
          bodyText.includes(mod.shortName) || bodyText.includes(mod.title),
          `Builder missing module row for "${mod.id}" (${mod.shortName})`
        );
      }

      // Click each of the 7 module rows and confirm the live Preview Stage loads each module's video & poster cleanly
      for (const mod of CATALOG.modules) {
        await page.locator(`[data-testid="module-preview-btn-${mod.id}"]`).click();
        await page.waitForTimeout(120);
        const stageCheck = await page.evaluate(() => {
          const stage = document.querySelector('[data-testid="builder-preview-stage"]');
          const img = stage?.querySelector('img');
          const video = stage?.querySelector('video');
          return {
            hasVideo: Boolean(video),
            imgOk: Boolean(img && img.complete && img.naturalWidth > 0),
          };
        });
        assert.ok(stageCheck.hasVideo && stageCheck.imgOk, `Preview stage failed to load media for ${mod.id}`);
      }

      // Verify 7 module checkboxes exist and core-topography is checked + disabled/required
      const checkboxes = page.locator('input[type="checkbox"]');
      assert.equal(await checkboxes.count(), 7, 'Expected 7 module checkboxes on Loadout Bay');
      const coreCheckbox = checkboxes.first();
      assert.equal(await coreCheckbox.isChecked(), true, 'core-topography must be checked');
      assert.equal(await coreCheckbox.isDisabled(), true, 'core-topography checkbox must be required/disabled');

      // Test prominent Light / Dark segmented toggle in SiteNav
      await page.locator('[data-testid="theme-opt-dark"]').click();
      assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-site-theme')), 'dark');
      await page.locator('[data-testid="theme-opt-light"]').click();
      assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-site-theme')), 'light');

      // Helper to read manifest JSON and CLI across the attached output tabs
      const readManifestAndCli = async () => {
        await page.locator('[data-testid="output-tab-manifest"]').click();
        await page.waitForTimeout(120);
        const manifestText = await page.locator('[data-testid="output-manifest"] pre').first().innerText();
        const manifest = JSON.parse(manifestText);
        await page.locator('[data-testid="output-tab-cli"]').click();
        await page.waitForTimeout(120);
        const cli = (await page.locator('[data-testid="output-cli"] code').first().innerText()).trim();
        await page.locator('[data-testid="output-tab-prompt"]').click();
        await page.waitForTimeout(120);
        return { manifest, cli };
      };

      // Click Minimal persona -> verify dynamic update to 2 modules
      await page.locator('[data-testid="preset-minimal-monitor"]').click();
      await page.waitForTimeout(180);
      const minimalOut = await readManifestAndCli();
      assert.equal(minimalOut.manifest.modules['core-topography'], true);
      assert.equal(minimalOut.manifest.modules['safety-quarantine'], true);
      assert.equal(minimalOut.manifest.modules['broadcast-obs'], false);
      assert.match(minimalOut.cli, /holotopo\.py\s+builder/i);
      assert.doesNotMatch(minimalOut.cli, /broadcast-obs/);

      // Toggle an optional checkbox (structural-similarity) and confirm immediate in-viewport prompt delta + manifest delta
      const beforeTogglePrompt = await page.locator('[data-testid="builder-active-panel"]').innerText();
      await checkboxes.nth(1).click({ force: true });
      await page.waitForTimeout(150);
      const afterTogglePrompt = await page.locator('[data-testid="builder-active-panel"]').innerText();
      assert.notEqual(afterTogglePrompt, beforeTogglePrompt, 'Checkbox toggle must visibly update open prompt panel immediately');
      const toggledOut = await readManifestAndCli();
      assert.equal(toggledOut.manifest.modules['structural-similarity'], true);

      // Click Full Command Deck persona -> all 7 modules enabled
      await page.locator('[data-testid="preset-full-stack"]').click();
      await page.waitForTimeout(180);
      const fullOut = await readManifestAndCli();
      for (const mod of CATALOG.modules) {
        assert.equal(fullOut.manifest.modules[mod.id], true, `Full Command Deck must enable ${mod.id}`);
      }

      // Toggle Self-Grill <-> Full-Send <-> Step-by-Step and verify visible Copy feedback
      const grillSnap = await page.locator('[data-testid="builder-active-panel"]').innerText();
      await page.locator('[data-testid="prompt-mode-big"]').click();
      await page.waitForTimeout(150);
      const bigSnap = await page.locator('[data-testid="builder-active-panel"]').innerText();
      await page.locator('[data-testid="prompt-mode-modular"]').click();
      await page.waitForTimeout(150);
      const modSnap = await page.locator('[data-testid="builder-active-panel"]').innerText();
      assert.notEqual(grillSnap, bigSnap);
      assert.notEqual(bigSnap, modSnap);

      await page.locator('[data-testid="prompt-mode-grill"]').click();
      await page.waitForTimeout(120);
      await page.locator('[data-testid="copy-grill-prompt"]').click();
      await page.waitForTimeout(150);
      assert.match(await page.locator('[data-testid="builder-active-panel"]').innerText(), /Copied/i);

      assert.deepEqual(collectors.apiRequests, [], 'Builder must make zero /api/* calls');
      assertZeroErrors(collectors, 'Builder Loadout Bay');
    } finally {
      await context.close();
    }
  });

  test('Guide (#/guide): interactive checklist persistence, recipes, and Copy feedback', async () => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    try {
      await page.goto(`${preview.url}/#/guide`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(300);

      const bodyText = await page.locator('body').innerText();
      assert.match(bodyText, /HoloTopo/i);
      assert.match(bodyText, /\?obs=1/i, 'Guide must document ?obs=1 broadcast recipes');
      assertNoLegacyBrand(bodyText, 'Guide Page');

      const firstCheck = page.locator('input[type="checkbox"]').first();
      await firstCheck.waitFor({ state: 'visible', timeout: 8000 });
      const initial = await firstCheck.isChecked();
      await firstCheck.click();
      await page.waitForTimeout(200);
      assert.equal(await firstCheck.isChecked(), !initial);

      // Reload and confirm localStorage persistence
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForTimeout(250);
      assert.equal(
        await page.locator('input[type="checkbox"]').first().isChecked(),
        !initial,
        'Guide checklist state must persist in localStorage across reloads'
      );

      const copyBtn = page.locator('button', { hasText: /Copy/i }).first();
      if ((await copyBtn.count()) > 0) {
        await copyBtn.click();
        await page.waitForTimeout(200);
        assert.match(await page.locator('body').innerText(), /Copied/i);
      }

      assert.deepEqual(collectors.apiRequests, [], 'Guide must make zero /api/* calls');
      assertZeroErrors(collectors, 'Guide Page');
    } finally {
      await context.close();
    }
  });

  test('Standalone offline docs/GUIDE.html works directly over file:// with zero external requests', async () => {
    const guideHtmlPath = path.join(REPO_ROOT, 'docs', 'GUIDE.html');
    assert.ok(fs.existsSync(guideHtmlPath), `Missing standalone offline guide at ${guideHtmlPath}`);

    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);
    const externalRequests = [];

    page.on('request', (req) => {
      if (/^https?:\/\//i.test(req.url())) {
        externalRequests.push(req.url());
      }
    });

    try {
      await page.goto(pathToFileURL(guideHtmlPath).href, { waitUntil: 'load' });
      await page.waitForTimeout(300);

      const bodyText = await page.locator('body').innerText();
      assert.match(bodyText, /HoloTopo/i);
      assert.match(bodyText, /holotopo\.py/i);
      assertNoLegacyBrand(bodyText, 'Offline docs/GUIDE.html');
      assert.deepEqual(
        externalRequests,
        [],
        'Offline docs/GUIDE.html must make ZERO external HTTP/HTTPS requests over file://'
      );

      const firstCheck = page.locator('input[type="checkbox"]').first();
      if ((await firstCheck.count()) > 0) {
        const before = await firstCheck.isChecked();
        await firstCheck.click();
        assert.equal(await firstCheck.isChecked(), !before);
      }

      const copyBtn = page.locator('button', { hasText: /Copy/i }).first();
      if ((await copyBtn.count()) > 0) {
        await copyBtn.click();
        await page.waitForTimeout(200);
        assert.match(await page.locator('body').innerText(), /Copied/i);
      }

      assertZeroErrors(collectors, 'Offline docs/GUIDE.html');
    } finally {
      await context.close();
    }
  });

  test('B&W Textbook (/handbook), /otel, /ontology, /field-guide, More ▾ Share View, Guided Briefing & raw llms.txt endpoints', async () => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    try {
      // 1. Verify raw machine-readable plain-text & SEO endpoints return 200 with zero JS required
      for (const rel of [
        '/llms.txt',
        '/agent-grill.md',
        '/visual-grammar.md',
        '/field-guide.md',
        '/otel.md',
        '/ontology.md',
        '/handbook.md',
        '/robots.txt',
        '/sitemap.xml',
      ]) {
        const res = await fetch(`${preview.url}${rel}`);
        assert.equal(res.status, 200, `Expected 200 OK for ${rel}, got ${res.status}`);
        const text = await res.text();
        assert.ok(text.length > 80, `Expected substantial plain-text content in ${rel}`);
        assertNoLegacyBrand(text, rel);
      }

      // 2. Landing Agent Self-Grill Mode A / B toggle & Copy feedback
      await page.goto(`${preview.url}/`, { waitUntil: 'networkidle' });
      await page.locator('[data-testid="landing-grill-mode-coach"]').click();
      await page.waitForTimeout(150);
      await page.locator('[data-testid="landing-copy-grill-coach"]').click();
      await page.waitForTimeout(150);
      assert.match(await page.locator('[data-testid="landing-agent-grill"]').innerText(), /Copied/i);

      // 3. Navigate into B&W /handbook and switch chapters
      await page.locator('[data-testid="landing-open-handbook"]').click();
      await page.waitForSelector('[data-testid="handbook-page"]', { timeout: 10000 });
      await page.locator('[data-testid="handbook-tab-architecture"]').click();
      await page.waitForTimeout(150);
      assert.ok((await page.locator('[data-testid="handbook-page"] svg').count()) >= 1);
      assertNoLegacyBrand(await page.locator('[data-testid="handbook-page"]').innerText(), 'Handbook Page');

      // 4. Open /otel B&W walkthrough, switch tabs, and verify deep link into 3D Trace Theatre
      await page.goto(`${preview.url}/#/otel`, { waitUntil: 'networkidle' });
      await page.waitForSelector('[data-testid="otel-spec-page"]', { timeout: 10000 });
      await page.locator('[data-testid="otel-tab-smoke"]').click();
      await page.waitForTimeout(150);
      await page.locator('[data-testid="otel-copy-smoke"]').click();
      await page.waitForTimeout(150);
      assert.match(await page.locator('[data-testid="otel-spec-page"]').innerText(), /Copied/i);

      // 4b. Test Live In-Browser OTLP Validator (valid cross-repo sample + secret-leak negative control)
      await page.locator('[data-testid="otel-tab-validator"]').click();
      await page.waitForSelector('[data-testid="otel-validator-table"]', { timeout: 5000 });
      const cleanVerdict = await page.locator('[data-testid="otel-validator-verdict"]').innerText();
      assert.match(cleanVerdict, /PASS · ZERO LEAKS/i);
      assert.match(cleanVerdict, /1 cross-repo/i);

      await page.locator('[data-testid="otel-load-leak-sample"]').click();
      await page.waitForTimeout(150);
      const leakVerdict = await page.locator('[data-testid="otel-validator-verdict"]').innerText();
      assert.match(leakVerdict, /HYGIENE WARNING/i);
      assert.match(leakVerdict, /SCRUB BEFORE EXPORT/i);

      await page.locator('[data-testid="otel-deep-link-demo"]').click();
      await page.waitForSelector('[data-testid="toggle-trace-btn"]', { timeout: 15000 });
      assert.equal(
        await page.locator('[data-testid="toggle-trace-btn"]').getAttribute('aria-pressed'),
        'true',
        'Deep link from /otel must land directly in Key 6 Trace Theatre'
      );

      // 4c. Test 1-Click Share View inside consolidated More ▾ dropdown (0px TopBar overflow)
      const topbarOverflow = await page
        .locator('[data-testid="top-strip"]')
        .evaluate((el) => el.scrollWidth - el.clientWidth);
      assert.ok(topbarOverflow <= 1, `Expected TopBar zero horizontal overflow at 1440x900, got ${topbarOverflow}px`);
      await page.locator('[data-testid="topbar-more-btn"]').click();
      await page.waitForSelector('[data-testid="topbar-more-menu"]', { state: 'visible', timeout: 5000 });
      await page.locator('[data-testid="share-view-btn"]').click();
      await page.waitForSelector('[data-testid="share-url-banner"]', { timeout: 5000 });
      const shareBannerText = await page.locator('[data-testid="share-url-banner"]').innerText();
      assert.match(shareBannerText, /#\/demo\?.*trace=1/i);

      // 5. Open /ontology B&W walkthrough, verify Collapse -> Unfold stepper & deep link to Drape 3 (Factory Zones)
      await page.goto(`${preview.url}/#/ontology`, { waitUntil: 'networkidle' });
      await page.waitForSelector('[data-testid="ontology-spec-page"]', { timeout: 10000 });
      await page.locator('[data-testid="ontology-tab-stepper"]').click();
      await page.waitForTimeout(150);
      const step1Text = await page.locator('[data-testid="ontology-step-summary"]').innerText();
      await page.locator('[data-testid="ontology-stepper-next"]').click();
      await page.waitForTimeout(150);
      const step2Text = await page.locator('[data-testid="ontology-step-summary"]').innerText();
      assert.notEqual(step1Text, step2Text, 'Collapse -> Unfold stepper must advance cleanly');

      await page.locator('[data-testid="ontology-deep-link-demo"]').click();
      await page.waitForSelector('[data-testid="drape-btn-3"]', { timeout: 15000 });
      assert.equal(
        await page.locator('[data-testid="drape-btn-3"]').getAttribute('aria-pressed'),
        'true',
        'Deep link from /ontology must land directly on Drape 3 (Factory Zones)'
      );

      // 6. Test 7-beat interactive Guided HUD Briefing (#/demo?briefing=1)
      await page.goto(`${preview.url}/#/demo?briefing=1`, { waitUntil: 'networkidle' });
      await page.waitForSelector('[data-testid="guided-briefing-overlay"]', { timeout: 15000 });
      const b1Title = await page.locator('[data-testid="briefing-step-title"]').innerText();
      assert.match(b1Title, /Topographical|Factory|Landscape/i);
      // Jump to Beat 4 (Similarity + 5 Links) and verify live 3D choreography activates Drape 4 + Links
      await page.locator('[data-testid="briefing-dot-4"]').click();
      await page.waitForTimeout(250);
      assert.equal(await page.locator('[data-testid="drape-btn-4"]').getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('[data-testid="toggle-links-btn"]').getAttribute('aria-pressed'), 'true');
      // Jump to Beat 6 (Trace Theatre) and verify Key 6 Trace activates
      await page.locator('[data-testid="briefing-dot-6"]').click();
      await page.waitForTimeout(250);
      assert.equal(await page.locator('[data-testid="toggle-trace-btn"]').getAttribute('aria-pressed'), 'true');
      // Jump to Beat 7 and Finish cleanly
      await page.locator('[data-testid="briefing-dot-7"]').click();
      await page.waitForTimeout(200);
      await page.locator('[data-testid="briefing-finish-btn"]').click();
      await page.waitForTimeout(150);
      assert.equal(await page.locator('[data-testid="guided-briefing-overlay"]').count(), 0);

      // 7. Test Field Guide Meta Overview (#/field-guide) + v2.0 3-Tier Soft Unfold copy
      const fgRes = await page.request.get(`${preview.url}/field-guide.md`);
      assert.equal(fgRes.status(), 200, 'field-guide.md must be served statically');
      assert.match(await fgRes.text(), /Use What Humans Are Strong At/i);

      await page.goto(`${preview.url}/#/field-guide`, { waitUntil: 'networkidle' });
      await page.waitForSelector('[data-testid="field-guide-page"]', { timeout: 10000 });
      const fgText = await page.locator('[data-testid="field-guide-page"]').innerText();
      assert.match(fgText, /3-Tier Soft Unfold/i, 'Field Guide must document v2.0 3-Tier Soft Unfold');
      assert.match(fgText, /Acme Software Factory/i, 'Field Guide must reference Acme Software Factory');
      assertNoLegacyBrand(fgText, 'Field Guide Page');
      for (const topic of ['trace', 'elevation', 'geography', 'drapes', 'plinths', 'links', 'pulse', 'safety']) {
        assert.equal(
          await page.locator(`[data-testid="fg-topic-${topic}"]`).count(),
          1,
          `Field Guide must render canonical visual topic ${topic}`
        );
      }
      await page.locator('[data-testid="fg-copy-trace"]').click();
      await page.waitForTimeout(150);
      assert.match(await page.locator('[data-testid="fg-topic-trace"]').innerText(), /Copied/i);

      assert.deepEqual(collectors.apiRequests, [], 'Static textbook & deep links must make zero /api/* calls');
      assertZeroErrors(collectors, 'B&W Textbook /otel /ontology /field-guide & Self-Grill');
    } finally {
      await context.close();
    }
  });
});
