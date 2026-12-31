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
  // Trigger decoding on below-the-fold loading="lazy" images before verifying naturalWidth > 0
  await page.evaluate(() => {
    const prevY = window.scrollY;
    for (const img of Array.from(document.querySelectorAll('img'))) {
      img.loading = 'eager';
      img.scrollIntoView({ behavior: 'instant', block: 'center' });
    }
    window.scrollTo({ top: prevY, behavior: 'instant' });
  });
  await page.waitForFunction(
    () => Array.from(document.querySelectorAll('img')).every((img) => img.complete),
    null,
    { timeout: 10000 }
  );

  const mediaAudit = await page.evaluate(async () => {
    const brokenImages = [];
    const loadedImages = [];
    for (const img of Array.from(document.querySelectorAll('img'))) {
      const src = img.getAttribute('src') || '(inline img)';
      if (!img.complete || img.naturalWidth === 0) {
        brokenImages.push(src);
      } else {
        loadedImages.push({ src, w: img.naturalWidth, h: img.naturalHeight });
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
      loadedImages,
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

describe('HoloTopo v3.2 Obsidian Field Manual — Overview Fold-Out, Visual Loadout Builder, Illustrated Guide & Offline GUIDE.html', () => {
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

  test('Overview (/): Obsidian dark default, Hero Reel <-> Anatomy (01–06), Macro Plinth 5 SVG leaders, 2×2 Lenses Quad, 2-Up Arcs/River & <=450 words', async () => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    try {
      await page.goto(`${preview.url}/`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(350);

      const surface = await page.evaluate(() => document.documentElement.getAttribute('data-surface'));
      assert.equal(surface, 'site', 'Overview page must set data-surface="site"');
      assert.equal(
        await page.evaluate(() => document.documentElement.getAttribute('data-site-theme')),
        'dark',
        'v3.2 public site must default to Obsidian Dark (data-site-theme="dark")'
      );

      // Verify Light/Dark toggle persists via holotopo-site-theme-v2, then restore Obsidian Dark
      await page.locator('[data-testid="theme-opt-light"]').click();
      await page.waitForTimeout(120);
      assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-site-theme')), 'light');
      assert.equal(
        await page.evaluate(() => window.localStorage.getItem('holotopo-site-theme-v2')),
        'light',
        'Site theme toggle must persist under holotopo-site-theme-v2'
      );
      await page.reload({ waitUntil: 'networkidle' });
      assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-site-theme')), 'light');
      await page.locator('[data-testid="theme-opt-dark"]').click();
      await page.waitForTimeout(120);
      assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-site-theme')), 'dark');

      // 1. Verify clean 4-door SiteNav (Overview, Try It, Set It Up, Reference ▾; zero Field Guide)
      const navText = await page.locator('header.site-nav').innerText();
      assert.match(navText, /Overview/i);
      assert.match(navText, /Try It/i);
      assert.match(navText, /Set It Up/i);
      assert.match(navText, /Reference/i);
      assert.doesNotMatch(navText, /Field Guide/i, 'Field Guide must remain retired from SiteNav');

      await page.locator('[data-testid="site-ref-btn"]').click();
      await page.waitForSelector('[data-testid="site-ref-menu"]', { state: 'visible' });
      const refMenuText = await page.locator('[data-testid="site-ref-menu"]').innerText();
      assert.match(refMenuText, /Technical Manual/i);
      assert.match(refMenuText, /Setup Checklist & OBS/i);
      assert.match(refMenuText, /OpenTelemetry Spec/i);
      assert.match(refMenuText, /Ontology Spec/i);
      assert.match(refMenuText, /llms\.txt/i);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(120);
      assert.equal(await page.locator('[data-testid="site-ref-menu"]').count(), 0);

      // 2. Verify tight fold-out word count (<= 450 words) and zero 30-line raw prompt wall on #/
      const mainText = await page.locator('[data-testid="landing-field-manual"]').innerText();
      const wordCount = mainText.trim().split(/\s+/).filter(Boolean).length;
      assert.ok(wordCount <= 450, `Overview C&C fold-out must stay <= 450 words, got ${wordCount}`);
      assert.equal(
        await page.locator('[data-testid="landing-field-manual"] pre').count(),
        0,
        'Overview must not render a 30-line raw <pre> prompt wall'
      );
      assertNoLegacyBrand(mainText, 'Overview Page');

      // 3. Spread 1: Hero Stage toggling ▶ Live 3D Reel <-> ◎ Anatomy (01–06)
      await page.locator('[data-testid="hero-stage"]').waitFor({ state: 'visible' });
      assert.equal(await page.locator('[data-testid="hero-tab-reel"]').getAttribute('aria-selected'), 'true');
      await page.locator('[data-testid="hero-tab-anatomy"]').click();
      await page.waitForSelector('[data-testid="anatomy-callout-card"]', { state: 'visible' });
      assert.equal(await page.locator('[data-testid^="anatomy-pin-"]').count(), 6, 'Anatomy view must expose 6 pins (01-06)');
      const pin1Card = await page.locator('[data-testid="anatomy-callout-card"]').innerText();
      await page.locator('[data-testid="anatomy-pin-04"]').click();
      await page.waitForTimeout(120);
      const pin4Card = await page.locator('[data-testid="anatomy-callout-card"]').innerText();
      assert.notEqual(pin1Card, pin4Card, 'Clicking Anatomy pin 04 must update the callout card');
      // Verify anatomy poster loaded cleanly
      await verifyVisibleMediaLoaded(page, 'Overview (Anatomy Mode)');
      await page.locator('[data-testid="hero-tab-reel"]').click();
      await page.waitForTimeout(150);

      // 4. Spreads 2, 3, 4: All 7 bespoke plates loaded with naturalWidth > 0 + 5 SVG leader lines
      const media = await verifyVisibleMediaLoaded(page, 'Overview (Live Reel Mode)');
      for (const expectedPlate of [
        'plate-macro-plinth.png',
        'plate-lens-weariness.png',
        'plate-lens-buildup-delta.png',
        'plate-lens-zones.png',
        'plate-lens-similarity.png',
        'plate-golden-arcs.png',
        'plate-fleet-river.png',
      ]) {
        assert.ok(
          media.loadedImages.some((im) => im.src.includes(expectedPlate) && im.w > 0),
          `Overview missing loaded bespoke plate ${expectedPlate}`
        );
      }

      const leaderLineCount = await page
        .locator('[data-testid="spread-macro-plinth"] .fm-leader-line')
        .count();
      assert.ok(leaderLineCount >= 5, `Macro Plinth Blueprint must render >=5 SVG leader lines, got ${leaderLineCount}`);
      assert.equal(
        await page.locator('[data-testid^="lens-plate-"]').count(),
        4,
        'Spread 3 must render 4 clickable tactical lens plates'
      );
      await page.locator('[data-testid="plate-golden-arcs"]').waitFor({ state: 'visible' });
      await page.locator('[data-testid="plate-fleet-river"]').waitFor({ state: 'visible' });

      // 5. Slim Quick Launch Strip (3 CLI commands + Git + auto-load holotopo.local.json + 1-click Copy Agent Setup Prompt)
      assert.match(
        (await page.locator('[data-testid="cta-start-briefing"]').innerText()).trim(),
        /^Watch live trace replay\s*→$/i,
        'Hero quiet link must read "Watch live trace replay →" with no bare hotkey numeral'
      );
      await page.locator('[data-testid="fm-launch-strip"]').waitFor({ state: 'visible' });
      const launchStripText = await page.locator('[data-testid="fm-launch-strip"]').innerText();
      assert.match(launchStripText, /\bGit\b/, 'Quick Launch strip must mention Git prerequisite');
      assert.match(
        launchStripText,
        /Auto-loads\s+holotopo\.local\.json/i,
        'Quick Launch strip must note holotopo.local.json auto-loading'
      );
      assert.equal(
        await page.locator('[data-testid="fm-launch-strip"] .fm-launch-cmd').count(),
        3,
        'Quick Launch strip must expose exactly 3 compact CLI commands'
      );
      await page.locator('[data-testid="landing-copy-agent-prompt"]').click();
      await page.waitForSelector('[data-testid="fm-launch-feedback"]', { state: 'visible', timeout: 5000 });
      assert.match(await page.locator('[data-testid="fm-launch-feedback"]').innerText(), /Copied/i);

      // 6. SiteFooter mirrors 4-door structure & Apache 2.0 License
      for (const refTestId of ['landing-open-handbook', 'landing-open-otel', 'landing-open-ontology']) {
        assert.equal(
          await page.locator(`footer [data-testid="${refTestId}"]`).count(),
          1,
          `SiteFooter must own [data-testid="${refTestId}"]`
        );
      }
      const footerText = await page.locator('footer').innerText();
      assert.match(footerText, /Apache 2\.0/i, 'SiteFooter must display Apache 2.0 License');
      assert.doesNotMatch(footerText, /\bMIT\s+License\b/i, 'SiteFooter must not display retired MIT License');
      assert.doesNotMatch(footerText, /Field Guide/i, 'SiteFooter must not link to retired Field Guide');

      // 7. Legacy #/field-guide bookmark gracefully routes to Overview without error
      await page.goto(`${preview.url}/#/field-guide`, { waitUntil: 'networkidle' });
      await page.waitForSelector('[data-testid="landing-field-manual"]', { state: 'visible', timeout: 10000 });
      assert.equal(await page.locator('[data-testid="cta-launch-demo"]').count(), 1);

      assert.deepEqual(collectors.apiRequests, [], 'Overview must make zero /api/* calls');
      assertZeroErrors(collectors, 'v3.2 Overview Fold-Out');
    } finally {
      await context.close();
    }
  });

  test('Builder (#/builder): Obsidian Visual Loadout, zero truncation, 4 presets, 7 unique previews, 1-Click Deploy Bar & Collapsible Drawer', async () => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    try {
      await page.goto(`${preview.url}/#/builder`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(350);

      assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-surface')), 'site');
      assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-site-theme')), 'dark');
      await page.locator('[data-testid="loadout-builder"]').waitFor({ state: 'visible' });
      await page.locator('[data-testid="builder-safety-card"]').waitFor({ state: 'visible' });

      // Zero text truncation on module cards & selection summary
      const truncAudit = await page.evaluate(() => {
        const summary = document.querySelector('[data-testid="builder-selection-summary"]');
        const summaryText = summary?.textContent || '';
        const truncated = [];
        for (const el of Array.from(
          document.querySelectorAll('.lb-module-title, .lb-module-tagline, .lb-module-desc, [data-testid="builder-selection-summary"]')
        )) {
          const cs = window.getComputedStyle(el);
          if (cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 2) {
            truncated.push(el.textContent?.trim());
          }
          if ((el.textContent || '').includes('...')) {
            truncated.push(`literal-ellipsis:${el.textContent?.trim()}`);
          }
        }
        return { summaryText, truncated };
      });
      assert.deepEqual(truncAudit.truncated, [], `Builder must have zero text truncation: ${JSON.stringify(truncAudit)}`);

      const bodyText = await page.locator('body').innerText();
      assertNoLegacyBrand(bodyText, 'Builder Page');
      for (const mod of CATALOG.modules) {
        assert.ok(
          bodyText.includes(mod.shortName) || bodyText.includes(mod.title),
          `Builder missing module row for "${mod.id}" (${mod.shortName})`
        );
      }

      // Click each of the 7 module rows -> confirm 7 unique loaded preview assets & unobstructed .media-controls-bar
      const seenVideoSrcs = new Set();
      for (const mod of CATALOG.modules) {
        await page.locator(`[data-testid="module-preview-btn-${mod.id}"]`).click();
        await page.waitForTimeout(140);
        const stageCheck = await page.evaluate(() => {
          const stage = document.querySelector('[data-testid="builder-preview-stage"]');
          const video = stage?.querySelector('video');
          const frame = stage?.querySelector('.site-media-frame')?.getBoundingClientRect();
          const bar = stage?.querySelector('.media-controls-bar')?.getBoundingClientRect();
          const src = video?.getAttribute('src') || video?.querySelector('source')?.getAttribute('src') || '';
          return {
            hasVideo: Boolean(video),
            src,
            frameBottom: frame?.bottom ?? -1,
            barTop: bar?.top ?? -1,
          };
        });
        assert.ok(stageCheck.hasVideo && stageCheck.src.length > 0, `Preview stage failed to render media for ${mod.id}`);
        assert.ok(
          stageCheck.barTop >= stageCheck.frameBottom - 1,
          `Builder preview .media-controls-bar must sit below video frame for ${mod.id}: ${JSON.stringify(stageCheck)}`
        );
        seenVideoSrcs.add(stageCheck.src);
      }
      assert.equal(seenVideoSrcs.size, 7, `Expected 7 distinct module preview clips, got ${seenVideoSrcs.size}`);

      // Verify 7 module checkboxes exist and core-topography is checked + disabled
      const checkboxes = page.locator('[data-testid^="module-checkbox-"]');
      assert.equal(await checkboxes.count(), 7, 'Expected 7 module checkboxes on Visual Loadout');
      assert.equal(await page.locator('[data-testid="module-checkbox-core-topography"]').isChecked(), true);
      assert.equal(await page.locator('[data-testid="module-checkbox-core-topography"]').isDisabled(), true);

      // Verify 1-Click Deploy Action Bar + instant Copy feedback (with prompt drawer collapsed by default!)
      await page.locator('[data-testid="deploy-copy-prompt"]').waitFor({ state: 'visible' });
      await page.locator('[data-testid="deploy-copy-cli"]').waitFor({ state: 'visible' });
      await page.locator('[data-testid="download-manifest-btn"]').waitFor({ state: 'visible' });
      assert.equal(
        await page.locator('[data-testid="grill-prompt-panel"]').count(),
        0,
        'Prompt customization drawer must start collapsed by default on v3.2 Builder'
      );
      await page.locator('[data-testid="deploy-copy-prompt"]').click();
      await page.waitForTimeout(150);
      assert.match(await page.locator('[data-testid="builder-deploy-bar"]').innerText(), /Copied/i);

      // Expand Inspect / Customize Prompt & Config drawer
      await page.locator('[data-testid="builder-drawer-toggle"]').click();
      await page.waitForSelector('[data-testid="grill-prompt-panel"]', { state: 'visible', timeout: 5000 });
      assert.equal(await page.locator('[data-testid^="agent-chip-"]').count(), 5, 'Drawer must expose all 5 agent targets');
      await page.locator('[data-testid="builder-workspace-input"]').waitFor({ state: 'visible' });
      await page.locator('[data-testid="builder-port-input"]').waitFor({ state: 'visible' });

      // Helper to read manifest JSON & CLI inside drawer
      const readManifestAndCli = async () => {
        await page.locator('[data-testid="output-tab-manifest"]').click();
        await page.waitForTimeout(120);
        const manifestText = await page.locator('[data-testid="output-manifest"] pre').first().innerText();
        const manifest = JSON.parse(manifestText);
        await page.locator('[data-testid="output-tab-cli"]').click();
        await page.waitForTimeout(120);
        const cli = (await page.locator('[data-testid="output-cli"] code').first().innerText()).trim();
        await page.locator('[data-testid="output-tab-requirements"]').click();
        await page.waitForTimeout(100);
        await page.locator('[data-testid="output-requirements"]').waitFor({ state: 'visible' });
        await page.locator('[data-testid="output-tab-prompt"]').click();
        await page.waitForTimeout(120);
        return { manifest, cli };
      };

      // Preset: minimal-monitor (2 modules)
      await page.locator('[data-testid="preset-minimal-monitor"]').click();
      await page.waitForTimeout(180);
      const minimalOut = await readManifestAndCli();
      assert.equal(minimalOut.manifest.modules['core-topography'], true);
      assert.equal(minimalOut.manifest.modules['safety-quarantine'], true);
      assert.equal(minimalOut.manifest.modules['broadcast-obs'], false);
      assert.match(minimalOut.cli, /holotopo\.py\s+builder/i);
      assert.doesNotMatch(minimalOut.cli, /broadcast-obs/);

      // Toggle structural-similarity checkbox -> live prompt & manifest update
      const beforeTogglePrompt = await page.locator('[data-testid="builder-active-panel"]').innerText();
      await page.locator('[data-testid="module-checkbox-structural-similarity"]').click({ force: true });
      await page.waitForTimeout(150);
      const afterTogglePrompt = await page.locator('[data-testid="builder-active-panel"]').innerText();
      assert.notEqual(afterTogglePrompt, beforeTogglePrompt);
      const toggledOut = await readManifestAndCli();
      assert.equal(toggledOut.manifest.modules['structural-similarity'], true);

      // Preset: full-stack (all 7 modules enabled)
      await page.locator('[data-testid="preset-full-stack"]').click();
      await page.waitForTimeout(180);
      const fullOut = await readManifestAndCli();
      for (const mod of CATALOG.modules) {
        assert.equal(fullOut.manifest.modules[mod.id], true, `Full Stack preset must enable ${mod.id}`);
      }

      // Switch prompt modes: Guided (grill) <-> All-at-Once (big) <-> Step-by-Step (modular)
      const grillSnap = await page.locator('[data-testid="builder-active-panel"]').innerText();
      await page.locator('[data-testid="prompt-mode-big"]').click();
      await page.waitForTimeout(150);
      const bigSnap = await page.locator('[data-testid="builder-active-panel"]').innerText();
      await page.locator('[data-testid="prompt-mode-modular"]').click();
      await page.waitForTimeout(150);
      const modSnap = await page.locator('[data-testid="builder-active-panel"]').innerText();
      assert.notEqual(grillSnap, bigSnap);
      assert.notEqual(bigSnap, modSnap);

      // Verify Light/Dark toggle in SiteNav on Builder too
      await page.locator('[data-testid="theme-opt-light"]').click();
      assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-site-theme')), 'light');
      await page.locator('[data-testid="theme-opt-dark"]').click();
      assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-site-theme')), 'dark');

      assert.deepEqual(collectors.apiRequests, [], 'Builder must make zero /api/* calls');
      assertZeroErrors(collectors, 'v3.2 Visual Loadout Builder');
    } finally {
      await context.close();
    }
  });

  test('Guide (#/guide): 0 literal raw backticks, 3 illustrated plates loaded, checklist persistence & Copy feedback', async () => {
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
      // Assert zero literal raw backticks in rendered prose/UI (excluding copyable Markdown <pre> prompts)
      const rawBacktickProse = await page.evaluate(() => {
        const hits = [];
        for (const el of Array.from(document.querySelectorAll('main h1, main h2, main h3, main h4, main p, main li, main label, main td, main th'))) {
          if (el.closest('pre')) continue;
          const txt = el.innerText || '';
          if (txt.includes('`')) hits.push(txt.slice(0, 120));
        }
        return hits;
      });
      assert.deepEqual(
        rawBacktickProse,
        [],
        `Guide page must render 0 literal raw backticks in prose/UI: ${JSON.stringify(rawBacktickProse)}`
      );
      assertNoLegacyBrand(bodyText, 'Guide Page');

      // Verify F1 checklist step 3 mentions --manifest holotopo.local.json & every heading has an id
      assert.match(
        bodyText,
        /--manifest\s+holotopo\.local\.json/i,
        'Guide checklist item 3 must mention --manifest holotopo.local.json'
      );
      const guideMissingHeadingIds = await page.evaluate(() =>
        Array.from(document.querySelectorAll('main h1, main h2, main h3'))
          .filter((h) => !(h.getAttribute('id') || '').trim())
          .map((h) => h.textContent?.trim())
      );
      assert.deepEqual(guideMissingHeadingIds, [], 'Every h1/h2/h3 on #/guide must have a semantic id');

      // Verify ./guide-offline.html serves HTTP 200 and loads cleanly with zero errors
      const offlineRes = await fetch(`${preview.url}/guide-offline.html`);
      assert.equal(offlineRes.status, 200, 'Expected HTTP 200 for /guide-offline.html');
      const offlinePage = await context.newPage();
      const offlineCollectors = attachPageCollectors(offlinePage);
      try {
        await offlinePage.goto(`${preview.url}/guide-offline.html`, { waitUntil: 'networkidle' });
        assert.match(await offlinePage.locator('body').innerText(), /HoloTopo/i);
        assertZeroErrors(offlineCollectors, '/guide-offline.html');
      } finally {
        await offlinePage.close();
      }

      // Verify all 3 illustrated visual plates load cleanly (naturalWidth > 0)
      await page.locator('[data-testid="guide-visual-plates"]').waitFor({ state: 'visible' });
      assert.equal(
        await page.locator('[data-testid="guide-visual-plates"] .guide-plate-img').count(),
        3,
        'Guide must render 3 illustrated visual plates'
      );
      const media = await verifyVisibleMediaLoaded(page, 'Illustrated Guide');
      for (const expected of [
        'plate-fleet-river.png',
        'feat-06-broadcast-obs.png',
        'feat-04-safety-quarantine.png',
      ]) {
        assert.ok(
          media.loadedImages.some((im) => im.src.includes(expected) && im.w > 0),
          `Guide missing loaded visual plate ${expected}`
        );
      }

      // Checklist persistence under holotopo-guide-checklist-v1
      const firstCheck = page.locator('[data-testid^="guide-check-"]').first();
      await firstCheck.waitFor({ state: 'visible', timeout: 8000 });
      const initial = await firstCheck.isChecked();
      await firstCheck.click();
      await page.waitForTimeout(200);
      assert.equal(await firstCheck.isChecked(), !initial);
      assert.ok(
        await page.evaluate(() => Boolean(window.localStorage.getItem('holotopo-guide-checklist-v1'))),
        'Guide checklist must persist under holotopo-guide-checklist-v1'
      );

      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForTimeout(250);
      assert.equal(
        await page.locator('[data-testid^="guide-check-"]').first().isChecked(),
        !initial,
        'Guide checklist state must persist across reloads'
      );

      const copyBtn = page.locator('button', { hasText: /Copy/i }).first();
      if ((await copyBtn.count()) > 0) {
        await copyBtn.click();
        await page.waitForTimeout(200);
        assert.match(await page.locator('body').innerText(), /Copied/i);
      }

      assert.deepEqual(collectors.apiRequests, [], 'Guide must make zero /api/* calls');
      assertZeroErrors(collectors, 'v3.2 Illustrated Guide Page');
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

  test('B&W Textbook (/handbook), /otel, /ontology, Utility Share View, Live Trace CTA & raw llms.txt endpoints', async () => {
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

      // 2. Overview 1-click Copy Agent Setup Prompt & F5 Human-First /handbook (Cold Start first + ?tab= deep link + reload + heading IDs)
      await page.goto(`${preview.url}/`, { waitUntil: 'networkidle' });
      await page.locator('[data-testid="landing-copy-agent-prompt"]').click();
      await page.waitForSelector('[data-testid="fm-launch-feedback"]', { state: 'visible', timeout: 5000 });
      assert.match(await page.locator('[data-testid="fm-launch-feedback"]').innerText(), /Copied/i);

      await page.locator('[data-testid="landing-open-handbook"]').click();
      await page.waitForSelector('[data-testid="handbook-page"]', { timeout: 10000 });
      assert.equal(
        await page.locator('[data-testid="handbook-tab-architecture"]').getAttribute('aria-selected'),
        'true',
        'F5: #/handbook must default to Tab 1 (Cold Start & Architecture)'
      );
      assert.match(
        await page.locator('[data-testid="handbook-page"]').innerText(),
        /THREE-STEP COLD START|Cold Start/i
      );
      assert.ok((await page.locator('[data-testid="handbook-page"] svg').count()) >= 1);
      assertNoLegacyBrand(await page.locator('[data-testid="handbook-page"]').innerText(), 'Handbook Page');

      // Direct deep-link #/handbook?tab=safety opens Tab 4 immediately and survives reload
      await page.goto(`${preview.url}/#/handbook?tab=safety`, { waitUntil: 'networkidle' });
      await page.waitForSelector('[data-testid="handbook-page"]', { timeout: 10000 });
      assert.equal(
        await page.locator('[data-testid="handbook-tab-safety"]').getAttribute('aria-selected'),
        'true',
        'F5: #/handbook?tab=safety must activate Safety Tiers tab immediately'
      );
      assert.match(await page.locator('[data-testid="handbook-page"]').innerText(), /THREE-TIER SAFETY|Safety Tiers/i);
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForSelector('[data-testid="handbook-page"]', { timeout: 10000 });
      assert.equal(
        await page.locator('[data-testid="handbook-tab-safety"]').getAttribute('aria-selected'),
        'true',
        'F5: #/handbook?tab=safety must survive reload'
      );

      // Clicking Tab 2 (Agent Self-Grill) syncs ?tab=grill into URL
      await page.locator('[data-testid="handbook-tab-grill"]').click();
      await page.waitForTimeout(150);
      assert.match(page.url(), /tab=grill/i, 'F5: Switching to Grill tab must sync ?tab=grill in URL');

      // F2 Full-Document Print/PDF + Semantic Heading IDs across /handbook, /otel, and /ontology
      const verifyTextbookPrintAndHeadings = async (routeHash, pageTestId, printBtnTestId) => {
        await page.goto(`${preview.url}/${routeHash}`, { waitUntil: 'networkidle' });
        await page.waitForSelector(`[data-testid="${pageTestId}"]`, { timeout: 10000 });

        // 2a. Emulate print media: all 4 .tb-tabpanel mounted + nav/footer display:none + all headings have unique ids
        await page.emulateMedia({ media: 'print' });
        await page.waitForTimeout(250);
        const printAudit = await page.evaluate(() => {
          const panels = Array.from(document.querySelectorAll('.tb-tabpanel'));
          const nav = document.querySelector('.site-nav');
          const footer = document.querySelector('.site-footer');
          const headings = Array.from(document.querySelectorAll('main h1, main h2, main h3'));
          const missingIds = headings.filter((h) => !(h.getAttribute('id') || '').trim()).map((h) => h.textContent?.trim());
          const allIds = headings.map((h) => (h.getAttribute('id') || '').trim()).filter(Boolean);
          const dupIds = allIds.filter((id, i) => allIds.indexOf(id) !== i);
          return {
            hasPrintAllClass: document.querySelector('.tb-page')?.classList.contains('tb-print-all') ?? false,
            panelCount: panels.length,
            panelHeadings: panels.map((p) => p.querySelector('h2, h3')?.textContent?.trim() || ''),
            navDisplay: nav ? window.getComputedStyle(nav).display : 'none',
            footerDisplay: footer ? window.getComputedStyle(footer).display : 'none',
            headingCount: headings.length,
            missingIds,
            dupIds,
          };
        });
        assert.equal(printAudit.hasPrintAllClass, true, `F2 (${routeHash}): .tb-page must get .tb-print-all under print media`);
        assert.equal(printAudit.panelCount, 4, `F2 (${routeHash}): all 4 .tb-tabpanel sections must mount under print media`);
        assert.equal(printAudit.navDisplay, 'none', `F2 (${routeHash}): .site-nav must hide under print media`);
        assert.equal(printAudit.footerDisplay, 'none', `F2 (${routeHash}): .site-footer must hide under print media`);
        assert.ok(printAudit.headingCount >= 6, `F5 (${routeHash}): expected >=6 headings across full document`);
        assert.deepEqual(printAudit.missingIds, [], `F5 (${routeHash}): missing heading ids`);
        assert.deepEqual(printAudit.dupIds, [], `F5 (${routeHash}): duplicate heading ids`);
        assert.ok(
          printAudit.panelHeadings.every((h) => h.length > 3),
          `F2 (${routeHash}): each printed panel must render its heading: ${JSON.stringify(printAudit.panelHeadings)}`
        );

        await page.emulateMedia({ media: 'screen' });
        await page.waitForTimeout(150);

        // 2b. Stub window.print & click Print / PDF button -> verify 4 .tb-tabpanel mounted when print fires
        await page.evaluate(() => {
          window.__printPanelCount = -1;
          window.print = () => {
            window.__printPanelCount = document.querySelectorAll('.tb-tabpanel').length;
            window.dispatchEvent(new Event('afterprint'));
          };
        });
        await page.locator(`[data-testid="${printBtnTestId}"]`).click();
        await page.waitForFunction(() => window.__printPanelCount >= 0, null, { timeout: 5000 });
        const btnPrintCount = await page.evaluate(() => window.__printPanelCount);
        assert.equal(btnPrintCount, 4, `F2 (${routeHash}): Print / PDF button must mount all 4 panels before window.print()`);
      };

      await verifyTextbookPrintAndHeadings('#/handbook', 'handbook-page', 'handbook-print-btn');
      await verifyTextbookPrintAndHeadings('#/otel', 'otel-spec-page', 'otel-print-btn');
      await verifyTextbookPrintAndHeadings('#/ontology', 'ontology-spec-page', 'ontology-print-btn');

      // F4: 390x844 Phone Zero-Overflow Gate across ALL 6 routes (+ #/handbook?tab=grill)
      await page.setViewportSize({ width: 390, height: 844 });
      for (const routeHash of [
        '#/',
        '#/builder',
        '#/guide',
        '#/handbook',
        '#/handbook?tab=grill',
        '#/otel',
        '#/ontology',
      ]) {
        await page.goto(`${preview.url}/${routeHash}`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(220);
        const sw = await page.evaluate(() => document.documentElement.scrollWidth);
        assert.ok(
          sw <= 390,
          `F4 390x844 phone overflow on ${routeHash}: expected scrollWidth <= 390, got ${sw}px`
        );
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForTimeout(150);

      // 3. Open /otel B&W walkthrough, switch tabs, verify validator & deep link into 3D Trace Theatre
      await page.goto(`${preview.url}/#/otel`, { waitUntil: 'networkidle' });
      await page.waitForSelector('[data-testid="otel-spec-page"]', { timeout: 10000 });
      await page.locator('[data-testid="otel-tab-smoke"]').click();
      await page.waitForTimeout(150);
      await page.locator('[data-testid="otel-copy-smoke"]').click();
      await page.waitForTimeout(150);
      assert.match(await page.locator('[data-testid="otel-spec-page"]').innerText(), /Copied/i);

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

      // 4. Test 1-Click Share View inside quiet utility menu (0px TopBar overflow)
      const topbarOverflow = await page
        .locator('[data-testid="top-strip"]')
        .evaluate((el) => el.scrollWidth - el.clientWidth);
      assert.ok(topbarOverflow <= 1, `Expected TopBar zero horizontal overflow at 1440x900, got ${topbarOverflow}px`);
      await page.locator('[data-testid="topbar-utility-btn"]').click();
      await page.waitForSelector('[data-testid="topbar-utility-menu"]', { state: 'visible', timeout: 5000 });
      await page.locator('[data-testid="share-view-btn"]').click();
      await page.waitForSelector('[data-testid="share-url-banner"]', { timeout: 5000 });
      const shareBannerText = await page.locator('[data-testid="share-url-banner"]').innerText();
      assert.match(shareBannerText, /#\/demo\?.*trace=1/i);

      // 5. Open /ontology B&W walkthrough, verify Collapse -> Unfold stepper & deep link to Drape 3 (Zones / R&D)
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
        'Deep link from /ontology must land directly on Drape 3 (Zones / R&D)'
      );

      // 6. Overview CTA ("Watch live 6 Trace replay ->") launches directly into v3.1 Key 6 Trace Theatre
      await page.goto(`${preview.url}/`, { waitUntil: 'networkidle' });
      await page.locator('[data-testid="cta-start-briefing"]').click();
      await page.waitForSelector('[data-testid="trace-deck"]', { state: 'visible', timeout: 15000 });
      await page.waitForSelector('[data-testid="trace-playlist"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="source-health-strip"]', { state: 'visible', timeout: 5000 });
      assert.equal(
        await page.locator('[data-testid="guided-briefing-overlay"]').count(),
        0,
        'Modal guided briefing overlay must remain retired'
      );

      assert.deepEqual(collectors.apiRequests, [], 'Static textbook & deep links must make zero /api/* calls');
      assertZeroErrors(collectors, 'B&W Textbook /otel /ontology, Live Trace CTA & Copy Prompt');
    } finally {
      await context.close();
    }
  });
});
