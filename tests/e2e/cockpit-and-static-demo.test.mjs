import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import {
  analyzeLocatorPixels,
  attachPageCollectors,
  compareScreenshotBuffers,
  launchChromium,
  startHoloTopoBackend,
  startVitePreview,
} from './chromium-helper.mjs';

const ACME_REPO_IDS = [
  'acme-storefront',
  'acme-billing-api',
  'acme-public-sdk',
  'acme-orchestrator',
  'acme-build-line',
  'acme-telemetry-bus',
  'acme-qa-gate',
  'rnd-drift-probe',
  'rnd-telemetry-v2',
  'rnd-prompt-forge',
  'rnd-model-bench',
  'rnd-chaos-sim',
  'studio-shader-toy',
  'studio-ui-sketch',
  'studio-story-decks',
  'studio-audio-synth',
];

const ACME_CREW_NAMES = [
  'Forge-Bot',
  'Sentinel',
  'Scout',
  'Vesper',
  'Kestrel',
  'Lyra',
];

function assertZeroErrors(collectors, label) {
  const s = collectors.summary();
  assert.deepEqual(s.consoleErrors, [], `${label}: unexpected console errors`);
  assert.deepEqual(s.pageErrors, [], `${label}: unexpected uncaught page errors`);
  assert.deepEqual(s.httpErrors, [], `${label}: unexpected HTTP 4xx/5xx responses`);
  assert.deepEqual(s.failedRequests, [], `${label}: unexpected failed network requests`);
}

function assertNoLegacyBrandInText(text, label) {
  const legacyBrand = ['north', 'wind'].join('');
  assert.equal(
    text.toLowerCase().includes(legacyBrand),
    false,
    `${label}: rendered DOM must not contain legacy estate brand text`
  );
}

async function waitForCockpitReady(page) {
  await page.waitForFunction(
    () => document.documentElement.getAttribute('data-surface') === 'cockpit',
    null,
    { timeout: 15000 }
  );
  const canvas = page.locator('canvas').first();
  await canvas.waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForFunction(() => {
    const c = document.querySelector('canvas');
    if (!c) return false;
    const rect = c.getBoundingClientRect();
    return rect.width >= 300 && rect.height >= 200;
  }, null, { timeout: 15000 });
  await page.waitForTimeout(700);
  return canvas;
}

