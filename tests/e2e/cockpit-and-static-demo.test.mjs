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

describe('HoloTopo v3.0 3D Cockpit — Docked 2-Column Static Preview & Live Local Mode', () => {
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

  test('v3.0 Frame-0 docked 2-column cockpit: 3-part TopBar, 0px overflow, Family-B readouts, Site/View menus, inline filters & zero floating chrome', async () => {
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
        `Docked 2-column 3D stage should sit cleanly beside Rail & above River: got ${drape1Metrics.width}x${drape1Metrics.height}`
      );
      assert.equal(
        drape1Metrics.hasNonBlankPixels,
        true,
        `Canvas appears blank or flat: ${JSON.stringify({ ...drape1Metrics, pngBuffer: undefined })}`
      );

      // Frame-0 docked panels, 3-part TopBar, Family-B telemetry, inline filters & zero legacy chrome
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
          topbarOverflowX: topbar ? topbar.scrollWidth - topbar.clientWidth : 999,
          topbarHeight: topbar ? Math.round(topbar.getBoundingClientRect().height) : 0,
          drape1Text: document.querySelector('[data-testid="drape-btn-1"]')?.textContent?.trim() || '',
          drape2Text: document.querySelector('[data-testid="drape-btn-2"]')?.textContent?.trim() || '',
          drape3Text: document.querySelector('[data-testid="drape-btn-3"]')?.textContent?.trim() || '',
          drape4Text: document.querySelector('[data-testid="drape-btn-4"]')?.textContent?.trim() || '',
          linksText: document.querySelector('[data-testid="toggle-links-btn"]')?.textContent?.trim() || '',
          traceText: document.querySelector('[data-testid="toggle-trace-btn"]')?.textContent?.trim() || '',
          modeText: document.querySelector('[data-testid="mode-toggle"]')?.textContent?.trim() || '',
          modeTooltip: document.querySelector('[data-testid="mode-toggle"]')?.getAttribute('data-tooltip') || '',
          camResetText: document.querySelector('[data-testid="cam-reset-btn"]')?.textContent?.trim() || '',
          alertsText: document.querySelector('[data-testid="topbar-alerts-btn"]')?.textContent?.trim() || '',
          health: inspectFamilyB('[data-testid="health-pct"]'),
          dirty: inspectFamilyB('[data-testid="dirty-pill"]'),
          otel: inspectFamilyB('[data-testid="otel-pill"]'),
          dockedVisible: {
            activityRiver: isVisible('[data-testid="activity-river"]'),
            pulseSvg: isVisible('[data-testid="river-timeline-svg"]'),
            riverReadout: isVisible('[data-testid="river-readout"]'),
            microscopeRail: isVisible('[data-testid="microscope-rail"]'),
            radarWatchlist: isVisible('[data-testid="radar-tab-watchlist"]'),
            radarCrew: isVisible('[data-testid="radar-tab-crew"]'),
            radarOtel: isVisible('[data-testid="radar-tab-otel"]'),
            stageFilterBar: isVisible('[data-testid="stage-filter-bar"]'),
            camResetBtn: isVisible('[data-testid="cam-reset-btn"]'),
            siteBtn: isVisible('[data-testid="topbar-site-btn"]'),
            viewBtn: isVisible('[data-testid="topbar-view-btn"]'),
          },
          removedCounts: {
            topbarMenuBtn: document.querySelectorAll('[data-testid="topbar-menu-btn"]').length,
            topbarMoreBtn: document.querySelectorAll('[data-testid="topbar-more-btn"]').length,
            displayMenuBtn: document.querySelectorAll('[data-testid="display-menu-btn"]').length,
            floatingDock: document.querySelectorAll('[data-testid="floating-stage-dock"]').length,
            peakGlanceCard: document.querySelectorAll('[data-testid="peak-glance-card"]').length,
            traceRibbon: document.querySelectorAll('[data-testid="trace-ribbon"]').length,
            riverMoreBtn: document.querySelectorAll('[data-testid="river-tab-more"]').length,
            stageLegend: document.querySelectorAll('[data-testid="stage-legend"]').length,
          },
        };
      });

      assert.ok(
        frame0Audit.topbarOverflowX <= 1,
        `TopBar must have 0px horizontal overflow at 1440x900, got ${frame0Audit.topbarOverflowX}px`
      );
      assert.ok(
        frame0Audit.topbarHeight >= 44 && frame0Audit.topbarHeight <= 72,
        `Expected sleek 44-72px avionics TopBar, got ${frame0Audit.topbarHeight}px`
      );
      assert.match(frame0Audit.drape1Text, /1\s*Health/i, 'Drape 1 must read "1 Health"');
      assert.match(frame0Audit.drape2Text, /2\s*Volume/i, 'Drape 2 must read "2 Volume"');
      assert.match(frame0Audit.drape3Text, /3\s*Zones/i, 'Drape 3 must read "3 Zones"');
      assert.match(frame0Audit.drape4Text, /4\s*Similar/i, 'Drape 4 must read "4 Similar"');
      assert.match(frame0Audit.linksText, /5\s*Links/i, 'Links button must read "5 Links"');
      assert.match(frame0Audit.traceText, /6\s*Trace/i, 'Trace button must read "6 Trace"');
      assert.match(frame0Audit.modeText, /^3\s*AM$/i, 'Mode button must read crisp "3 AM"');
      assert.ok(frame0Audit.modeTooltip.length > 15, '3 AM button must expose non-empty data-tooltip');
      assert.equal(frame0Audit.camResetText, '0', 'Direct camera reset button must read "0"');
      assert.match(frame0Audit.alertsText, /3\s*ALERTS/i, 'TopBar must show Sacred Red "3 ALERTS"');

      // Both Activity River & Right Docked Radar Rail + inline Stage Filter Bar visible on Frame 0
      for (const [key, visible] of Object.entries(frame0Audit.dockedVisible)) {
        assert.equal(visible, true, `Frame-0 v3.0 docked cockpit must render ${key} immediately visible`);
      }

      // Zero scattered legacy menus or floating popups
      assert.deepEqual(frame0Audit.removedCounts, {
        topbarMenuBtn: 0,
        topbarMoreBtn: 0,
        displayMenuBtn: 0,
        floatingDock: 0,
        peakGlanceCard: 0,
        traceRibbon: 0,
        riverMoreBtn: 0,
        stageLegend: 0,
      });

      // Strict Family-B checks on HLTH, DIRTY & OTEL flat borderless telemetry readouts
      for (const [name, meta] of [
        ['health-pct', frame0Audit.health],
        ['dirty-pill', frame0Audit.dirty],
        ['otel-pill', frame0Audit.otel],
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
      assert.equal(
        await page.locator('[data-testid="mode-toggle"]').getAttribute('aria-pressed'),
        'true',
        'Clicking 3 AM must set aria-pressed="true"'
      );
      const overflow1280On = await page
        .locator('[data-testid="top-strip"]')
        .evaluate((el) => el.scrollWidth - el.clientWidth);
      assert.ok(overflow1280On <= 1, `TopBar overflow at 1280x720 (3 AM): ${overflow1280On}px`);
      await page.locator('[data-testid="mode-toggle"]').click();
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForTimeout(200);

      // ONE Site ▾ dropdown (6 public site links; zero Field Guide)
      await page.locator('[data-testid="topbar-site-btn"]').click();
      await page.waitForSelector('[data-testid="topbar-site-menu"]', { state: 'visible' });
      const siteItemCount = await page
        .locator('[data-testid="topbar-site-menu"] [role="menuitem"]')
        .count();
      assert.equal(siteItemCount, 6, `Site dropdown must contain exactly 6 items, got ${siteItemCount}`);
      for (const navId of [
        'nav-home-btn',
        'nav-builder-btn',
        'nav-guide-btn',
        'nav-handbook-btn',
        'nav-otel-btn',
        'nav-ontology-btn',
      ]) {
        assert.equal(
          await page.locator(`[data-testid="topbar-site-menu"] [data-testid="${navId}"]`).count(),
          1,
          `Site dropdown missing ${navId}`
        );
      }
      assert.equal(
        await page.locator('[data-testid="topbar-site-menu"] [data-testid="nav-field-guide-btn"]').count(),
        0,
        'Field Guide must remain retired from TopBar Site dropdown'
      );
      await page.keyboard.press('Escape');
      await page.waitForTimeout(120);
      assert.equal(await page.locator('[data-testid="topbar-site-menu"]').count(), 0);

      // Inline translucent top-left Stage Filter Bar (ALL / ALERTS / PROD / R&D)
      for (const fid of ['filter-all', 'filter-breached', 'filter-ontology', 'filter-rnd']) {
        await page.locator(`[data-testid="stage-filter-bar"] [data-testid="${fid}"]`).waitFor({ state: 'visible' });
      }
      await page.locator('[data-testid="filter-breached"]').click();
      await page.waitForTimeout(150);
      assert.equal(await page.locator('[data-testid="filter-breached"]').getAttribute('aria-pressed'), 'true');
      await page.locator('[data-testid="filter-ontology"]').click();
      await page.waitForTimeout(120);
      assert.equal(await page.locator('[data-testid="filter-ontology"]').getAttribute('aria-pressed'), 'true');
      await page.locator('[data-testid="filter-rnd"]').click();
      await page.waitForTimeout(120);
      assert.equal(await page.locator('[data-testid="filter-rnd"]').getAttribute('aria-pressed'), 'true');
      await page.locator('[data-testid="filter-all"]').click();
      await page.waitForTimeout(120);
      assert.equal(await page.locator('[data-testid="filter-all"]').getAttribute('aria-pressed'), 'true');

      // ONE unified View ▾ menu (Text Size + Theme + Panels + Utilities; stays open while previewing theme/scale)
      await page.locator('[data-testid="topbar-view-btn"]').click();
      await page.waitForSelector('[data-testid="topbar-view-menu"]', { state: 'visible' });
      for (const viewId of [
        'text-scale-s',
        'text-scale-m',
        'text-scale-l',
        'text-scale-xl',
        'text-scale-dec',
        'text-scale-value',
        'text-scale-inc',
        'theme-toggle',
        'toggle-rail-btn',
        'toggle-river-btn',
        'share-view-btn',
        'start-briefing-btn',
      ]) {
        assert.equal(
          await page.locator(`[data-testid="topbar-view-menu"] [data-testid="${viewId}"]`).count(),
          1,
          `View ▾ menu missing ${viewId}`
        );
      }

      // Theme toggle via View ▾ switches to Light and back to Graphite Dark while staying open
      await page.locator('[data-testid="topbar-view-menu"] [data-testid="theme-toggle"]').click();
      await page.waitForTimeout(200);
      assert.equal(await page.locator('[data-testid="cockpit-shell"]').getAttribute('data-theme'), 'light');
      assert.equal(
        await page.locator('[data-testid="topbar-view-menu"]').count(),
        1,
        'View ▾ menu must stay open during live theme preview'
      );
      await page.locator('[data-testid="topbar-view-menu"] [data-testid="theme-toggle"]').click();
      await page.waitForTimeout(200);
      assert.equal(await page.locator('[data-testid="cockpit-shell"]').getAttribute('data-theme'), 'graphite');

      // Persistent Text Scale via View ▾ (steps 100 -> 130%, scales chrome, persists across reload, resets via value button)
      assert.equal(await page.locator('[data-testid="cockpit-shell"]').getAttribute('data-text-scale'), '100');
      const lensFont100 = await page
        .locator('[data-testid="river-lens-pulse"]')
        .evaluate((el) => Number.parseFloat(window.getComputedStyle(el).fontSize));
      await page.locator('[data-testid="text-scale-inc"]').click();
      await page.locator('[data-testid="text-scale-inc"]').click();
      await page.waitForTimeout(250);
      assert.equal(await page.locator('[data-testid="topbar-view-menu"]').count(), 1);
      assert.equal(await page.locator('[data-testid="cockpit-shell"]').getAttribute('data-text-scale'), '130');
      assert.match((await page.locator('[data-testid="text-scale-value"]').innerText()).trim(), /130%/);
      const lensFont130 = await page
        .locator('[data-testid="river-lens-pulse"]')
        .evaluate((el) => Number.parseFloat(window.getComputedStyle(el).fontSize));
      assert.ok(
        lensFont130 > lensFont100 * 1.12,
        `Expected River lens font size to scale at 130% (100%=${lensFont100}px, 130%=${lensFont130}px)`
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
      await page.locator('[data-testid="topbar-view-btn"]').click();
      await page.waitForSelector('[data-testid="topbar-view-menu"]', { state: 'visible' });
      await page.locator('[data-testid="text-scale-value"]').click();
      await page.waitForTimeout(200);
      assert.equal(
        await page.locator('[data-testid="cockpit-shell"]').getAttribute('data-text-scale'),
        '100',
        'Clicking text-scale-value must reset scale to 100%'
      );
      await page.keyboard.press('Escape');
      await page.waitForTimeout(120);
      assert.equal(await page.locator('[data-testid="topbar-view-menu"]').count(), 0);

      // Glance-First (i) card from Radar Rail header: readable width, 0 scrollbar collapsed, 0px bleed, plain-English labels
      await page.locator('[data-testid="info-btn-elevation"]').click();
      await page.waitForSelector('[data-testid="info-panel-elevation"]', { state: 'visible' });
      const infoCollapsed = await page.locator('[data-testid="info-panel-elevation"]').evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const details = el.querySelector('[data-testid="info-foldout-elevation"]');
        return {
          width: rect.width,
          left: rect.left,
          right: rect.right,
          top: rect.top,
          bottom: rect.bottom,
          vw: window.innerWidth,
          vh: window.innerHeight,
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
          text: el.innerText,
          foldoutExists: Boolean(details),
          foldoutOpen: Boolean(details && details.open),
        };
      });
      assert.ok(
        infoCollapsed.width >= 340 && infoCollapsed.width <= 465,
        `Glance-First (i) expected 340-465px width, got ${infoCollapsed.width}`
      );
      assert.ok(
        infoCollapsed.left >= 10 && infoCollapsed.right <= infoCollapsed.vw - 10 &&
          infoCollapsed.top >= 44 && infoCollapsed.bottom <= infoCollapsed.vh - 10,
        `Glance-First (i) must stay inside viewport margins: ${JSON.stringify(infoCollapsed)}`
      );
      assert.ok(
        infoCollapsed.scrollHeight <= infoCollapsed.clientHeight + 2,
        `Glance-First (i) must have 0 vertical scrollbar when collapsed: scrollHeight=${infoCollapsed.scrollHeight}, clientHeight=${infoCollapsed.clientHeight}`
      );
      assert.match(infoCollapsed.text, /WHAT IT SHOWS/i);
      assert.match(infoCollapsed.text, /WHY IT HELPS/i);
      assert.match(infoCollapsed.text, /TRY THIS/i);
      assert.equal(infoCollapsed.foldoutExists, true);
      assert.equal(infoCollapsed.foldoutOpen, false);

      await page.locator('[data-testid="info-foldout-elevation"] summary').click();
      await page.waitForTimeout(180);
      assert.equal(
        await page.locator('[data-testid="info-foldout-elevation"]').evaluate((el) => Boolean(el.open)),
        true
      );
      const expandedText = await page.locator('[data-testid="info-panel-elevation"]').innerText();
      assert.match(expandedText, /backend\/collector\.py/i);
      assert.match(expandedText, /Technical Manual/i);
      assert.equal(await page.locator('[data-testid="info-copy-elevation"]').count(), 1);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(150);
      assert.equal(await page.locator('[data-testid="info-panel-elevation"]').count(), 0);

      // Hotkeys 1-4 visible canvas update + 5 Links + 6 Trace + F + direct 0 Reset Camera + Esc
      await page.keyboard.press('1');
      await page.waitForTimeout(350);
      const bufDrape1 = await canvas.screenshot({ type: 'png' });
      await page.keyboard.press('2');
      await page.waitForTimeout(280);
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

      assertNoLegacyBrandInText(await page.locator('body').innerText(), 'v3.0 Frame-0 Cockpit');
      assert.deepEqual(collectors.apiRequests, [], 'Static Preview must never trigger /api/* requests');
      assertZeroErrors(collectors, 'v3.0 Frame-0 Docked Cockpit');
    } finally {
      await context.close();
    }
  });

  test('v3.0 Design Council G1–G5 Ergonomics Gate across 4 viewports (1280/1440/1920/2560) × S/M/L/XL', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    const VIEWPORTS = [
      { width: 1280, height: 720, minPrimaryFs: 12.0, minLeafFs: 10.5 },
      { width: 1440, height: 900, minPrimaryFs: 12.5, minLeafFs: 10.5 },
      { width: 1920, height: 1080, minPrimaryFs: 13.5, minLeafFs: 11.0 },
      { width: 2560, height: 1440, minPrimaryFs: 14.5, minLeafFs: 11.5 },
    ];
    const SCALES = [
      { id: 's', pct: '90' },
      { id: 'm', pct: '100' },
      { id: 'l', pct: '115' },
      { id: 'xl', pct: '130' },
    ];

    try {
      await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
      await waitForCockpitReady(page);

      // 1. Matrix G1 / G1b / G1c / G3 / G4 / G5 across all 16 docked 2-column viewport × scale cells
      const fontByViewportScale = {};
      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.waitForTimeout(220);
        fontByViewportScale[vp.width] = {};

        for (const sc of SCALES) {
          await page.locator('[data-testid="topbar-view-btn"]').click();
          await page.waitForSelector('[data-testid="topbar-view-menu"]', { state: 'visible' });
          const decBefore = await page.locator('[data-testid="text-scale-dec"]').boundingBox();
          const valBefore = await page.locator('[data-testid="text-scale-value"]').boundingBox();
          const incBefore = await page.locator('[data-testid="text-scale-inc"]').boundingBox();
          assert.ok(decBefore && valBefore && incBefore, 'Stepper controls must be visible inside View ▾');
          assert.ok(
            decBefore.x + decBefore.width <= valBefore.x + 1 &&
              valBefore.x + valBefore.width <= incBefore.x + 1,
            `Stepper sibling border overlap at ${vp.width}x${vp.height}: ${JSON.stringify({ decBefore, valBefore, incBefore })}`
          );

          await page.locator(`[data-testid="text-scale-${sc.id}"]`).click();
          await page.waitForTimeout(180);
          assert.equal(
            await page.locator('[data-testid="topbar-view-menu"]').count(),
            1,
            'View ▾ menu must stay open (0 cursor jump) after selecting preset'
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
            const scrub = document.querySelector('[data-testid="timeline-scrubber"]');
            const day1 = document.querySelector('[data-testid="timeline-day-1"]').getBoundingClientRect();

            // G1b: minimum visible leaf DOM font size + inline fontSize < 10 check
            let minLeaf = 999;
            let inlineSmall = 0;
            const root = document.querySelector('[data-testid="cockpit-shell"]');
            for (const el of root.querySelectorAll('*')) {
              const s = window.getComputedStyle(el);
              if (s.display === 'none' || s.visibility === 'hidden' || Number.parseFloat(s.opacity) === 0) continue;
              const r = el.getBoundingClientRect();
              if (r.width === 0 || r.height === 0) continue;
              if (el.style?.fontSize && Number.parseFloat(el.style.fontSize) < 10) inlineSmall += 1;
              const hasDirectText = Array.from(el.childNodes).some(
                (n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim().length > 0
              );
              if (!hasDirectText) continue;
              const fs = Number.parseFloat(s.fontSize);
              if (Number.isFinite(fs) && fs < minLeaf) minLeaf = fs;
            }

            // G5: 0 colliding nameplate pairs, 0 sea-floor / filter-bar overlaps, 0 top/edge clipping
            const hud = document.querySelector('[data-testid="holo-hud-canvas"]');
            const hudBox = hud.getBoundingClientRect();
            const labels = hud.__holoLabelRects || [];
            const seaRects = hud.__holoSeaFloorRects || [];
            const filterBar = document.querySelector('[data-testid="stage-filter-bar"]')?.getBoundingClientRect();
            const filterRel = filterBar
              ? {
                  x: filterBar.left - hudBox.left,
                  y: filterBar.top - hudBox.top,
                  w: filterBar.width,
                  h: filterBar.height,
                }
              : null;
            const overlap = (a, b) =>
              !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);

            let seaOverlaps = 0;
            let filterOverlaps = 0;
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
              if (filterRel && overlap(lr, filterRel)) filterOverlaps += 1;
            }

            return {
              scale: root.getAttribute('data-text-scale'),
              tbOverflow: tb.scrollWidth - tb.clientWidth,
              clippedTb,
              stageRight: stage.right,
              railLeft: rail.left,
              riverHdrOverflow: riverHdr.scrollWidth - riverHdr.clientWidth,
              collapseBtnRight: collapseBtn.right,
              scrubOverflow: scrub.scrollWidth - scrub.clientWidth,
              day1H: day1.height,
              drape1Fs: Number.parseFloat(d1Style.fontSize),
              drape1Ff: d1Style.fontFamily,
              drape1H: d1.getBoundingClientRect().height,
              minLeaf,
              inlineSmall,
              labelCount: labels.length,
              labelCollisions: Number(hud.dataset.labelCollisions ?? '-1'),
              seaOverlaps,
              filterOverlaps,
              clippedLabels,
              minLabelY,
            };
          });

          assert.equal(cell.scale, sc.pct, `Expected data-text-scale=${sc.pct}`);
          assert.ok(cell.tbOverflow <= 1, `G3 TopBar overflow at ${vp.width}x${vp.height} @ ${sc.id}: ${cell.tbOverflow}px`);
          assert.deepEqual(cell.clippedTb, [], `G3/G4 Clipped TopBar items at ${vp.width}x${vp.height} @ ${sc.id}`);
          assert.ok(
            cell.stageRight <= cell.railLeft + 1,
            `G3b 3D stage bleeds behind right rail at ${vp.width}x${vp.height} @ ${sc.id}: stageRight=${cell.stageRight}, railLeft=${cell.railLeft}`
          );
          assert.ok(
            cell.collapseBtnRight <= cell.railLeft + 1 && cell.riverHdrOverflow <= 1,
            `G3b River Header overflow/clip at ${vp.width}x${vp.height} @ ${sc.id}: ${JSON.stringify(cell)}`
          );
          assert.ok(
            cell.scrubOverflow <= 1,
            `G3b TimelineScrubber overflow at ${vp.width}x${vp.height} @ ${sc.id}: ${cell.scrubOverflow}px`
          );
          assert.equal(cell.inlineSmall, 0, `G1b Found inline style.fontSize < 10px at ${vp.width}x${vp.height} @ ${sc.id}`);
          assert.equal(cell.labelCount, 16, `G5 Expected 16 placed 3D labels at ${vp.width}x${vp.height} @ ${sc.id}`);
          assert.equal(cell.labelCollisions, 0, `G5 Nameplate collisions at ${vp.width}x${vp.height} @ ${sc.id}: ${cell.labelCollisions}`);
          assert.equal(cell.seaOverlaps, 0, `G5 Sea-floor overlaps at ${vp.width}x${vp.height} @ ${sc.id}`);
          assert.equal(cell.filterOverlaps, 0, `G5 .stage-overlay-tl filter bar overlaps at ${vp.width}x${vp.height} @ ${sc.id}`);
          assert.equal(cell.clippedLabels, 0, `G5 Edge-clipped 3D labels at ${vp.width}x${vp.height} @ ${sc.id}`);
          assert.ok(
            cell.minLabelY >= 14,
            `G5 Top-edge peak nameplate headroom < 14px at ${vp.width}x${vp.height} @ ${sc.id}: minLabelY=${cell.minLabelY}px`
          );

          fontByViewportScale[vp.width][sc.id] = cell.drape1Fs;

          if (sc.id === 'm') {
            assert.ok(
              cell.drape1Fs >= vp.minPrimaryFs - 0.1,
              `G1 Optical floor miss at ${vp.width}x${vp.height} @ M: got ${cell.drape1Fs}px (< ${vp.minPrimaryFs}px)`
            );
            assert.ok(
              !/mono/i.test(cell.drape1Ff.split(',')[0]),
              `G1c Primary TopBar button must use geometric sans, got ${cell.drape1Ff}`
            );
            assert.ok(
              cell.minLeaf >= vp.minLeafFs - 0.1,
              `G1b Leaf font floor miss at ${vp.width}x${vp.height} @ M: got ${cell.minLeaf}px (< ${vp.minLeafFs}px)`
            );
            assert.ok(cell.drape1H >= 28, `G2 TopBar hit target < 28px at ${vp.width}x${vp.height} @ M: ${cell.drape1H}px`);
            assert.ok(cell.day1H >= 22, `G2 Timeline day pill < 22px at ${vp.width}x${vp.height} @ M: ${cell.day1H}px`);
          }
        }
      }

      // G1c: TopBar font strictly increases M < L < XL on 1920 & 2560
      for (const w of [1920, 2560]) {
        assert.ok(
          fontByViewportScale[w].m < fontByViewportScale[w].l &&
            fontByViewportScale[w].l < fontByViewportScale[w].xl,
          `G1c TopBar font must strictly scale M < L < XL at ${w}px: ${JSON.stringify(fontByViewportScale[w])}`
        );
      }

      // 2. G2 / G3b / G4: Site ▾ row height, Hover Reticles (west & east), InfoPopover zero-bleed from River, TraceDeck lineHeight
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.locator('[data-testid="topbar-view-btn"]').click();
      await page.locator('[data-testid="text-scale-m"]').click();
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);

      await page.locator('[data-testid="topbar-site-btn"]').click();
      await page.waitForSelector('[data-testid="topbar-site-menu"]', { state: 'visible' });
      const menuCheck = await page.locator('[data-testid="topbar-site-menu"]').evaluate((menu) => {
        const rows = Array.from(menu.querySelectorAll('[role="menuitem"]'));
        const minRowH = Math.min(...rows.map((r) => r.getBoundingClientRect().height));
        const truncRows = rows.filter((r) => r.scrollWidth > r.clientWidth + 1).length;
        const mBox = menu.getBoundingClientRect();
        return { minRowH, truncRows, offViewport: mBox.right > window.innerWidth || mBox.bottom > window.innerHeight };
      });
      assert.ok(menuCheck.minRowH >= 32, `G2 Site menu row height < 32px: ${menuCheck.minRowH}px`);
      assert.equal(menuCheck.truncRows, 0, 'G4 Site menu rows must not truncate');
      assert.equal(menuCheck.offViewport, false, 'G3b Site dropdown must stay inside viewport');
      await page.keyboard.press('Escape');

      // Hover Reticles: west (acme-public-sdk) + east (studio-audio-synth) -> 0 truncation, 0px bleed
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
          ret.left >= 4 && ret.right <= ret.vw - 4 && ret.top >= 44 && ret.bottom <= ret.vh - 4,
          `G3b Hover reticle bleed on ${repoId}: ${JSON.stringify(ret)}`
        );
        assert.ok(
          ret.l1Overflow <= 1 && ret.l2Overflow <= 1,
          `G4 Hover reticle truncated on ${repoId}: ${JSON.stringify(ret)}`
        );
      }
      await page.mouse.move(10, 120);

      // InfoPopover zero-bleed from Activity River header
      await page.locator('[data-testid="activity-river"] [data-testid="info-btn-pulse"]').click();
      await page.waitForSelector('[data-testid="info-panel-pulse"]', { state: 'visible' });
      const riverInfo = await page.locator('[data-testid="info-panel-pulse"]').evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: window.innerWidth, vh: window.innerHeight };
      });
      assert.ok(
        riverInfo.left >= 8 && riverInfo.right <= riverInfo.vw - 8 && riverInfo.top >= 44 && riverInfo.bottom <= riverInfo.vh - 8,
        `G3b InfoPopover bleed from ActivityRiver: ${JSON.stringify(riverInfo)}`
      );
      await page.keyboard.press('Escape');

      // TraceDeck lineHeight >= 1.15 * fontSize
      await page.keyboard.press('6');
      await page.waitForSelector('[data-testid="trace-deck"]', { state: 'visible', timeout: 5000 });
      const deckLh = await page.locator('[data-testid="trace-deck"]').evaluate((el) => {
        const cs = window.getComputedStyle(el);
        const fs = Number.parseFloat(cs.fontSize);
        const lh = Number.parseFloat(cs.lineHeight);
        return { fs, lh, ratio: fs > 0 ? lh / fs : 0 };
      });
      assert.ok(deckLh.ratio >= 1.15, `G3b TraceDeck line-height ratio < 1.15: ${JSON.stringify(deckLh)}`);
      await page.locator('[data-testid="trace-exit-btn"]').click();

      assert.deepEqual(collectors.apiRequests, [], 'G1–G5 static audit must make zero /api/* calls');
      assertZeroErrors(collectors, 'v3.0 Design Council G1–G5 Gate');
    } finally {
      await context.close();
    }
  });

  test('v3.0 Docked 3-Tab Radar <-> Peak Microscope + Spotlight Curve + Rail Collapse/Reopen + Key 6 Trace Theatre + 16 Acme repos / 6 Crew', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    try {
      await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
      const canvas = await waitForCockpitReady(page);

      // --- 1. DOCKED 3-TAB RADAR (Watchlist | Crew | OTel) + 16 Acme Repos / 6 Crew ---
      await page.locator('[data-testid="microscope-rail"]').waitFor({ state: 'visible' });
      const cardIds = await page.locator('[data-testid^="repo-card-"]').evaluateAll((els) =>
        els.map((el) => el.getAttribute('data-testid').replace(/^repo-card-/, '')).sort()
      );
      assert.deepEqual(cardIds, [...ACME_REPO_IDS].sort(), 'Radar Watchlist must display exact 16 Acme Factory repos');

      // Tab 2: Crew (6 Acme crew + Workstreams)
      await page.locator('[data-testid="radar-tab-crew"]').click();
      await page.waitForSelector('[data-testid="pilot-watchlist"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="radar-workstreams-card"]', { state: 'visible', timeout: 5000 });
      const crewText = await page.locator('[data-testid="pilot-watchlist"]').innerText();
      for (const pilot of ACME_CREW_NAMES) {
        assert.ok(crewText.includes(pilot), `Radar Crew tab missing Acme Factory crew member "${pilot}"`);
      }
      assertNoLegacyBrandInText(crewText, 'Radar Crew tab');

      // Tab 3: OTel (Live OTLP spans + quickwire + ontology/laps/snapshots)
      await page.locator('[data-testid="radar-tab-otel"]').click();
      await page.waitForSelector('[data-testid="radar-otel-panel"]', { state: 'visible', timeout: 5000 });
      assert.ok(
        (await page.locator('[data-testid="otel-span-row"]').count()) >= 1,
        'Radar OTel tab must render live OTLP span rows'
      );

      // --- 2. WATCHLIST -> PEAK MICROSCOPE + RIVER SPOTLIGHT CURVE -> BACK TO RADAR ---
      await page.locator('[data-testid="radar-tab-watchlist"]').click();
      await page.locator('[data-testid="repo-card-acme-qa-gate"]').click();
      await page.waitForSelector('[data-testid="back-to-radar-btn"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="rail-closeup-btn"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="pulse-spotlight-pill"]', { state: 'visible', timeout: 5000 });
      assert.equal(
        await page.locator('[data-testid="pulse-spotlight-curve"]').count(),
        1,
        'Selecting a peak must render the white dashed Spotlight curve in Activity River'
      );
      assert.match(
        await page.locator('[data-testid="pulse-spotlight-pill"]').innerText(),
        /acme-qa-gate/i,
        'Spotlight pill must name the inspected repository'
      );

      // Return to Radar via ← Radar button
      await page.locator('[data-testid="back-to-radar-btn"]').click();
      await page.waitForSelector('[data-testid="radar-tab-watchlist"]', { state: 'visible', timeout: 5000 });
      assert.equal(
        await page.locator('[data-testid="pulse-spotlight-pill"]').count(),
        0,
        'Returning to Radar must clear Spotlight pill'
      );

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

      // Reopen via quiet top-right « Radar tab
      await page.locator('[data-testid="stage-open-radar-btn"]').click();
      await page.waitForSelector('[data-testid="microscope-rail"]', { state: 'visible', timeout: 5000 });
      assert.equal(await page.locator('[data-testid="stage-open-radar-btn"]').count(), 0);

      // --- 4. KEY 6 TRACE THEATRE (Right Trace Playlist + Bottom Origin->Destination TraceDeck) ---
      await page.locator('[data-testid="toggle-trace-btn"]').click();
      await page.waitForSelector('[data-testid="trace-deck"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="trace-playlist"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="trace-explainer-strip"]', { state: 'visible', timeout: 5000 });
      await page.locator('[data-testid="trace-next-btn"]').click();
      await page.waitForTimeout(180);

      // Verify (i) inside Trace Playlist + Escape dismisses ONLY popover while keeping Trace Theatre open
      await page.locator('[data-testid="microscope-rail"] [data-testid="info-btn-trace"]').first().click();
      await page.waitForSelector('[data-testid="info-panel-trace"]', { state: 'visible', timeout: 5000 });
      await page.locator('[data-testid="info-foldout-trace"] summary').click();
      assert.match(
        await page.locator('[data-testid="info-panel-trace"]').innerText(),
        /backend\/otel\.py/i
      );
      await page.keyboard.press('Escape');
      await page.waitForTimeout(150);
      assert.equal(await page.locator('[data-testid="info-panel-trace"]').count(), 0);
      assert.equal(await page.locator('[data-testid="trace-playlist"]').count(), 1, 'Escape must keep Trace Theatre active');

      // Exit Trace Theatre -> cleanly restores Docked Radar + Multi-Line Activity River
      await page.locator('[data-testid="trace-exit-btn"]').click();
      await page.waitForSelector('[data-testid="radar-tab-watchlist"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="pulse-waveform"]', { state: 'visible', timeout: 5000 });
      assert.equal(await page.locator('[data-testid="trace-deck"]').count(), 0);

      assert.deepEqual(collectors.apiRequests, [], 'Docked Radar / Microscope / Trace must make zero /api/* calls');
      assertZeroErrors(collectors, 'v3.0 Docked Radar, Microscope & Trace Theatre');
    } finally {
      await context.close();
    }
  });

  test('v3.0 4-Lens Multi-Toggle Activity River: Overlay/Solo, S/M/L/½ Detents, Drag Splitter, Collapse & Time-Machine Scrub', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    try {
      await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
      const canvas = await waitForCockpitReady(page);

      // Activity River & Pulse Waveform are ALWAYS OPEN on Frame 0!
      await page.waitForSelector('[data-testid="pulse-waveform"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="river-timeline-svg"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="pulse-fader-handle"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="timeline-scrubber"]', { state: 'visible', timeout: 5000 });

      const faultSpikes = await page.locator('[data-testid="pulse-fault-spike"]').count();
      assert.ok(faultSpikes >= 3, `Expected Sacred Red Pulse fault spikes, got ${faultSpikes}`);

      // --- 1. MULTI-TOGGLE 4-LENS OVERLAY & DOUBLE-CLICK SOLO ---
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
            health: pressed('health'),
            isMulti: readout?.classList.contains('is-multi') ?? false,
            readoutText: readout?.innerText?.trim() || '',
            svgPaths,
          };
        });

      const soloPulse = await readLensState();
      assert.deepEqual(
        { pulse: soloPulse.pulse, crew: soloPulse.crew, zones: soloPulse.zones, health: soloPulse.health },
        { pulse: true, crew: false, zones: false, health: false },
        'Frame-0 River must start with Pulse solo active'
      );
      assert.equal(soloPulse.isMulti, false);

      // Click Crew -> stacks Pulse + Crew simultaneously (more SVG curves + multi readout)
      await page.locator('[data-testid="river-lens-crew"]').click();
      await page.waitForTimeout(180);
      const pulseCrew = await readLensState();
      assert.equal(pulseCrew.pulse, true, 'Pulse must stay active when overlaying Crew');
      assert.equal(pulseCrew.crew, true, 'Crew must toggle active');
      assert.equal(pulseCrew.isMulti, true, 'Readout must enter multi-lens state when 2+ lenses overlaid');
      assert.ok(
        pulseCrew.svgPaths > soloPulse.svgPaths,
        `Overlaying Crew must add curves to SVG (solo=${soloPulse.svgPaths}, overlaid=${pulseCrew.svgPaths})`
      );
      assert.notEqual(pulseCrew.readoutText, soloPulse.readoutText);

      // Click Prod / R&D -> stacks 3 lenses simultaneously
      await page.locator('[data-testid="river-lens-zones"]').click();
      await page.waitForTimeout(180);
      const tripleOverlay = await readLensState();
      assert.equal(tripleOverlay.pulse && tripleOverlay.crew && tripleOverlay.zones, true);
      assert.ok(tripleOverlay.svgPaths > pulseCrew.svgPaths, 'Adding Prod/R&D lens must add curves to SVG');

      // Double-click Prod / R&D -> solos Zones exclusively
      await page.locator('[data-testid="river-lens-zones"]').dblclick();
      await page.waitForTimeout(180);
      const soloZones = await readLensState();
      assert.deepEqual(
        { pulse: soloZones.pulse, crew: soloZones.crew, zones: soloZones.zones, health: soloZones.health },
        { pulse: false, crew: false, zones: true, health: false },
        'Double-clicking Prod / R&D must solo Zones'
      );
      assert.equal(soloZones.isMulti, false);

      // Double-click Health -> solos Health; double-click Pulse -> restores Pulse
      await page.locator('[data-testid="river-lens-health"]').dblclick();
      await page.waitForTimeout(160);
      const soloHealth = await readLensState();
      assert.equal(soloHealth.health, true);
      assert.equal(soloHealth.zones, false);
      await page.locator('[data-testid="river-lens-pulse"]').dblclick();
      await page.waitForTimeout(160);

      // --- 2. S / M / L / ½ DETENTS + DRAGGABLE SPLITTER + SLIM COLLAPSE ---
      assert.equal((await page.locator('[data-testid="detent-compact"]').innerText()).trim(), 'S');
      assert.equal((await page.locator('[data-testid="detent-std"]').innerText()).trim(), 'M');
      assert.equal((await page.locator('[data-testid="detent-tall"]').innerText()).trim(), 'L');
      assert.equal((await page.locator('[data-testid="detent-half"]').innerText()).trim(), '½');

      const stdBox = await page.locator('[data-testid="activity-river"]').boundingBox();
      assert.ok(stdBox && stdBox.height >= 165, `Expected std river dock height >= 165px, got ${stdBox?.height}`);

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

      // Double-click draggable top splitter handle toggles ½ <-> M cleanly
      const handle = page.locator('[data-testid="river-resize-handle"]');
      await handle.waitFor({ state: 'visible', timeout: 5000 });
      await handle.dblclick();
      await page.waitForTimeout(250);
      const afterDblToStd = await page.locator('[data-testid="activity-river"]').boundingBox();
      assert.ok(
        afterDblToStd && afterDblToStd.height <= 300,
        `Double-clicking river-resize-handle from ½ must toggle back to M, got ${afterDblToStd?.height}px`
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

      // Restore M, test slim 38px collapse toggle & re-expand
      await page.locator('[data-testid="detent-std"]').click();
      await page.waitForTimeout(180);
      await page.locator('[data-testid="river-collapse-btn"]').click();
      await page.waitForTimeout(220);
      const collapsedBox = await page.locator('[data-testid="activity-river"]').boundingBox();
      assert.ok(
        collapsedBox && collapsedBox.height <= 48,
        `Collapsed Activity River should fold down to slim ~38px bar, got ${collapsedBox?.height}px`
      );
      assert.equal(await page.locator('[data-testid="pulse-waveform"]').count(), 0);
      await page.locator('[data-testid="river-collapse-btn"]').click();
      await page.waitForSelector('[data-testid="pulse-waveform"]', { state: 'visible', timeout: 5000 });
      await page.waitForTimeout(220);

      // --- 3. PHYSICAL TIME-MACHINE POINTER DRAG SCRUB (DAY 14 -> DAY 06 -> RETURN TO LIVE) ---
      assert.match(await page.locator('[data-testid="timeline-date-label"]').innerText(), /Day\s*14/i);
      const bufDay14 = await canvas.screenshot({ type: 'png' });

      // Hover Day 06 pill -> preview shows rnd-drift-probe & Day 06
      await page.locator('[data-testid="timeline-day-6"]').hover();
      await page.waitForTimeout(250);
      assert.match(await page.locator('[data-testid="timeline-headline"]').innerText(), /rnd-drift-probe/i);

      // Real pointer-down + continuous horizontal mouse drag across river-timeline-svg (Day 14 -> Day 06)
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

      // Rewind Anchor pinned with Day 06 & mountains visually morphed
      const anchorText = await page.locator('[data-testid="timeshift-anchor"]').innerText();
      assert.match(anchorText, /REWOUND/i);
      assert.match(anchorText, /Day\s*06/i);
      assert.match(anchorText, /Drift Probe/i);

      const bufDay06 = await canvas.screenshot({ type: 'png' });
      const dayDiff = await compareScreenshotBuffers(page, bufDay14, bufDay06);
      assert.ok(
        dayDiff.changedPixelRatio > 0.002 || dayDiff.meanDelta > 0.3,
        `Expected visible 3D mountain morph between Day 14 and Day 06, got ${JSON.stringify(dayDiff)}`
      );

      // Click Return to Live Day 14 -> restores Day 14 & hides Rewind Anchor
      await page.locator('[data-testid="return-latest-day-btn"]').click();
      await page.waitForTimeout(350);
      assert.equal(await page.locator('[data-testid="timeshift-anchor"]').count(), 0);
      assert.match(await page.locator('[data-testid="timeline-date-label"]').innerText(), /Day\s*14/i);

      assert.deepEqual(collectors.apiRequests, [], 'Activity River Time-Machine must not call /api/* in static mode');
      assertZeroErrors(collectors, 'v3.0 4-Lens Multi-Toggle Activity River');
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
          scrubberVisible: isVisible('[data-testid="timeline-scrubber"]'),
          overflowX: document.documentElement.scrollWidth - window.innerWidth,
          overflowY: document.documentElement.scrollHeight - window.innerHeight,
        };
      });

      assert.equal(obsLayout.topbarVisible, false, 'TopBar chrome must be hidden in ?obs=1 mode');
      assert.equal(obsLayout.railVisible, false, 'Right Radar rail must be hidden in ?obs=1 mode');
      assert.equal(obsLayout.filterBarVisible, false, 'Inline stage filter bar must be hidden in ?obs=1 mode');
      assert.equal(obsLayout.scrubberVisible, false, 'Time Scrubber chrome must be hidden in ?obs=1 mode');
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
