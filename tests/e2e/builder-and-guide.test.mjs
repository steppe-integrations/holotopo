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

describe('HoloTopo Public Site — Landing, À La Carte Builder, Interactive Guide & Offline GUIDE.html', () => {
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

  test('Landing (/): hero media, primary CTAs, <60s quickstart, and Copy next-step feedback', async () => {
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

  test('Builder (#/builder): 7 modules, presets, checkboxes, manifest JSON, prompt mode toggle, CLI & media', async () => {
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

      const bodyText = await page.locator('body').innerText();
      for (const mod of CATALOG.modules) {
        assert.ok(
          bodyText.includes(mod.shortName) || bodyText.includes(mod.title),
          `Builder missing module card for "${mod.id}" (${mod.title})`
        );
      }

      // Verify all 7 feature videos + posters resolve cleanly
      const media = await verifyVisibleMediaLoaded(page, 'Builder');
      assert.ok(
        media.videoCount >= 7,
        `Builder must render all 7 module micro-video previews; found ${media.videoCount}`
      );
      assert.ok(
        media.checkedPosters.length >= 7 && media.checkedPosters.every((p) => p.ok && p.w > 0),
        `All 7 module posters must load with naturalWidth > 0: ${JSON.stringify(media.checkedPosters)}`
      );

      // Verify 7 module checkboxes exist and core-topography is checked + disabled/required
      const checkboxes = page.locator('input[type="checkbox"]');
      const checkboxCount = await checkboxes.count();
      assert.ok(
        checkboxCount >= 7,
        `Expected at least 7 module checkboxes on Builder, found ${checkboxCount}`
      );
      const coreCheckbox = checkboxes.first();
      assert.equal(await coreCheckbox.isChecked(), true, 'core-topography must be checked');
      assert.equal(await coreCheckbox.isDisabled(), true, 'core-topography checkbox must be required/disabled');

      // Helper to read manifest JSON + CLI command from visible code/pre blocks
      const readOutputs = async () =>
        page.evaluate(() => {
          const blocks = Array.from(document.querySelectorAll('pre, code')).map((el) => el.textContent || '');
          let manifest = null;
          for (const b of blocks) {
            const trimmed = b.trim();
            if (trimmed.startsWith('{') && trimmed.includes('"modules"')) {
              try {
                const parsed = JSON.parse(trimmed);
                if (parsed && typeof parsed.modules === 'object') {
                  manifest = parsed;
                  break;
                }
              } catch {
                // ignore non-JSON blocks
              }
            }
          }
          const cli =
            blocks.find((b) => /^python3\s+holotopo\.py\s+builder\b/.test(b.trim()))?.trim() || '';
          return {
            manifest,
            cli,
            fullText: document.body.innerText,
          };
        });

      // Click Minimal preset -> verify dynamic update to 2 modules
      const minimalPresetBtn = page.locator('button', { hasText: /Minimal 3D Monitor/i }).first();
      await minimalPresetBtn.waitFor({ state: 'visible', timeout: 8000 });
      await minimalPresetBtn.click();
      await page.waitForTimeout(250);

      const minimalOut = await readOutputs();
      assert.ok(minimalOut.manifest, 'Builder must render valid parseable holotopo.manifest.json');
      assert.equal(minimalOut.manifest.modules['core-topography'], true);
      assert.equal(minimalOut.manifest.modules['safety-quarantine'], true);
      assert.equal(minimalOut.manifest.modules['broadcast-obs'], false);
      assert.match(minimalOut.cli, /holotopo\.py\s+builder/i);
      assert.match(minimalOut.cli, /core-topography/);
      assert.doesNotMatch(minimalOut.cli, /broadcast-obs/);

      // Toggle an optional checkbox (e.g. 2nd checkbox: structural-similarity) and confirm outputs update
      const optionalCheckbox = checkboxes.nth(1);
      const wasChecked = await optionalCheckbox.isChecked();
      await optionalCheckbox.click({ force: true });
      await page.waitForTimeout(250);
      const toggledOut = await readOutputs();
      assert.equal(
        toggledOut.manifest.modules['structural-similarity'],
        !wasChecked,
        'Toggling module checkbox must dynamically update generated holotopo.manifest.json'
      );
      assert.notEqual(
        toggledOut.cli,
        minimalOut.cli,
        'Toggling module checkbox must dynamically update CLI command'
      );

      // Click Full Stack preset -> all 7 modules enabled
      const fullPresetBtn = page.locator('button', { hasText: /Full Stack/i }).first();
      await fullPresetBtn.click();
      await page.waitForTimeout(250);
      const fullOut = await readOutputs();
      for (const mod of CATALOG.modules) {
        assert.equal(
          fullOut.manifest.modules[mod.id],
          true,
          `Full Stack preset must enable modules["${mod.id}"]`
        );
      }

      // Toggle between One Big Prompt <-> Step-by-Step Prompts
      const stepByStepBtn = page.locator('button', { hasText: /Step-by-Step/i }).first();
      const oneBigBtn = page.locator('button', { hasText: /One Big/i }).first();
      await stepByStepBtn.waitFor({ state: 'visible', timeout: 8000 });
      await oneBigBtn.waitFor({ state: 'visible', timeout: 8000 });

      await oneBigBtn.click();
      await page.waitForTimeout(200);
      const bigPromptSnapshot = await page.locator('body').innerText();

      await stepByStepBtn.click();
      await page.waitForTimeout(200);
      const stepPromptSnapshot = await page.locator('body').innerText();

      assert.notEqual(
        stepPromptSnapshot,
        bigPromptSnapshot,
        'Toggling One Big Prompt <-> Step-by-Step Prompts must visibly update prompt output'
      );

      // Click Copy buttons and confirm visible post-copy feedback
      const copyButtons = page.locator('button', { hasText: /Copy/i });
      const copyCount = await copyButtons.count();
      assert.ok(copyCount >= 2, `Expected multiple Copy buttons on Builder, found ${copyCount}`);

      await copyButtons.first().click();
      await page.waitForTimeout(200);
      const postCopyText = await page.locator('body').innerText();
      assert.match(postCopyText, /Copied/i, 'Builder Copy button must show visible post-copy feedback');

      assert.deepEqual(collectors.apiRequests, [], 'Builder must make zero /api/* calls');
      assertZeroErrors(collectors, 'Builder Page');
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

  test('B&W Textbook (/handbook), /otel, /ontology, Agent Self-Grill & raw llms.txt endpoints', async () => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    try {
      // 1. Verify raw machine-readable plain-text & SEO endpoints return 200 with zero JS required
      for (const rel of ['/llms.txt', '/agent-grill.md', '/otel.md', '/ontology.md', '/handbook.md', '/robots.txt', '/sitemap.xml']) {
        const res = await fetch(`${preview.url}${rel}`);
        assert.equal(res.status, 200, `Expected 200 OK for ${rel}, got ${res.status}`);
        const text = await res.text();
        assert.ok(text.length > 80, `Expected substantial plain-text content in ${rel}`);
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

      // 4c. Test 1-Click Share View deep-link pill in Cockpit TopBar (zero overflow)
      const topbarOverflow = await page.locator('[data-testid="top-strip"]').evaluate((el) => el.scrollWidth - el.clientWidth);
      assert.ok(topbarOverflow <= 2, `Expected TopBar zero horizontal overflow at 1440x900, got ${topbarOverflow}px`);
      await page.locator('[data-testid="share-view-btn"]').click();
      await page.waitForSelector('[data-testid="share-url-banner"]', { timeout: 5000 });
      const shareBannerText = await page.locator('[data-testid="share-url-banner"]').innerText();
      assert.match(shareBannerText, /#\/demo\?.*trace=1/i);

      // 5. Open /ontology B&W walkthrough, verify Collapse -> Unfold stepper & deep link to Drape 3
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
        'Deep link from /ontology must land directly on Drape 3 (Ontology / R&D)'
      );

      assert.deepEqual(collectors.apiRequests, [], 'Static textbook & deep links must make zero /api/* calls');
      assertZeroErrors(collectors, 'B&W Textbook /otel /ontology & Self-Grill');
    } finally {
      await context.close();
    }
  });
});