describe('HoloTopo v3.1 3D Cockpit — Obsidian 2-Column Instrument (Static Preview & Live Local Mode)', () => {
  let browser = null;
  let preview = null;
  let backend = null;

  before(async () => {
    browser = await launchChromium();
    preview = await startVitePreview();
    backend = await startHoloTopoBackend({ seed: true });
  });

  after(async () => {
    await browser?.close();
    await preview?.stop();
    await backend?.stop();
  });

  test('v3.1 Frame-0 obsidian cockpit: 44px hairline TopBar, flush stage strip + Δ ghost delta, 0 (i) icons, Utility menu & right-click pan', async () => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    try {
      await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
      const canvas = await waitForCockpitReady(page);

      const runtimeMeta = await page
        .locator('meta[name="holotopo-runtime"]')
        .getAttribute('content');
      assert.equal(runtimeMeta, 'static', 'Static preview must ship holotopo-runtime=static');
      assert.deepEqual(
        collectors.apiRequests,
        [],
        'Static preview must make ZERO /api/* or /v1/traces network requests'
      );

      // WebGL2 / Canvas non-blank pixel check inside the docked 2-column layout
      const drape1Metrics = await analyzeLocatorPixels(page, canvas);
      assert.ok(
        drape1Metrics.width >= 960 && drape1Metrics.height >= 540,
        `Docked 2-column 3D stage should sit cleanly beside Rail & above Fleet River: got ${drape1Metrics.width}x${drape1Metrics.height}`
      );
      assert.equal(
        drape1Metrics.hasNonBlankPixels,
        true,
        `Canvas appears blank or flat: ${JSON.stringify({ ...drape1Metrics, pngBuffer: undefined })}`
      );

      // Frame-0 docked panels, 44px hairline TopBar, Family-B telemetry, flush stage strip & zero legacy chrome / zero (i) icons
      const frame0Audit = await page.evaluate(() => {
        const topbar = document.querySelector('[data-testid="top-strip"]');
        const isVisible = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return false;
          const s = window.getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0;
        };
        const inspectFamilyB = (selector) => {
          const el = document.querySelector(selector);
          if (!el) return null;
          const cs = window.getComputedStyle(el);
          return {
            tag: el.tagName,
            borderTopStyle: cs.borderTopStyle,
            borderRightStyle: cs.borderRightStyle,
            borderBottomStyle: cs.borderBottomStyle,
            borderLeftStyle: cs.borderLeftStyle,
            backgroundColor: cs.backgroundColor,
            cursor: cs.cursor,
            tooltip: el.getAttribute('data-tooltip') || '',
          };
        };

        return {
          theme: document.querySelector('[data-testid="cockpit-shell"]')?.getAttribute('data-theme') || '',
          topbarOverflowX: topbar ? topbar.scrollWidth - topbar.clientWidth : 999,
          topbarHeight: topbar ? Math.round(topbar.getBoundingClientRect().height) : 0,
          drape1Text: document.querySelector('[data-testid="drape-btn-1"]')?.textContent?.trim() || '',
          drape2Text: document.querySelector('[data-testid="drape-btn-2"]')?.textContent?.trim() || '',
          drape3Text: document.querySelector('[data-testid="drape-btn-3"]')?.textContent?.trim() || '',
          drape4Text: document.querySelector('[data-testid="drape-btn-4"]')?.textContent?.trim() || '',
          linksText: document.querySelector('[data-testid="toggle-links-btn"]')?.textContent?.trim() || '',
          traceText: document.querySelector('[data-testid="toggle-trace-btn"]')?.textContent?.trim() || '',
          modeText: document.querySelector('[data-testid="mode-toggle"]')?.textContent?.trim() || '',
          modeTooltip:
            document.querySelector('[data-testid="mode-toggle"]')?.getAttribute('data-tooltip') ||
            document.querySelector('[data-testid="mode-toggle"]')?.getAttribute('title') ||
            '',
          camResetText: document.querySelector('[data-testid="cam-reset-btn"]')?.textContent?.trim() || '',
          alertsText: document.querySelector('[data-testid="topbar-alerts-btn"]')?.textContent?.trim() || '',
          health: inspectFamilyB('[data-testid="health-pct"]'),
          dirty: inspectFamilyB('[data-testid="dirty-pill"]'),
          otel: inspectFamilyB('[data-testid="otel-pill"]'),
          wt: inspectFamilyB('[data-testid="wt-pill"]'),
          dayBtnCount: document.querySelectorAll('[data-testid^="day-btn-"]').length,
          sourceStripH: Math.round(
            document.querySelector('[data-testid="source-health-strip"]')?.getBoundingClientRect().height ?? 0
          ),
          dockedVisible: {
            activityRiver: isVisible('[data-testid="activity-river"]'),
            pulseSvg: isVisible('[data-testid="river-timeline-svg"]'),
            riverReadout: isVisible('[data-testid="river-readout"]'),
            sourceStrip: isVisible('[data-testid="source-health-strip"]'),
            microscopeRail: isVisible('[data-testid="microscope-rail"]'),
            radarCrew: isVisible('[data-testid="radar-tab-crew"]'),
            radarBuildup: isVisible('[data-testid="radar-tab-buildup"]'),
            radarFlow: isVisible('[data-testid="radar-tab-flow"]'),
            stageFilterBar: isVisible('[data-testid="stage-filter-bar"]'),
            ghostDeltaBtn: isVisible('[data-testid="toggle-ghost-delta-btn"]'),
            stageLegend: isVisible('[data-testid="stage-legend"]'),
            stageHintBrPresent: Boolean(document.querySelector('.stage-hint-br')),
            camResetBtn: isVisible('[data-testid="cam-reset-btn"]'),
            utilityBtn: isVisible('[data-testid="topbar-utility-btn"]'),
          },
          removedCounts: {
            infoButtons: document.querySelectorAll('[data-testid^="info-btn-"]').length,
            topbarSiteBtn: document.querySelectorAll('[data-testid="topbar-site-btn"]').length,
            topbarViewBtn: document.querySelectorAll('[data-testid="topbar-view-btn"]').length,
            topbarMenuBtn: document.querySelectorAll('[data-testid="topbar-menu-btn"]').length,
            topbarMoreBtn: document.querySelectorAll('[data-testid="topbar-more-btn"]').length,
            displayMenuBtn: document.querySelectorAll('[data-testid="display-menu-btn"]').length,
            floatingDock: document.querySelectorAll('[data-testid="floating-stage-dock"]').length,
            peakGlanceCard: document.querySelectorAll('[data-testid="peak-glance-card"]').length,
            traceRibbon: document.querySelectorAll('[data-testid="trace-ribbon"]').length,
            legacyScrubber: document.querySelectorAll('[data-testid="timeline-scrubber"]').length,
          },
        };
      });

      assert.equal(frame0Audit.theme, 'graphite', 'v3.1 cockpit is pure Obsidian Dark (graphite)');
      assert.ok(
        frame0Audit.topbarOverflowX <= 1,
        `TopBar must have 0px horizontal overflow at 1440x900, got ${frame0Audit.topbarOverflowX}px`
      );
      assert.ok(
        frame0Audit.topbarHeight >= 42 && frame0Audit.topbarHeight <= 58,
        `Expected sleek 42-58px hairline TopBar, got ${frame0Audit.topbarHeight}px`
      );
      assert.match(frame0Audit.drape1Text, /1\s*Weariness/i, 'Drape 1 must read "1 Weariness"');
      assert.match(frame0Audit.drape2Text, /2\s*Build-Up/i, 'Drape 2 must read "2 Build-Up"');
      assert.match(frame0Audit.drape3Text, /3\s*Zones\s*\/\s*R&D/i, 'Drape 3 must read "3 Zones / R&D"');
      assert.match(frame0Audit.drape4Text, /4\s*Similarity/i, 'Drape 4 must read "4 Similarity"');
      assert.match(frame0Audit.linksText, /5\s*Links/i, 'Links button must read "5 Links"');
      assert.match(frame0Audit.traceText, /6\s*Trace/i, 'Trace button must read "6 Trace"');
      assert.match(frame0Audit.modeText, /^3\s*AM$/i, 'Mode button must read crisp "3 AM"');
      assert.ok(frame0Audit.modeTooltip.length > 15, '3 AM button must expose a descriptive tooltip/title');
      assert.equal(frame0Audit.camResetText, '0', 'Direct camera reset button must read "0"');
      assert.match(frame0Audit.alertsText, /DRIFT\s*3\s*alerts/i, 'TopBar must show crimson-ink "DRIFT 3 alerts"');
      assert.equal(frame0Audit.dayBtnCount, 14, 'Integrated Fleet River X-axis must render 14 day ticks (D01..D14)');
      assert.ok(
        frame0Audit.sourceStripH >= 20 && frame0Audit.sourceStripH <= 28,
        `Source Health Strip expected ~22px height, got ${frame0Audit.sourceStripH}px`
      );

      for (const [key, visible] of Object.entries(frame0Audit.dockedVisible)) {
        assert.equal(visible, true, `Frame-0 v3.1 obsidian cockpit must render ${key} immediately visible`);
      }

      // Zero (i) icons, zero scattered legacy menus, zero floating popups, zero second stacked scrubber bar
      assert.deepEqual(frame0Audit.removedCounts, {
        infoButtons: 0,
        topbarSiteBtn: 0,
        topbarViewBtn: 0,
        topbarMenuBtn: 0,
        topbarMoreBtn: 0,
        displayMenuBtn: 0,
        floatingDock: 0,
        peakGlanceCard: 0,
        traceRibbon: 0,
        legacyScrubber: 0,
      });

      // Strict Family-B checks on HLTH, DIRTY, OTEL & WT flat borderless telemetry readouts
      for (const [name, meta] of [
        ['health-pct', frame0Audit.health],
        ['dirty-pill', frame0Audit.dirty],
        ['otel-pill', frame0Audit.otel],
        ['wt-pill', frame0Audit.wt],
      ]) {
        assert.ok(meta, `Missing Family-B readout ${name}`);
        assert.equal(meta.borderTopStyle, 'none', `${name} must have border-style: none`);
        assert.equal(meta.borderRightStyle, 'none', `${name} must have border-style: none`);
        assert.equal(meta.borderBottomStyle, 'none', `${name} must have border-style: none`);
        assert.equal(meta.borderLeftStyle, 'none', `${name} must have border-style: none`);
        assert.equal(meta.backgroundColor, 'rgba(0, 0, 0, 0)', `${name} must have transparent background`);
        assert.equal(meta.cursor, 'default', `${name} must have cursor: default`);
        assert.ok(meta.tooltip.length > 15, `${name} must define a descriptive non-empty data-tooltip`);
      }

      // Verify 0px TopBar overflow at 1280x720 in both Observe and 3 AM states
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.waitForTimeout(150);
      const overflow1280Off = await page
        .locator('[data-testid="top-strip"]')
        .evaluate((el) => el.scrollWidth - el.clientWidth);
      assert.ok(overflow1280Off <= 1, `TopBar overflow at 1280x720 (Observe): ${overflow1280Off}px`);
      await page.locator('[data-testid="mode-toggle"]').click();
      await page.waitForTimeout(150);
      assert.equal(await page.locator('[data-testid="mode-toggle"]').getAttribute('aria-pressed'), 'true');
      const overflow1280On = await page
        .locator('[data-testid="top-strip"]')
        .evaluate((el) => el.scrollWidth - el.clientWidth);
      assert.ok(overflow1280On <= 1, `TopBar overflow at 1280x720 (3 AM): ${overflow1280On}px`);
      await page.locator('[data-testid="mode-toggle"]').click();
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForTimeout(200);

      // Flush top-left Stage Filter Bar (ALL / ACTIVE / DRIFT / DIRTY + Δ historical ghost delta)
      for (const fid of ['filter-all', 'filter-active', 'filter-breached', 'toggle-ghost-delta-btn']) {
        await page.locator(`[data-testid="stage-filter-bar"] [data-testid="${fid}"]`).waitFor({ state: 'visible' });
      }
      await page.locator('[data-testid="filter-active"]').click();
      await page.waitForTimeout(120);
      assert.equal(await page.locator('[data-testid="filter-active"]').getAttribute('aria-pressed'), 'true');
      await page.locator('[data-testid="filter-breached"]').click();
      await page.waitForTimeout(120);
      assert.equal(await page.locator('[data-testid="filter-breached"]').getAttribute('aria-pressed'), 'true');
      await page.locator('[data-testid="filter-all"]').click();
      await page.waitForTimeout(120);

      // Toggle Δ ghost delta contours on & confirm visual delta on canvas, then turn back off
      const beforeDeltaBuf = await canvas.screenshot({ type: 'png' });
      await page.locator('[data-testid="toggle-ghost-delta-btn"]').click();
      await page.waitForTimeout(350);
      assert.equal(
        await page.locator('[data-testid="toggle-ghost-delta-btn"]').getAttribute('aria-pressed'),
        'true',
        'Clicking Δ must toggle ghost delta contours active'
      );
      const afterDeltaBuf = await canvas.screenshot({ type: 'png' });
      const deltaDiff = await compareScreenshotBuffers(page, beforeDeltaBuf, afterDeltaBuf);
      assert.ok(
        deltaDiff.changedPixelRatio > 0.0005 || deltaDiff.meanDelta > 0.05,
        `Expected visible Δ ghost delta contours on 3D canvas, got ${JSON.stringify(deltaDiff)}`
      );
      await page.locator('[data-testid="toggle-ghost-delta-btn"]').click();
      await page.waitForTimeout(200);

      // Single far-right Utility Popover (text-scale-m|l|xl, share-view-btn, nav-guide-btn — zero Light theme toggle)
      await page.locator('[data-testid="topbar-utility-btn"]').click();
      await page.waitForSelector('[data-testid="topbar-utility-menu"]', { state: 'visible' });
      for (const utilId of ['text-scale-m', 'text-scale-l', 'text-scale-xl', 'share-view-btn', 'nav-guide-btn']) {
        assert.equal(
          await page.locator(`[data-testid="topbar-utility-menu"] [data-testid="${utilId}"]`).count(),
          1,
          `Utility popover missing ${utilId}`
        );
      }
      assert.equal(
        await page.locator('[data-testid="topbar-utility-menu"] [data-testid="theme-toggle"]').count(),
        0,
        'Obsidian-only v3.1 cockpit must not expose a Light theme toggle'
      );

      // Persistent Text Scale (100% -> 130% persists across reload, resets cleanly to 100%)
      assert.equal(await page.locator('[data-testid="cockpit-shell"]').getAttribute('data-text-scale'), '100');
      const lensFont100 = await page
        .locator('[data-testid="river-lens-pulse"]')
        .evaluate((el) => Number.parseFloat(window.getComputedStyle(el).fontSize));
      await page.locator('[data-testid="text-scale-xl"]').click();
      await page.waitForTimeout(220);
      assert.equal(await page.locator('[data-testid="topbar-utility-menu"]').count(), 1, 'Utility popover stays open on scale preview');
      assert.equal(await page.locator('[data-testid="cockpit-shell"]').getAttribute('data-text-scale'), '130');
      const lensFont130 = await page
        .locator('[data-testid="river-lens-pulse"]')
        .evaluate((el) => Number.parseFloat(window.getComputedStyle(el).fontSize));
      assert.ok(
        lensFont130 > lensFont100 * 1.12,
        `Expected Fleet River lens font size to scale at 130% (100%=${lensFont100}px, 130%=${lensFont130}px)`
      );
      const overflow130 = await page
        .locator('[data-testid="top-strip"]')
        .evaluate((el) => el.scrollWidth - el.clientWidth);
      assert.ok(overflow130 <= 1, `TopBar overflow at 130% text scale: ${overflow130}px`);

      await page.reload({ waitUntil: 'networkidle' });
      await waitForCockpitReady(page);
      assert.equal(
        await page.locator('[data-testid="cockpit-shell"]').getAttribute('data-text-scale'),
        '130',
        'Text scale 130% must persist across reload via localStorage'
      );
      await page.locator('[data-testid="topbar-utility-btn"]').click();
      await page.waitForSelector('[data-testid="topbar-utility-menu"]', { state: 'visible' });
      await page.locator('[data-testid="text-scale-m"]').click();
      await page.waitForTimeout(200);
      assert.equal(await page.locator('[data-testid="cockpit-shell"]').getAttribute('data-text-scale'), '100');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(120);
      assert.equal(await page.locator('[data-testid="topbar-utility-menu"]').count(), 0);

      // Hotkeys 1-4 visible canvas update + dynamic bottom-left stage-legend + 5 Links + 6 Trace + 0 Reset
      await page.keyboard.press('1');
      await page.waitForTimeout(350);
      const leg1 = await page.locator('[data-testid="stage-legend"]').innerText();
      const bufDrape1 = await canvas.screenshot({ type: 'png' });
      await page.keyboard.press('2');
      await page.waitForTimeout(280);
      const leg2 = await page.locator('[data-testid="stage-legend"]').innerText();
      assert.notEqual(leg1, leg2, 'Bottom-left stage-legend must adapt dynamically between Drape 1 and Drape 2');
      await page.keyboard.press('3');
      await page.waitForTimeout(280);
      await page.keyboard.press('4');
      await page.waitForTimeout(450);
      const bufDrape4 = await canvas.screenshot({ type: 'png' });
      const drapeDiff = await compareScreenshotBuffers(page, bufDrape1, bufDrape4);
      assert.ok(
        drapeDiff.changedPixelRatio > 0.002 || drapeDiff.meanDelta > 0.3,
        `Expected visible canvas update between Drape 1 and Drape 4, got ${JSON.stringify(drapeDiff)}`
      );

      await page.keyboard.press('5');
      await page.waitForTimeout(250);
      await page.keyboard.press('6');
      await page.waitForSelector('[data-testid="trace-deck"]', { state: 'visible', timeout: 5000 });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(220);
      await page.keyboard.press('5');
      await page.keyboard.press('1');
      await page.locator('[data-testid="cam-reset-btn"]').click();
      await page.waitForTimeout(350);

      // Right-click pan & contextmenu suppression (no browser context menu, smooth pan, no accidental Microscope drill)
      const ctxPrevented = await page.evaluate(() => {
        const hud = document.querySelector('[data-testid="holo-hud-canvas"]');
        const gl = document.querySelector('[data-testid="holo-canvas"]');
        const e1 = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 });
        const e2 = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 });
        hud?.dispatchEvent(e1);
        gl?.dispatchEvent(e2);
        return { hudPrevented: e1.defaultPrevented, glPrevented: e2.defaultPrevented };
      });
      assert.equal(ctxPrevented.hudPrevented, true, 'hudCanvas must preventDefault() on contextmenu');
      assert.equal(ctxPrevented.glPrevented, true, 'glCanvas must preventDefault() on contextmenu');

      const beforePanBuf = await canvas.screenshot({ type: 'png' });
      const stageBox = await canvas.boundingBox();
      assert.ok(stageBox, 'Canvas bounding box required for right-click pan check');
      const panStartX = stageBox.x + stageBox.width * 0.5;
      const panStartY = stageBox.y + stageBox.height * 0.5;
      await page.mouse.move(panStartX, panStartY);
      await page.mouse.down({ button: 'right' });
      await page.mouse.move(panStartX + 140, panStartY + 55, { steps: 10 });
      await page.mouse.up({ button: 'right' });
      await page.waitForTimeout(300);
      assert.equal(
        await page.locator('[data-testid="back-to-radar-btn"]').count(),
        0,
        'Right-click pan must never accidentally select a peak into Microscope'
      );
      const afterPanBuf = await canvas.screenshot({ type: 'png' });
      const panDiff = await compareScreenshotBuffers(page, beforePanBuf, afterPanBuf);
      assert.ok(
        panDiff.changedPixelRatio > 0.01 || panDiff.meanDelta > 1.0,
        `Expected visible camera pan on right-click drag, got ${JSON.stringify(panDiff)}`
      );
      await page.locator('[data-testid="cam-reset-btn"]').click();
      await page.waitForTimeout(350);

      assertNoLegacyBrandInText(await page.locator('body').innerText(), 'v3.1 Frame-0 Cockpit');
      assert.deepEqual(collectors.apiRequests, [], 'Static Preview must never trigger /api/* requests');
      assertZeroErrors(collectors, 'v3.1 Frame-0 Obsidian Cockpit');
    } finally {
      await context.close();
    }
  });

  test('v3.1 Multi-Viewport Ergonomics Gate across 4 viewports (1280/1440/1920/2560) × 100%/115%/130%', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    const VIEWPORTS = [
      { width: 1280, height: 720 },
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 },
      { width: 2560, height: 1440 },
    ];
    const SCALES = [
      { id: 'm', pct: '100' },
      { id: 'l', pct: '115' },
      { id: 'xl', pct: '130' },
    ];

    try {
      await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
      await waitForCockpitReady(page);

      // 1. 12-cell docked 2-column matrix: TopBar 42-58px & 0px overflow, stageRight <= railLeft, 0 collisions, 0 edge clips
      const fontByViewportScale = {};
      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.waitForTimeout(220);
        fontByViewportScale[vp.width] = {};

        for (const sc of SCALES) {
          await page.locator('[data-testid="topbar-utility-btn"]').click();
          await page.waitForSelector('[data-testid="topbar-utility-menu"]', { state: 'visible' });
          await page.locator(`[data-testid="text-scale-${sc.id}"]`).click();
          await page.waitForTimeout(160);
          assert.equal(
            await page.locator('[data-testid="topbar-utility-menu"]').count(),
            1,
            'Utility popover must stay open while switching text scale'
          );
          await page.keyboard.press('Escape');
          await page.waitForTimeout(260);

          const cell = await page.evaluate(() => {
            const tb = document.querySelector('[data-testid="top-strip"]');
            const tbRect = tb.getBoundingClientRect();
            const d1 = document.querySelector('[data-testid="drape-btn-1"]');
            const d1Style = window.getComputedStyle(d1);
            const tbButtons = Array.from(tb.querySelectorAll('button')).filter((b) => {
              const s = window.getComputedStyle(b);
              const r = b.getBoundingClientRect();
              return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0;
            });
            const clippedTb = tbButtons
              .filter((b) => {
                const r = b.getBoundingClientRect();
                return r.left < tbRect.left - 1 || r.right > tbRect.right + 1 || b.scrollWidth > b.clientWidth + 1;
              })
              .map((b) => b.innerText.trim());

            const stage = document.querySelector('[data-testid="holo-stage"]').getBoundingClientRect();
            const rail = document.querySelector('[data-testid="microscope-rail"]').getBoundingClientRect();
            const riverHdr = document.querySelector('.river-header');
            const collapseBtn = document.querySelector('[data-testid="river-collapse-btn"]').getBoundingClientRect();
            const srcStrip = document.querySelector('[data-testid="source-health-strip"]').getBoundingClientRect();

            const hud = document.querySelector('[data-testid="holo-hud-canvas"]');
            const hudBox = hud.getBoundingClientRect();
            const labels = hud.__holoLabelRects || [];
            const seaRects = hud.__holoSeaFloorRects || [];
            const obsSelectors = ['[data-testid="stage-filter-bar"]', '[data-testid="stage-legend"]', '.stage-hint-br'];
            const obsRects = obsSelectors
              .map((sel) => document.querySelector(sel)?.getBoundingClientRect())
              .filter((r) => r && r.width > 0 && r.height > 0)
              .map((r) => ({ x: r.left - hudBox.left, y: r.top - hudBox.top, w: r.width, h: r.height }));
            const overlap = (a, b) =>
              !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);

            let seaOverlaps = 0;
            let obsOverlaps = 0;
            let clippedLabels = 0;
            let minLabelY = 9999;
            for (const lr of labels) {
              if (lr.y < minLabelY) minLabelY = lr.y;
              if (lr.x < 0 || lr.y < 0 || lr.x + lr.w > stage.width + 1 || lr.y + lr.h > stage.height + 1) {
                clippedLabels += 1;
              }
              for (const sr of seaRects) {
                if (overlap(lr, sr)) seaOverlaps += 1;
              }
              for (const ob of obsRects) {
                if (overlap(lr, ob)) obsOverlaps += 1;
              }
            }

            return {
              scale: document.querySelector('[data-testid="cockpit-shell"]')?.getAttribute('data-text-scale'),
              tbH: Math.round(tbRect.height),
              tbOverflow: tb.scrollWidth - tb.clientWidth,
              clippedTb,
              stageRight: stage.right,
              railLeft: rail.left,
              riverHdrOverflow: riverHdr.scrollWidth - riverHdr.clientWidth,
              collapseBtnRight: collapseBtn.right,
              srcStripH: Math.round(srcStrip.height),
              drape1Fs: Number.parseFloat(d1Style.fontSize),
              riverLensFs: Number.parseFloat(
                window.getComputedStyle(document.querySelector('[data-testid="river-lens-pulse"]')).fontSize
              ),
              labelCount: labels.length,
              labelCollisions: Number(hud.dataset.labelCollisions ?? '-1'),
              seaOverlaps,
              obsOverlaps,
              clippedLabels,
              minLabelY,
              stageHintBrVisible: (() => {
                const el = document.querySelector('.stage-hint-br');
                if (!el) return false;
                const s = window.getComputedStyle(el);
                const r = el.getBoundingClientRect();
                return s.display !== 'none' && r.width > 0 && r.height > 0;
              })(),
            };
          });

          assert.equal(cell.scale, sc.pct, `Expected data-text-scale=${sc.pct}`);
          assert.ok(
            cell.tbH >= 42 && cell.tbH <= 58,
            `TopBar height out of 42-58px at ${vp.width}x${vp.height} @ ${sc.pct}%: ${cell.tbH}px`
          );
          assert.ok(cell.tbOverflow <= 1, `TopBar overflow at ${vp.width}x${vp.height} @ ${sc.pct}%: ${cell.tbOverflow}px`);
          assert.deepEqual(cell.clippedTb, [], `Clipped TopBar items at ${vp.width}x${vp.height} @ ${sc.pct}%`);
          assert.ok(
            cell.stageRight <= cell.railLeft + 1,
            `3D stage bleeds behind right rail at ${vp.width}x${vp.height} @ ${sc.pct}%: stageRight=${cell.stageRight}, railLeft=${cell.railLeft}`
          );
          assert.ok(
            cell.collapseBtnRight <= cell.railLeft + 1 && cell.riverHdrOverflow <= 1,
            `River Header overflow/clip at ${vp.width}x${vp.height} @ ${sc.pct}%: ${JSON.stringify(cell)}`
          );
          assert.ok(cell.srcStripH >= 20 && cell.srcStripH <= 28, `Source strip height out of band: ${cell.srcStripH}px`);
          assert.equal(cell.labelCount, 16, `Expected 16 placed 3D labels at ${vp.width}x${vp.height} @ ${sc.pct}%`);
          assert.equal(cell.labelCollisions, 0, `Nameplate collisions at ${vp.width}x${vp.height} @ ${sc.pct}%: ${cell.labelCollisions}`);
          assert.equal(cell.seaOverlaps, 0, `Sea-floor overlaps at ${vp.width}x${vp.height} @ ${sc.pct}%`);
          assert.equal(cell.obsOverlaps, 0, `Stage periphery obstacle overlaps at ${vp.width}x${vp.height} @ ${sc.pct}%`);
          assert.equal(cell.clippedLabels, 0, `Edge-clipped 3D labels at ${vp.width}x${vp.height} @ ${sc.pct}%`);
          assert.ok(
            cell.minLabelY >= 12,
            `Top-edge peak nameplate headroom < 12px at ${vp.width}x${vp.height} @ ${sc.pct}%: minLabelY=${cell.minLabelY}px`
          );
          if (vp.width >= 1920) {
            assert.equal(cell.stageHintBrVisible, true, `.stage-hint-br must be visible on wide viewport ${vp.width}x${vp.height}`);
          }

          fontByViewportScale[vp.width][sc.id] = { drape1Fs: cell.drape1Fs, riverLensFs: cell.riverLensFs };
        }
      }

      // Optical scaling monotonically increases 100% < 115% < 130% on 1920 & 2560 (while sleek TopBar stays capped <= 14.5px)
      for (const w of [1920, 2560]) {
        assert.ok(
          fontByViewportScale[w].m.riverLensFs < fontByViewportScale[w].l.riverLensFs &&
            fontByViewportScale[w].l.riverLensFs < fontByViewportScale[w].xl.riverLensFs,
          `Workspace chrome font must strictly scale 100% < 115% < 130% at ${w}px: ${JSON.stringify(fontByViewportScale[w])}`
        );
        assert.ok(
          fontByViewportScale[w].m.drape1Fs <= fontByViewportScale[w].l.drape1Fs &&
            fontByViewportScale[w].l.drape1Fs <= fontByViewportScale[w].xl.drape1Fs,
          `TopBar font must scale non-decreasingly at ${w}px: ${JSON.stringify(fontByViewportScale[w])}`
        );
      }

      // 2. Hover Reticles (west & east, plus mid-trace reticle) & TraceDeck legibility
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.locator('[data-testid="topbar-utility-btn"]').click();
      await page.locator('[data-testid="text-scale-m"]').click();
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);

      for (const repoId of ['acme-public-sdk', 'studio-audio-synth']) {
        const pt = await page.evaluate((id) => {
          const hud = document.querySelector('[data-testid="holo-hud-canvas"]');
          const box = hud.getBoundingClientRect();
          const r = (hud.__holoLabelRects || []).find((x) => x.repoId === id);
          return r ? { x: box.left + r.x + r.w * 0.5, y: box.top + r.y + r.h * 0.5 } : null;
        }, repoId);
        assert.ok(pt, `Missing __holoLabelRects entry for ${repoId}`);
        await page.mouse.move(pt.x, pt.y, { steps: 4 });
        await page.waitForSelector('[data-testid="hud-reticle"]', { state: 'visible', timeout: 5000 });
        const ret = await page.locator('[data-testid="hud-reticle"]').evaluate((el) => {
          const r = el.getBoundingClientRect();
          const l1 = el.querySelector('.reticle-l1');
          const l2 = el.querySelector('.reticle-l2');
          return {
            left: r.left,
            right: r.right,
            top: r.top,
            bottom: r.bottom,
            vw: window.innerWidth,
            vh: window.innerHeight,
            l1Overflow: l1 ? l1.scrollWidth - l1.clientWidth : 0,
            l2Overflow: l2 ? l2.scrollWidth - l2.clientWidth : 0,
          };
        });
        assert.ok(
          ret.left >= 4 && ret.right <= ret.vw - 4 && ret.top >= 40 && ret.bottom <= ret.vh - 4,
          `Hover reticle bleed on ${repoId}: ${JSON.stringify(ret)}`
        );
        assert.ok(
          ret.l1Overflow <= 1 && ret.l2Overflow <= 1,
          `Hover reticle truncated on ${repoId}: ${JSON.stringify(ret)}`
        );
      }
      await page.mouse.move(10, 120);

      // TraceDeck lineHeight >= 1.15 * fontSize AND mid-trace Hover Reticle stays active!
      await page.keyboard.press('6');
      await page.waitForSelector('[data-testid="trace-deck"]', { state: 'visible', timeout: 5000 });
      const deckLh = await page.locator('[data-testid="trace-deck"]').evaluate((el) => {
        const cs = window.getComputedStyle(el);
        const fs = Number.parseFloat(cs.fontSize);
        const lh = Number.parseFloat(cs.lineHeight);
        return { fs, lh, ratio: fs > 0 ? lh / fs : 0 };
      });
      assert.ok(deckLh.ratio >= 1.15, `TraceDeck line-height ratio < 1.15: ${JSON.stringify(deckLh)}`);

      const midTracePt = await page.evaluate(() => {
        const hud = document.querySelector('[data-testid="holo-hud-canvas"]');
        const box = hud.getBoundingClientRect();
        const r = (hud.__holoLabelRects || []).find((x) => x.repoId === 'acme-qa-gate');
        return r ? { x: box.left + r.x + r.w * 0.5, y: box.top + r.y + r.h * 0.5 } : null;
      });
      assert.ok(midTracePt, 'Expected acme-qa-gate label rect during 6 Trace');
      await page.mouse.move(midTracePt.x, midTracePt.y, { steps: 4 });
      await page.waitForSelector('[data-testid="hud-reticle"]', { state: 'visible', timeout: 5000 });
      await page.locator('[data-testid="trace-exit-btn"]').click();

      assert.deepEqual(collectors.apiRequests, [], 'Ergonomics gate must make zero /api/* calls');
      assertZeroErrors(collectors, 'v3.1 Multi-Viewport Ergonomics Gate');
    } finally {
      await context.close();
    }
  });

  test('v3.1 Symmetric Right Rail (Crew / Build-Up / Flow <-> Live / Code / Runs), Peer-Hop BackStack, Drill Breadcrumb, Golden Arcs & Key 6 Trace', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    try {
      await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
      const canvas = await waitForCockpitReady(page);

      // --- 1. OVERVIEW RADAR: Crew (default, 6 Acme Crew) | Build-Up (16 Acme repos) | Flow (hop chips + OTel) ---
      await page.locator('[data-testid="microscope-rail"]').waitFor({ state: 'visible' });
      assert.equal(
        await page.locator('[data-testid="radar-tab-crew"]').getAttribute('aria-selected'),
        'true',
        'Radar must default to Crew tab on Frame 0'
      );
      await page.waitForSelector('[data-testid="pilot-watchlist"]', { state: 'visible', timeout: 5000 });
      const crewText = await page.locator('[data-testid="pilot-watchlist"]').innerText();
      for (const pilot of ACME_CREW_NAMES) {
        assert.ok(crewText.includes(pilot), `Radar Crew tab missing Acme Factory crew member "${pilot}"`);
      }
      assertNoLegacyBrandInText(crewText, 'Radar Crew tab');

      // Tab 2: Build-Up (exact 16 Acme Software Factory repo hairline rows)
      await page.locator('[data-testid="radar-tab-buildup"]').click();
      await page.waitForSelector('[data-testid="radar-buildup-list"]', { state: 'visible', timeout: 5000 });
      const cardIds = await page
        .locator('[data-testid="radar-buildup-list"] [data-testid^="repo-card-"]')
        .evaluateAll((els) =>
          els.map((el) => el.getAttribute('data-testid').replace(/^repo-card-/, '')).sort()
        );
      assert.deepEqual(cardIds, [...ACME_REPO_IDS].sort(), 'Build-Up tab must list exact 16 Acme Factory repos');

      // Tab 3: Flow (clickable repoA -> repoB hop chips + OTLP spans)
      await page.locator('[data-testid="radar-tab-flow"]').click();
      await page.waitForSelector('[data-testid="radar-flow-panel"]', { state: 'visible', timeout: 5000 });
      assert.ok((await page.locator('[data-testid^="flow-hop-"]').count()) >= 1, 'Flow tab must render clickable hop chips');
      assert.ok((await page.locator('[data-testid="otel-span-row"]').count()) >= 1, 'Flow tab must render live OTLP spans');

      // --- 2. PEAK MICROSCOPE (Live / Code / Runs) + DRILL BREADCRUMB + SPOTLIGHT CURVE + PEER-HOP BACKSTACK ---
      await page.locator('[data-testid="radar-tab-buildup"]').click();
      await page.locator('[data-testid="repo-card-acme-qa-gate"]').click();
      await page.waitForSelector('[data-testid="back-to-radar-btn"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="drill-breadcrumb"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="plot-live-panel"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="pulse-spotlight-pill"]', { state: 'visible', timeout: 5000 });
      assert.equal(await page.locator('[data-testid="pulse-spotlight-curve"]').count(), 1);
      assert.match(await page.locator('[data-testid="pulse-spotlight-pill"]').innerText(), /acme-qa-gate/i);
      assert.match(await page.locator('[data-testid="drill-breadcrumb"]').innerText(), /acme-qa-gate/i);
      assert.equal(
        await page.locator('[data-testid^="info-btn-"]').count(),
        0,
        'Active Peak Microscope must contain zero (i) icons'
      );

      // Verify Code & Runs tabs inside Peak Microscope
      await page.locator('[data-testid="plot-tab-code"]').click();
      await page.waitForSelector('[data-testid="plot-code-panel"]', { state: 'visible', timeout: 5000 });
      await page.locator('[data-testid="plot-tab-runs"]').click();
      await page.waitForSelector('[data-testid="plot-runs-panel"]', { state: 'visible', timeout: 5000 });
      await page.locator('[data-testid="plot-tab-live"]').click();
      await page.waitForSelector('[data-testid="plot-live-panel"]', { state: 'visible', timeout: 5000 });

      // Click a → peer-repo hop pill inside Live tab -> jumps to peer and pushes acme-qa-gate onto repoBackStack!
      const peerHopBtn = page.locator('[data-testid^="peer-hop-"]').first();
      await peerHopBtn.waitFor({ state: 'visible', timeout: 5000 });
      const peerRepoId = (await peerHopBtn.getAttribute('data-testid')).replace(/^peer-hop-/, '');
      await peerHopBtn.hover();
      await page.waitForTimeout(160);
      await peerHopBtn.click();
      await page.waitForSelector('[data-testid="crumb-prev-repo-btn"]', { state: 'visible', timeout: 5000 });
      assert.match(
        await page.locator('[data-testid="pulse-spotlight-pill"]').innerText(),
        new RegExp(peerRepoId, 'i'),
        `Spotlight must follow hopped peer repo ${peerRepoId}`
      );
      assert.match(
        await page.locator('[data-testid="back-to-radar-btn"]').innerText(),
        /acme-qa-gate/i,
        'Back button must show previous peak from repoBackStack (← acme-qa-gate)'
      );

      // Pop backStack -> returns cleanly to acme-qa-gate, then back to Radar Overview
      await page.locator('[data-testid="back-to-radar-btn"]').click();
      await page.waitForTimeout(200);
      assert.match(await page.locator('[data-testid="pulse-spotlight-pill"]').innerText(), /acme-qa-gate/i);
      await page.locator('[data-testid="crumb-overview-btn"]').click();
      await page.waitForSelector('[data-testid="radar-tab-crew"]', { state: 'visible', timeout: 5000 });
      assert.equal(await page.locator('[data-testid="drill-breadcrumb"]').count(), 0);
      assert.equal(await page.locator('[data-testid="pulse-spotlight-pill"]').count(), 0);

      // --- 3. RAIL COLLAPSE (») <-> STAGE REOPEN (« Radar) ---
      await page.locator('[data-testid="rail-collapse-btn"]').click();
      await page.waitForSelector('[data-testid="stage-open-radar-btn"]', { state: 'visible', timeout: 5000 });
      assert.equal(await page.locator('[data-testid="microscope-rail"]').count(), 0);
      await page.waitForTimeout(200);
      const expandedCanvasBox = await canvas.boundingBox();
      assert.ok(
        expandedCanvasBox && expandedCanvasBox.width >= 1434,
        `Collapsing Right Rail must expand 3D stage to full width (~1440px), got ${expandedCanvasBox?.width}`
      );
      await page.locator('[data-testid="stage-open-radar-btn"]').click();
      await page.waitForSelector('[data-testid="microscope-rail"]', { state: 'visible', timeout: 5000 });
      assert.equal(await page.locator('[data-testid="stage-open-radar-btn"]').count(), 0);

      // --- 4. KEY 6 TRACE THEATRE (Right Trace Playlist + Bottom Origin->Destination TraceDeck + Source Strip) ---
      await page.locator('[data-testid="toggle-trace-btn"]').click();
      await page.waitForSelector('[data-testid="trace-deck"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="trace-playlist"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="trace-explainer-strip"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="source-health-strip"]', { state: 'visible', timeout: 5000 });
      await page.locator('[data-testid="trace-next-btn"]').click();
      await page.waitForTimeout(180);

      // Exit Trace Theatre -> restores Symmetric Radar + Fleet River
      await page.locator('[data-testid="trace-exit-btn"]').click();
      await page.waitForSelector('[data-testid="radar-tab-crew"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="pulse-waveform"]', { state: 'visible', timeout: 5000 });
      assert.equal(await page.locator('[data-testid="trace-deck"]').count(), 0);

      assert.deepEqual(collectors.apiRequests, [], 'Docked Radar / Microscope / Trace must make zero /api/* calls');
      assertZeroErrors(collectors, 'v3.1 Symmetric Radar, Microscope & Trace Theatre');
    } finally {
      await context.close();
    }
  });

  test('v3.1 Whisper-Quiet Fleet River: Dot-Toggle Lenses (Pulse/Crew/Zones/OTel), Integrated D01..D14 Axis, Compact/Std/Tall/½, Drag Scrub & 22px Source Strip', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    try {
      await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
      const canvas = await waitForCockpitReady(page);

      // Fleet River, Integrated D01..D14 X-Axis, ▶ 14d & 22px Source Health Strip visible on Frame 0
      await page.waitForSelector('[data-testid="pulse-waveform"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="river-timeline-svg"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="pulse-fader-handle"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="timeline-play-btn"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="source-health-strip"]', { state: 'visible', timeout: 5000 });

      const faultSpikes = await page.locator('[data-testid="pulse-fault-spike"]').count();
      assert.ok(faultSpikes >= 3, `Expected Sacred Red Pulse fault spikes, got ${faultSpikes}`);
      assert.equal(await page.locator('[data-testid^="day-btn-"]').count(), 14, 'Expected 14 integrated day ticks');
      assert.equal(
        await page.locator('[data-testid="day-btn-14"]').getAttribute('aria-pressed'),
        'true',
        'Default day must be D14'
      );
      const srcStripText = await page.locator('[data-testid="source-health-strip"]').innerText();
      assert.match(srcStripText, /crew/i);
      assert.match(srcStripText, /otel/i);
      assert.match(srcStripText, /guardrails/i);

      // --- 1. DOT-TOGGLE 4-LENS OVERLAY & DOUBLE-CLICK SOLO (pulse | crew | zones | otel) ---
      const readLensState = () =>
        page.evaluate(() => {
          const pressed = (id) =>
            document.querySelector(`[data-testid="river-lens-${id}"]`)?.getAttribute('aria-pressed') === 'true';
          const readout = document.querySelector('[data-testid="river-readout"]');
          const svgPaths = document.querySelectorAll('[data-testid="river-timeline-svg"] path').length;
          return {
            pulse: pressed('pulse'),
            crew: pressed('crew'),
            zones: pressed('zones'),
            otel: pressed('otel'),
            isMulti: readout?.classList.contains('is-multi') ?? false,
            readoutText: readout?.innerText?.trim() || '',
            svgPaths,
          };
        });

      const soloPulse = await readLensState();
      assert.deepEqual(
        { pulse: soloPulse.pulse, crew: soloPulse.crew, zones: soloPulse.zones, otel: soloPulse.otel },
        { pulse: true, crew: false, zones: false, otel: false },
        'Frame-0 Fleet River must start with Pulse solo active'
      );
      assert.equal(soloPulse.isMulti, false);

      // Click Crew -> stacks Pulse + Crew simultaneously
      await page.locator('[data-testid="river-lens-crew"]').click();
      await page.waitForTimeout(180);
      const pulseCrew = await readLensState();
      assert.equal(pulseCrew.pulse && pulseCrew.crew, true);
      assert.equal(pulseCrew.isMulti, true);
      assert.ok(pulseCrew.svgPaths > soloPulse.svgPaths, 'Overlaying Crew must add curves to SVG');
      assert.notEqual(pulseCrew.readoutText, soloPulse.readoutText);

      // Click OTel -> stacks Pulse + Crew + OTel
      await page.locator('[data-testid="river-lens-otel"]').click();
      await page.waitForTimeout(180);
      const tripleOverlay = await readLensState();
      assert.equal(tripleOverlay.pulse && tripleOverlay.crew && tripleOverlay.otel, true);
      assert.ok(tripleOverlay.svgPaths > pulseCrew.svgPaths, 'Overlaying OTel must add curves to SVG');

      // Double-click Zones / R&D -> solos Zones exclusively
      await page.locator('[data-testid="river-lens-zones"]').dblclick();
      await page.waitForTimeout(180);
      const soloZones = await readLensState();
      assert.deepEqual(
        { pulse: soloZones.pulse, crew: soloZones.crew, zones: soloZones.zones, otel: soloZones.otel },
        { pulse: false, crew: false, zones: true, otel: false },
        'Double-clicking Zones / R&D must solo Zones'
      );
      assert.equal(soloZones.isMulti, false);

      // Double-click OTel -> solos OTel; double-click Pulse -> restores Pulse
      await page.locator('[data-testid="river-lens-otel"]').dblclick();
      await page.waitForTimeout(160);
      assert.equal((await readLensState()).otel, true);
      await page.locator('[data-testid="river-lens-pulse"]').dblclick();
      await page.waitForTimeout(160);

      // --- 2. PLAIN-TEXT COMPACT / STD / TALL / ½ DETENTS + DRAGGABLE SPLITTER + SLIM COLLAPSE ---
      assert.match((await page.locator('[data-testid="detent-compact"]').innerText()).trim(), /^Compact$/i);
      assert.match((await page.locator('[data-testid="detent-std"]').innerText()).trim(), /^Std$/i);
      assert.match((await page.locator('[data-testid="detent-tall"]').innerText()).trim(), /^Tall$/i);
      assert.equal((await page.locator('[data-testid="detent-half"]').innerText()).trim(), '½');

      const stdBox = await page.locator('[data-testid="activity-river"]').boundingBox();
      assert.ok(stdBox && stdBox.height >= 165, `Expected Std Fleet River height >= 165px, got ${stdBox?.height}`);

      // Click ½ Half-Screen -> >= 420px at 1440x900, 0px header overflow, 0 label collisions
      await page.locator('[data-testid="detent-half"]').click();
      await page.waitForTimeout(300);
      const halfAudit = await page.evaluate(() => {
        const dock = document.querySelector('[data-testid="activity-river"]').getBoundingClientRect();
        const hdr = document.querySelector('.river-header');
        const hud = document.querySelector('[data-testid="holo-hud-canvas"]');
        return {
          dockH: dock.height,
          hdrOverflow: hdr.scrollWidth - hdr.clientWidth,
          labelCollisions: Number(hud.dataset.labelCollisions ?? '-1'),
        };
      });
      assert.ok(halfAudit.dockH >= 420, `Expected ½ Half-Screen river height >= 420px, got ${halfAudit.dockH}px`);
      assert.ok(halfAudit.hdrOverflow <= 1, `River Header overflow at ½: ${halfAudit.hdrOverflow}px`);
      assert.equal(halfAudit.labelCollisions, 0, '3D nameplates must have 0 collisions at ½ Half-Screen');

      // Double-click draggable top splitter handle toggles ½ <-> Std cleanly
      const handle = page.locator('[data-testid="river-resize-handle"]');
      await handle.waitFor({ state: 'visible', timeout: 5000 });
      await handle.dblclick();
      await page.waitForTimeout(250);
      const afterDblToStd = await page.locator('[data-testid="activity-river"]').boundingBox();
      assert.ok(
        afterDblToStd && afterDblToStd.height <= 300,
        `Double-clicking river-resize-handle from ½ must toggle back to Std, got ${afterDblToStd?.height}px`
      );

      // Drag river-resize-handle upward by 140px -> smoothly increases river-dock height
      const handleBox = await handle.boundingBox();
      assert.ok(handleBox, 'river-resize-handle boundingBox required');
      const dragX = handleBox.x + handleBox.width * 0.5;
      const dragY = handleBox.y + handleBox.height * 0.5;
      await page.mouse.move(dragX, dragY);
      await page.mouse.down();
      await page.mouse.move(dragX, dragY - 140, { steps: 10 });
      await page.mouse.up();
      await page.waitForTimeout(200);
      const afterDragBox = await page.locator('[data-testid="activity-river"]').boundingBox();
      assert.ok(
        afterDragBox && afterDragBox.height > afterDblToStd.height + 90,
        `Dragging river-resize-handle up must expand dock height (before=${afterDblToStd.height}px, after=${afterDragBox?.height}px)`
      );

      // Restore Std, test slim collapse toggle & re-expand
      await page.locator('[data-testid="detent-std"]').click();
      await page.waitForTimeout(180);
      await page.locator('[data-testid="river-collapse-btn"]').click();
      await page.waitForTimeout(220);
      const collapsedBox = await page.locator('[data-testid="activity-river"]').boundingBox();
      assert.ok(
        collapsedBox && collapsedBox.height <= 70,
        `Collapsed Fleet River should fold down to slim bar, got ${collapsedBox?.height}px`
      );
      assert.equal(await page.locator('[data-testid="pulse-waveform"]').count(), 0);
      await page.locator('[data-testid="river-collapse-btn"]').click();
      await page.waitForSelector('[data-testid="pulse-waveform"]', { state: 'visible', timeout: 5000 });
      await page.waitForTimeout(220);

      // --- 3. INTEGRATED D01..D14 AXIS CLICK + POINTER DRAG TIME-MACHINE SCRUB ---
      const bufDay14 = await canvas.screenshot({ type: 'png' });

      // Click D09 directly on integrated X-axis -> rewinds cleanly
      await page.locator('[data-testid="day-btn-9"]').click();
      await page.waitForSelector('[data-testid="timeshift-anchor"]', { state: 'visible', timeout: 5000 });
      assert.equal(await page.locator('[data-testid="day-btn-9"]').getAttribute('aria-pressed'), 'true');
      await page.locator('[data-testid="return-latest-day-btn"]').click();
      await page.waitForTimeout(300);
      assert.equal(await page.locator('[data-testid="timeshift-anchor"]').count(), 0);

      // Real pointer-down + continuous horizontal drag across river-timeline-svg (Day 14 -> Day 06)
      const waveBox = await page.locator('[data-testid="river-timeline-svg"]').boundingBox();
      assert.ok(waveBox && waveBox.width > 400, 'Pulse waveform SVG must be visible and wide');
      const day14X = waveBox.x + waveBox.width * (((13 + 0.38) / 14) * 0.86);
      const day09X = waveBox.x + waveBox.width * (((8 + 0.38) / 14) * 0.86);
      const day06X = waveBox.x + waveBox.width * (((5 + 0.38) / 14) * 0.86);
      const midY = waveBox.y + waveBox.height * 0.5;

      await page.mouse.move(day14X, midY);
      await page.mouse.down();
      await page.mouse.move(day09X, midY, { steps: 10 });
      await page.waitForTimeout(120);
      assert.match(
        await page.locator('[data-testid="timeshift-anchor"]').innerText(),
        /REWOUND/i,
        'Mid-drag must continuously update rewound day state'
      );
      await page.mouse.move(day06X, midY, { steps: 10 });
      await page.mouse.up();
      await page.mouse.move(10, 450);
      await page.waitForTimeout(750);

      const anchorText = await page.locator('[data-testid="timeshift-anchor"]').innerText();
      assert.match(anchorText, /REWOUND/i);
      assert.match(anchorText, /Day\s*06/i);
      assert.match(anchorText, /Drift Probe/i);

      const bufDay06 = await canvas.screenshot({ type: 'png' });
      const dayDiff = await compareScreenshotBuffers(page, bufDay14, bufDay06);
      assert.ok(
        dayDiff.changedPixelRatio > 0.002 || dayDiff.meanDelta > 0.3,
        `Expected visible 3D relief morph between Day 14 and Day 06, got ${JSON.stringify(dayDiff)}`
      );

      // Click Return to Live Day 14 -> restores Day 14 & hides Rewind Anchor
      await page.locator('[data-testid="return-latest-day-btn"]').click();
      await page.waitForTimeout(350);
      assert.equal(await page.locator('[data-testid="timeshift-anchor"]').count(), 0);
      assert.equal(await page.locator('[data-testid="day-btn-14"]').getAttribute('aria-pressed'), 'true');

      assert.deepEqual(collectors.apiRequests, [], 'Fleet River Time-Machine must not call /api/* in static mode');
      assertZeroErrors(collectors, 'v3.1 Whisper-Quiet Fleet River');
    } finally {
      await context.close();
    }
  });

  test('Static Preview Mode: 3 AM lock shows honest static replay banner without backend calls', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    try {
      await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
      await waitForCockpitReady(page);

      await page.locator('[data-testid="mode-toggle"]').click();
      await page.waitForTimeout(350);

      const bodyText = await page.locator('body').innerText();
      assert.match(
        bodyText,
        /3\s*AM\s*LOCK|HTTP\s*423|Read-only\s*replay/i,
        'Clicking 3 AM in static mode must display an honest 3 AM lock / replay banner'
      );

      assert.deepEqual(collectors.apiRequests, [], '3 AM toggle in static mode must not call /api/*');
      assertZeroErrors(collectors, 'Static 3 AM Banner');
    } finally {
      await context.close();
    }
  });

  test('Static Preview Mode: ?obs=1 chrome-stripped 16:9 broadcast overlay at 1280x720', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    try {
      await page.goto(`${preview.url}/#/demo?obs=1&trace=1&speed=2`, { waitUntil: 'networkidle' });
      const canvas = await waitForCockpitReady(page);

      const obsLayout = await page.evaluate(() => {
        const c = document.querySelector('canvas');
        const rect = c ? c.getBoundingClientRect() : { width: 0, height: 0 };
        const isVisible = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return false;
          const style = window.getComputedStyle(el);
          const box = el.getBoundingClientRect();
          return style.display !== 'none' && style.visibility !== 'hidden' && box.width > 0 && box.height > 0;
        };
        return {
          canvasWidth: rect.width,
          canvasHeight: rect.height,
          topbarVisible: isVisible('[data-testid="top-strip"]'),
          railVisible: isVisible('[data-testid="microscope-rail"]'),
          filterBarVisible: isVisible('[data-testid="stage-filter-bar"]'),
          pulseVisible: isVisible('[data-testid="pulse-waveform"]'),
          traceDeckVisible: isVisible('[data-testid="trace-deck"]'),
          overflowX: document.documentElement.scrollWidth - window.innerWidth,
          overflowY: document.documentElement.scrollHeight - window.innerHeight,
        };
      });

      assert.equal(obsLayout.topbarVisible, false, 'TopBar chrome must be hidden in ?obs=1 mode');
      assert.equal(obsLayout.railVisible, false, 'Right Radar rail must be hidden in ?obs=1 mode');
      assert.equal(obsLayout.filterBarVisible, false, 'Flush stage filter bar must be hidden in ?obs=1 mode');
      assert.equal(obsLayout.pulseVisible, false, 'Pulse waveform chrome must be hidden in ?obs=1&trace=1 mode');
      assert.equal(obsLayout.traceDeckVisible, true, 'Origin->Destination TraceDeck stays visible in ?obs=1&trace=1 broadcast mode');
      assert.ok(
        obsLayout.canvasWidth >= 1000 && obsLayout.canvasHeight >= 580,
        `?obs=1 canvas should fill 16:9 frame; got ${obsLayout.canvasWidth}x${obsLayout.canvasHeight}`
      );
      assert.ok(obsLayout.overflowX <= 4 && obsLayout.overflowY <= 4, `Unexpected overflow in ?obs=1: ${JSON.stringify(obsLayout)}`);

      const pixels = await analyzeLocatorPixels(page, canvas);
      assert.equal(pixels.hasNonBlankPixels, true, '?obs=1 canvas must render live 3D pixels');

      assert.deepEqual(collectors.apiRequests, [], '?obs=1 static preview must make zero /api/* calls');
      assertZeroErrors(collectors, 'Static ?obs=1 Mode');
    } finally {
      await context.close();
    }
  });

  test('Static Preview Mode: ?simulateOffline=1 renders honest OFFLINE banner and ctx ? placeholder', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    try {
      await page.goto(`${preview.url}/#/demo?simulateOffline=1`, { waitUntil: 'networkidle' });
      await waitForCockpitReady(page);
      await page.waitForTimeout(400);

      const bodyText = await page.locator('body').innerText();
      assert.match(bodyText, /OFFLINE/i, '?simulateOffline=1 must display honest OFFLINE status');
      assert.match(bodyText, /ctx\s*\?/i, '?simulateOffline=1 must show "ctx ?" unknown placeholder instead of 0');

      assertZeroErrors(collectors, 'Simulated Offline Degraded Mode');
    } finally {
      await context.close();
    }
  });

  test('Live Local Mode (python3 holotopo.py): live meta injection, Acme Factory WebGL2 cockpit, hotkeys & 3 AM toggle', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    try {
      await page.goto(`${backend.url}/`, { waitUntil: 'networkidle' });
      const canvas = await waitForCockpitReady(page);

      const runtimeMeta = await page
        .locator('meta[name="holotopo-runtime"]')
        .getAttribute('content');
      assert.equal(runtimeMeta, 'live', 'Live server must inject holotopo-runtime=live');
      assert.ok(
        collectors.apiRequests.some((r) => r.includes('/api/state')),
        `Live mode must fetch /api/state; requests: ${JSON.stringify(collectors.apiRequests)}`
      );

      const metrics = await analyzeLocatorPixels(page, canvas);
      assert.equal(metrics.hasNonBlankPixels, true, 'Live local mode WebGL2 canvas must render non-blank pixels');

      // Exercise hotkeys cleanly in Live mode
      for (const key of ['1', '2', '3', '4', '5', '6', 'f', '0', 'Escape']) {
        await page.keyboard.press(key);
        await page.waitForTimeout(220);
      }

      // Exercise live 3 AM toggle and restore observe
      await page.locator('[data-testid="mode-toggle"]').click();
      await page.waitForTimeout(350);
      await page.locator('[data-testid="mode-toggle"]').click();
      await page.waitForTimeout(350);

      assertNoLegacyBrandInText(await page.locator('body').innerText(), 'Live Local Cockpit');
      assertZeroErrors(collectors, 'Live Local Mode Cockpit');
    } finally {
      await context.close();
    }
  });
});
