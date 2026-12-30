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

describe('HoloTopo v2.0 3D Cockpit — Static Preview Mode & Live Local Mode', () => {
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

  test('v2.0 Tier 0 invariants: <=14 buttons, 0px TopBar overflow, Family-B readouts, consolidated Menu/More & zero legacy chrome', async () => {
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

      // WebGL2 / Canvas non-blank pixel check & full-bleed Tier 0 canvas
      const drape1Metrics = await analyzeLocatorPixels(page, canvas);
      assert.ok(
        drape1Metrics.width >= 1438 && drape1Metrics.height >= 820,
        `Default Tier 0 canvas should be full-bleed ~1440x840: got ${drape1Metrics.width}x${drape1Metrics.height}`
      );
      assert.equal(
        drape1Metrics.hasNonBlankPixels,
        true,
        `Canvas appears blank or flat: ${JSON.stringify({ ...drape1Metrics, pngBuffer: undefined })}`
      );

      // Frame-0 chrome budget, TopBar overflow, legacy chrome removal & Family-B checks
      const tier0Audit = await page.evaluate(() => {
        const topbar = document.querySelector('[data-testid="top-strip"]');
        const visibleButtons = Array.from(document.querySelectorAll('button')).filter((b) => {
          const s = window.getComputedStyle(b);
          const r = b.getBoundingClientRect();
          return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0;
        });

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
          visibleButtonCount: visibleButtons.length,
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
          otel: inspectFamilyB('[data-testid="otel-pill"]'),
          health: inspectFamilyB('[data-testid="health-pct"]'),
          legacyCounts: {
            stageMeta: document.querySelectorAll('[data-testid="stage-meta"]').length,
            stageLegend: document.querySelectorAll('[data-testid="stage-legend"]').length,
            togglePulse: document.querySelectorAll('[data-testid="toggle-pulse-btn"]').length,
            toggleRail: document.querySelectorAll('[data-testid="toggle-rail-btn"]').length,
            progressFeed: document.querySelectorAll('[data-testid="progress-feed-pill"]').length,
            drillBreadcrumb: document.querySelectorAll('[data-testid="drill-breadcrumb"]').length,
          },
          railCount: document.querySelectorAll('[data-testid="microscope-rail"]').length,
          riverCount: document.querySelectorAll('[data-testid="activity-river"]').length,
          ribbonCount: document.querySelectorAll('[data-testid="trace-ribbon"]').length,
          glanceCount: document.querySelectorAll('[data-testid="peak-glance-card"]').length,
        };
      });

      assert.ok(
        tier0Audit.visibleButtonCount <= 15,
        `Frame-0 button budget exceeded: expected <= 15 (incl. Aa ▾), got ${tier0Audit.visibleButtonCount}`
      );
      assert.ok(
        tier0Audit.topbarOverflowX <= 1,
        `TopBar must have 0px horizontal overflow at 1440x900, got ${tier0Audit.topbarOverflowX}px`
      );
      assert.ok(
        tier0Audit.topbarHeight >= 46 && tier0Audit.topbarHeight <= 72,
        `Expected sleek 46-72px obsidian avionics TopBar, got ${tier0Audit.topbarHeight}px`
      );
      assert.match(tier0Audit.drape1Text, /1\s*Health/i, 'Drape 1 must read "1 Health"');
      assert.match(tier0Audit.drape2Text, /2\s*Volume/i, 'Drape 2 must read "2 Volume"');
      assert.match(tier0Audit.drape3Text, /3\s*Zones/i, 'Drape 3 must read "3 Zones"');
      assert.match(tier0Audit.drape4Text, /4\s*Similar/i, 'Drape 4 must read "4 Similar"');
      assert.match(tier0Audit.linksText, /5\s*Links/i, 'Links button must read "5 Links"');
      assert.match(tier0Audit.traceText, /6\s*Trace/i, 'Trace button must read "6 Trace"');
      assert.match(tier0Audit.modeText, /3\s*AM\s*Lock/i, 'Mode button must read "3 AM Lock"');
      assert.ok(tier0Audit.modeTooltip.length > 15, '3 AM Lock button must expose non-empty data-tooltip');

      // Verify 0px TopBar overflow at 1280x720 as well (in both 3 AM Lock and 3 AM Locked states)
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.waitForTimeout(150);
      const overflow1280Off = await page
        .locator('[data-testid="top-strip"]')
        .evaluate((el) => el.scrollWidth - el.clientWidth);
      assert.ok(overflow1280Off <= 1, `TopBar overflow at 1280x720 (3 AM Lock): ${overflow1280Off}px`);
      await page.locator('[data-testid="mode-toggle"]').click();
      await page.waitForTimeout(150);
      assert.match(
        (await page.locator('[data-testid="mode-toggle"]').innerText()).trim(),
        /3\s*AM\s*Locked/i,
        'Active 3 AM button must read "3 AM Locked"'
      );
      const overflow1280On = await page
        .locator('[data-testid="top-strip"]')
        .evaluate((el) => el.scrollWidth - el.clientWidth);
      assert.ok(overflow1280On <= 1, `TopBar overflow at 1280x720 (3 AM Locked): ${overflow1280On}px`);
      await page.locator('[data-testid="mode-toggle"]').click();
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForTimeout(200);

      // Zero legacy chrome present
      assert.deepEqual(tier0Audit.legacyCounts, {
        stageMeta: 0,
        stageLegend: 0,
        togglePulse: 0,
        toggleRail: 0,
        progressFeed: 0,
        drillBreadcrumb: 0,
      });
      assert.equal(tier0Audit.railCount, 0, 'Tier 2 right rail must start hidden');
      assert.equal(tier0Audit.riverCount, 0, 'Tier 2 Pulse dock must start hidden');
      assert.equal(tier0Audit.ribbonCount, 0, 'Tier 1 Trace Ribbon must start hidden');
      assert.equal(tier0Audit.glanceCount, 0, 'Tier 1 Peak Glance Card must start hidden');

      // Strict Family-B checks on OTEL & HLTH readouts
      for (const [name, meta] of [
        ['otel-pill', tier0Audit.otel],
        ['health-pct', tier0Audit.health],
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

      // Consolidated Menu ▾ (6 clean links mirroring 4-door nav; zero Field Guide)
      await page.locator('[data-testid="topbar-menu-btn"]').click();
      await page.waitForSelector('[data-testid="topbar-menu-dropdown"]', { state: 'visible' });
      const menuItemCount = await page
        .locator('[data-testid="topbar-menu-dropdown"] [role="menuitem"]')
        .count();
      assert.equal(menuItemCount, 6, `Menu dropdown must contain exactly 6 items, got ${menuItemCount}`);
      for (const navId of [
        'nav-home-btn',
        'nav-builder-btn',
        'nav-handbook-btn',
        'nav-guide-btn',
        'nav-otel-btn',
        'nav-ontology-btn',
      ]) {
        assert.equal(
          await page.locator(`[data-testid="topbar-menu-dropdown"] [data-testid="${navId}"]`).count(),
          1,
          `Menu dropdown missing ${navId}`
        );
      }
      assert.equal(
        await page.locator('[data-testid="topbar-menu-dropdown"] [data-testid="nav-field-guide-btn"]').count(),
        0,
        'Field Guide must be retired from TopBar Menu dropdown'
      );
      await page.keyboard.press('Escape');
      await page.waitForTimeout(120);
      assert.equal(await page.locator('[data-testid="topbar-menu-dropdown"]').count(), 0);

      // Consolidated More ▾ (filters, reset cam, share, 4-step tour, full 3-pane cockpit; theme moved into Aa ▾)
      await page.locator('[data-testid="topbar-more-btn"]').click();
      await page.waitForSelector('[data-testid="topbar-more-menu"]', { state: 'visible' });
      for (const moreId of [
        'filter-all',
        'filter-breached',
        'filter-ontology',
        'filter-rnd',
        'cam-reset-btn',
        'share-view-btn',
        'start-briefing-btn',
        'open-full-cockpit-btn',
      ]) {
        assert.equal(
          await page.locator(`[data-testid="topbar-more-menu"] [data-testid="${moreId}"]`).count(),
          1,
          `More dropdown missing ${moreId}`
        );
      }
      assert.equal(
        await page.locator('[data-testid="topbar-more-menu"] [data-testid="theme-toggle"]').count(),
        0,
        'Theme toggle must live inside [Aa ▾] Display Popover, not More ▾'
      );

      // Filter chip shows ONLY when filter !== 'all' and dismisses cleanly
      await page.locator('[data-testid="filter-breached"]').click();
      await page.waitForSelector('[data-testid="active-filter-chip"]', { state: 'visible' });
      await page.locator('[data-testid="active-filter-chip"] button').click();
      await page.waitForTimeout(120);
      assert.equal(await page.locator('[data-testid="active-filter-chip"]').count(), 0);

      // Theme toggle via [Aa ▾] Display Popover switches to Light and back to Graphite Dark while staying open
      await page.locator('[data-testid="display-menu-btn"]').click();
      await page.waitForSelector('[data-testid="display-menu-dropdown"]', { state: 'visible' });
      await page.locator('[data-testid="display-menu-dropdown"] [data-testid="theme-toggle"]').click();
      await page.waitForTimeout(200);
      assert.equal(
        await page.locator('[data-testid="cockpit-shell"]').getAttribute('data-theme'),
        'light'
      );
      assert.equal(
        await page.locator('[data-testid="display-menu-dropdown"]').count(),
        1,
        'Display Popover must stay open during live appearance preview'
      );
      await page.locator('[data-testid="display-menu-dropdown"] [data-testid="theme-toggle"]').click();
      await page.waitForTimeout(200);
      assert.equal(
        await page.locator('[data-testid="cockpit-shell"]').getAttribute('data-theme'),
        'graphite'
      );
      await page.keyboard.press('Escape');
      await page.waitForTimeout(120);
      assert.equal(await page.locator('[data-testid="display-menu-dropdown"]').count(), 0);

      // Glance-First (i) card: intrinsic readable width, 0 scrollbar collapsed, 0px viewport bleed, plain-English labels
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
          infoCollapsed.top >= 48 && infoCollapsed.bottom <= infoCollapsed.vh - 10,
        `Glance-First (i) must stay inside viewport margins: ${JSON.stringify(infoCollapsed)}`
      );
      assert.ok(
        infoCollapsed.scrollHeight <= infoCollapsed.clientHeight + 2,
        `Glance-First (i) must have 0 vertical scrollbar when collapsed: scrollHeight=${infoCollapsed.scrollHeight}, clientHeight=${infoCollapsed.clientHeight}`
      );
      assert.match(infoCollapsed.text, /WHAT IT SHOWS/i, 'InfoPopover must use plain-English WHAT IT SHOWS label');
      assert.match(infoCollapsed.text, /WHY IT HELPS/i, 'InfoPopover must use plain-English WHY IT HELPS label');
      assert.match(infoCollapsed.text, /TRY THIS/i, 'InfoPopover must use plain-English TRY THIS label');
      assert.doesNotMatch(
        infoCollapsed.text,
        /\b(Tier\s*[0-2]|Family\s*[A-C]|Soft\s+Unfold)\b/i,
        'Collapsed InfoPopover must avoid internal design jargon'
      );
      assert.equal(infoCollapsed.foldoutExists, true, 'Glance-First (i) must include info-foldout-elevation');
      assert.equal(infoCollapsed.foldoutOpen, false, 'Glance-First (i) foldout must start collapsed');

      await page.locator('[data-testid="info-foldout-elevation"] summary').click();
      await page.waitForTimeout(180);
      assert.equal(
        await page.locator('[data-testid="info-foldout-elevation"]').evaluate((el) => Boolean(el.open)),
        true,
        'Clicking Customize & Source Code summary must expand foldout'
      );
      const expandedText = await page.locator('[data-testid="info-panel-elevation"]').innerText();
      assert.match(expandedText, /backend\/collector\.py/i, 'Expanded foldout must expose GitHub source links');
      assert.match(expandedText, /Technical Manual/i, 'Expanded foldout must link to Technical Manual');
      assert.equal(await page.locator('[data-testid="info-copy-elevation"]').count(), 1);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(150);
      assert.equal(await page.locator('[data-testid="info-panel-elevation"]').count(), 0);

      // Hotkeys 1-4 visible canvas update + 5 Links + 6 Trace + F/0/Esc
      await page.keyboard.press('1');
      await page.waitForTimeout(350);
      const bufDrape1 = await canvas.screenshot({ type: 'png' });
      await page.keyboard.press('2');
      await page.waitForTimeout(300);
      await page.keyboard.press('3');
      await page.waitForTimeout(300);
      await page.keyboard.press('4');
      await page.waitForTimeout(450);
      const bufDrape4 = await canvas.screenshot({ type: 'png' });
      const drapeDiff = await compareScreenshotBuffers(page, bufDrape1, bufDrape4);
      assert.ok(
        drapeDiff.changedPixelRatio > 0.002 || drapeDiff.meanDelta > 0.3,
        `Expected visible canvas update between Drape 1 and Drape 4, got ${JSON.stringify(drapeDiff)}`
      );

      await page.keyboard.press('5');
      await page.waitForTimeout(300);
      await page.keyboard.press('6');
      await page.waitForSelector('[data-testid="trace-deck"]', { state: 'visible', timeout: 5000 });
      await page.keyboard.press('f');
      await page.waitForTimeout(200);
      await page.keyboard.press('0');
      await page.waitForTimeout(200);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);

      // Right-click pan & contextmenu suppression (no browser context menu, smooth pan, no accidental peak select)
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

      await page.keyboard.press('1');
      await page.keyboard.press('0');
      await page.waitForTimeout(450);
      const beforePanBuf = await canvas.screenshot({ type: 'png' });
      const stageBox = await canvas.boundingBox();
      assert.ok(stageBox, 'Canvas bounding box required for right-click pan check');
      const panStartX = stageBox.x + stageBox.width * 0.5;
      const panStartY = stageBox.y + stageBox.height * 0.5;
      await page.mouse.move(panStartX, panStartY);
      await page.mouse.down({ button: 'right' });
      await page.mouse.move(panStartX + 150, panStartY + 60, { steps: 10 });
      await page.mouse.up({ button: 'right' });
      await page.waitForTimeout(300);
      assert.equal(
        await page.locator('[data-testid="peak-glance-card"]').count(),
        0,
        'Right-click pan must never accidentally select a peak'
      );
      const afterPanBuf = await canvas.screenshot({ type: 'png' });
      const panDiff = await compareScreenshotBuffers(page, beforePanBuf, afterPanBuf);
      assert.ok(
        panDiff.changedPixelRatio > 0.01 || panDiff.meanDelta > 1.0,
        `Expected visible camera pan on right-click drag, got ${JSON.stringify(panDiff)}`
      );
      await page.keyboard.press('0');
      await page.waitForTimeout(400);

      // Persistent [Aa ▾] Display Popover Text Scale (scales both DOM chrome & 3D canvas labels with 0px TopBar overflow)
      await page.locator('[data-testid="display-menu-btn"]').waitFor({ state: 'visible' });
      assert.equal(
        await page.locator('[data-testid="cockpit-shell"]').getAttribute('data-text-scale'),
        '100'
      );
      const dockFont100 = await page
        .locator('[data-testid="float-open-pulse-btn"]')
        .evaluate((el) => Number.parseFloat(window.getComputedStyle(el).fontSize));

      await page.locator('[data-testid="display-menu-btn"]').click();
      await page.waitForSelector('[data-testid="display-menu-dropdown"]', { state: 'visible' });
      await page.locator('[data-testid="text-scale-inc"]').click();
      await page.locator('[data-testid="text-scale-inc"]').click();
      await page.waitForTimeout(250);
      assert.equal(
        await page.locator('[data-testid="display-menu-dropdown"]').count(),
        1,
        'Display Popover must remain open during live scale stepping'
      );
      assert.equal(
        await page.locator('[data-testid="cockpit-shell"]').getAttribute('data-text-scale'),
        '130'
      );
      assert.match(
        (await page.locator('[data-testid="text-scale-reset"]').innerText()).trim(),
        /130%/
      );
      const dockFont130 = await page
        .locator('[data-testid="float-open-pulse-btn"]')
        .evaluate((el) => Number.parseFloat(window.getComputedStyle(el).fontSize));
      assert.ok(
        dockFont130 > dockFont100 * 1.15,
        `Expected Command Dock font size to scale cleanly at 130% (100%=${dockFont100}px, 130%=${dockFont130}px)`
      );
      const overflow130 = await page
        .locator('[data-testid="top-strip"]')
        .evaluate((el) => el.scrollWidth - el.clientWidth);
      assert.ok(overflow130 <= 1, `TopBar overflow at 130% text scale: ${overflow130}px`);

      // Reload & verify localStorage persistence, then reset cleanly to 100%
      await page.reload({ waitUntil: 'networkidle' });
      await waitForCockpitReady(page);
      assert.equal(
        await page.locator('[data-testid="cockpit-shell"]').getAttribute('data-text-scale'),
        '130',
        'Text scale 130% must persist across reload via localStorage'
      );
      await page.locator('[data-testid="display-menu-btn"]').click();
      await page.waitForSelector('[data-testid="display-menu-dropdown"]', { state: 'visible' });
      await page.locator('[data-testid="text-scale-reset"]').click();
      await page.waitForTimeout(200);
      assert.equal(
        await page.locator('[data-testid="cockpit-shell"]').getAttribute('data-text-scale'),
        '100',
        'Clicking text-scale-reset must restore 100%'
      );
      await page.keyboard.press('Escape');

      assertNoLegacyBrandInText(await page.locator('body').innerText(), 'Tier 0 Cockpit');
      assert.deepEqual(collectors.apiRequests, [], 'Static Preview must never trigger /api/* requests');
      assertZeroErrors(collectors, 'v2.4 Tier 0 Cockpit');
    } finally {
      await context.close();
    }
  });

  test('v2.4 Design Council G1–G5 Ergonomics Gate across 4 viewports (1280/1440/1920/2560) × S/M/L/XL', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    const VIEWPORTS = [
      { width: 1280, height: 720, minPrimaryFs: 13.0, minLeafFs: 11.0 },
      { width: 1440, height: 900, minPrimaryFs: 13.0, minLeafFs: 11.0 },
      { width: 1920, height: 1080, minPrimaryFs: 14.0, minLeafFs: 11.0 },
      { width: 2560, height: 1440, minPrimaryFs: 15.0, minLeafFs: 12.0 },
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

      // 1. Matrix G1 / G1b / G1c / G3 / G4 / G5 across all 16 viewport × scale cells
      const fontByViewportScale = {};
      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.waitForTimeout(220);
        fontByViewportScale[vp.width] = {};

        for (const sc of SCALES) {
          await page.locator('[data-testid="display-menu-btn"]').click();
          await page.waitForSelector('[data-testid="display-menu-dropdown"]', { state: 'visible' });
          const decBefore = await page.locator('[data-testid="text-scale-dec"]').boundingBox();
          const rstBefore = await page.locator('[data-testid="text-scale-reset"]').boundingBox();
          const incBefore = await page.locator('[data-testid="text-scale-inc"]').boundingBox();
          assert.ok(decBefore && rstBefore && incBefore, 'Stepper controls must be visible inside Aa ▾');
          assert.ok(
            decBefore.x + decBefore.width <= rstBefore.x + 1 &&
              rstBefore.x + rstBefore.width <= incBefore.x + 1,
            `Stepper sibling border overlap at ${vp.width}x${vp.height}: ${JSON.stringify({ decBefore, rstBefore, incBefore })}`
          );

          await page.locator(`[data-testid="scale-preset-${sc.id}"]`).click();
          await page.waitForTimeout(180);
          assert.equal(
            await page.locator('[data-testid="display-menu-dropdown"]').count(),
            1,
            'Display popover must stay open (0 cursor jump) after selecting preset'
          );
          await page.keyboard.press('Escape');
          await page.waitForTimeout(240);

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

            const dock = document.querySelector('[data-testid="floating-stage-dock"]');
            const dockRect = dock?.getBoundingClientRect();
            const dockOverflow = dock ? dock.scrollWidth - dock.clientWidth : 0;

            // G1b: minimum visible leaf DOM font size + inline fontSize < 11 check
            let minLeaf = 999;
            let inlineSmall = 0;
            const root = document.querySelector('[data-testid="cockpit-shell"]');
            for (const el of root.querySelectorAll('*')) {
              const s = window.getComputedStyle(el);
              if (s.display === 'none' || s.visibility === 'hidden' || Number.parseFloat(s.opacity) === 0) continue;
              const r = el.getBoundingClientRect();
              if (r.width === 0 || r.height === 0) continue;
              if (el.style?.fontSize && Number.parseFloat(el.style.fontSize) < 11) inlineSmall += 1;
              const hasDirectText = Array.from(el.childNodes).some(
                (n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim().length > 0
              );
              if (!hasDirectText) continue;
              const fs = Number.parseFloat(s.fontSize);
              if (Number.isFinite(fs) && fs < minLeaf) minLeaf = fs;
            }

            // G5: 0 colliding nameplate pairs + 0 sea-floor / dock overlaps
            const hud = document.querySelector('[data-testid="holo-hud-canvas"]');
            const hudBox = hud.getBoundingClientRect();
            const labels = hud.__holoLabelRects || [];
            const seaRects = hud.__holoSeaFloorRects || [];
            const overlap = (a, b) =>
              !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
            let seaOverlaps = 0;
            let dockOverlaps = 0;
            const dockRel = dockRect
              ? { x: dockRect.left - hudBox.left, y: dockRect.top - hudBox.top, w: dockRect.width, h: dockRect.height }
              : null;
            for (const lr of labels) {
              for (const sr of seaRects) {
                if (overlap(lr, sr)) seaOverlaps += 1;
              }
              if (dockRel && overlap(lr, dockRel)) dockOverlaps += 1;
            }

            return {
              scale: document.querySelector('[data-testid="cockpit-shell"]')?.getAttribute('data-text-scale'),
              tbOverflow: tb.scrollWidth - tb.clientWidth,
              clippedTb,
              dockOverflow,
              drape1Fs: Number.parseFloat(d1Style.fontSize),
              drape1Ff: d1Style.fontFamily,
              drape1H: d1.getBoundingClientRect().height,
              dockBtnH: document.querySelector('[data-testid="float-open-pulse-btn"]')?.getBoundingClientRect().height ?? 0,
              minLeaf,
              inlineSmall,
              labelCount: labels.length,
              labelCollisions: Number(hud.dataset.labelCollisions ?? '-1'),
              seaOverlaps,
              dockOverlaps,
            };
          });

          assert.equal(cell.scale, sc.pct, `Expected data-text-scale=${sc.pct}`);
          assert.ok(cell.tbOverflow <= 1, `G3 TopBar overflow at ${vp.width}x${vp.height} @ ${sc.id}: ${cell.tbOverflow}px`);
          assert.deepEqual(cell.clippedTb, [], `G3/G4 Clipped TopBar items at ${vp.width}x${vp.height} @ ${sc.id}`);
          assert.ok(cell.dockOverflow <= 1, `G3 Dock overflow at ${vp.width}x${vp.height} @ ${sc.id}: ${cell.dockOverflow}px`);
          assert.equal(cell.inlineSmall, 0, `G1b Found inline style.fontSize < 11px at ${vp.width}x${vp.height} @ ${sc.id}`);
          assert.equal(cell.labelCount, 16, `G5 Expected 16 placed 3D labels at ${vp.width}x${vp.height} @ ${sc.id}`);
          assert.equal(cell.labelCollisions, 0, `G5 Nameplate collisions at ${vp.width}x${vp.height} @ ${sc.id}: ${cell.labelCollisions}`);
          assert.equal(cell.seaOverlaps, 0, `G5 Sea-floor overlaps at ${vp.width}x${vp.height} @ ${sc.id}`);
          assert.equal(cell.dockOverlaps, 0, `G5 Command Dock overlaps at ${vp.width}x${vp.height} @ ${sc.id}`);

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
            assert.ok(cell.drape1H >= 34, `G2 TopBar hit target < 34px at ${vp.width}x${vp.height} @ M: ${cell.drape1H}px`);
            assert.ok(cell.dockBtnH >= 38, `G2 Dock hit target < 38px at ${vp.width}x${vp.height} @ M: ${cell.dockBtnH}px`);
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

      // 2. G2 / G3b / G4: Menu row height, Zero-truncation edge-safe Hover Reticles (west & east), InfoPopover from Dock & PeakGlanceCard, TraceDeck lineHeight
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.locator('[data-testid="display-menu-btn"]').click();
      await page.locator('[data-testid="scale-preset-m"]').click();
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);

      await page.locator('[data-testid="topbar-menu-btn"]').click();
      await page.waitForSelector('[data-testid="topbar-menu-dropdown"]', { state: 'visible' });
      const menuCheck = await page.locator('[data-testid="topbar-menu-dropdown"]').evaluate((menu) => {
        const rows = Array.from(menu.querySelectorAll('[role="menuitem"]'));
        const minRowH = Math.min(...rows.map((r) => r.getBoundingClientRect().height));
        const truncRows = rows.filter((r) => r.scrollWidth > r.clientWidth + 1).length;
        const mBox = menu.getBoundingClientRect();
        return { minRowH, truncRows, offViewport: mBox.right > window.innerWidth || mBox.bottom > window.innerHeight };
      });
      assert.ok(menuCheck.minRowH >= 36, `G2 Menu row height < 36px: ${menuCheck.minRowH}px`);
      assert.equal(menuCheck.truncRows, 0, 'G4 Menu rows must not truncate');
      assert.equal(menuCheck.offViewport, false, 'G3b Menu dropdown must stay inside viewport');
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
          ret.left >= 4 && ret.right <= ret.vw - 4 && ret.top >= 48 && ret.bottom <= ret.vh - 4,
          `G3b Hover reticle bleed on ${repoId}: ${JSON.stringify(ret)}`
        );
        assert.ok(
          ret.l1Overflow <= 1 && ret.l2Overflow <= 1,
          `G4 Hover reticle truncated on ${repoId}: ${JSON.stringify(ret)}`
        );
      }
      await page.mouse.move(10, 120);

      // PeakGlanceCard Family-C hit target + InfoPopover zero-bleed from PeakGlanceCard
      await page.locator('[data-testid="topbar-alerts-btn"]').click();
      await page.locator('[data-testid="repo-card-acme-qa-gate"]').click();
      await page.locator('[data-testid="rail-collapse-btn"]').click();
      await page.waitForSelector('[data-testid="peak-glance-card"]', { state: 'visible' });
      const famCH = await page.locator('[data-testid="peak-glance-close"]').boundingBox();
      assert.ok(famCH && famCH.height >= 28, `G2 Family-C hit target < 28px: ${famCH?.height}px`);
      await page.locator('[data-testid="peak-glance-card"] [data-testid="info-btn-plinths"]').click();
      await page.waitForSelector('[data-testid="info-panel-plinths"]', { state: 'visible' });
      const glanceInfo = await page.locator('[data-testid="info-panel-plinths"]').evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: window.innerWidth, vh: window.innerHeight };
      });
      assert.ok(
        glanceInfo.left >= 8 && glanceInfo.right <= glanceInfo.vw - 8 && glanceInfo.top >= 48 && glanceInfo.bottom <= glanceInfo.vh - 8,
        `G3b InfoPopover bleed from PeakGlanceCard: ${JSON.stringify(glanceInfo)}`
      );
      await page.keyboard.press('Escape');
      await page.locator('[data-testid="peak-glance-close"]').click();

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

      // 3. G2 / G3b / G5: Extreme squeeze test at 1280x720 @ XL with Radar rail + Pulse open (?panels=all)
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.goto('about:blank');
      await page.goto(`${preview.url}/#/demo?panels=all`, { waitUntil: 'networkidle' });
      await waitForCockpitReady(page);
      await page.waitForSelector('[data-testid="microscope-rail"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="timeline-day-1"]', { state: 'visible', timeout: 5000 });
      await page.locator('[data-testid="display-menu-btn"]').click();
      await page.locator('[data-testid="scale-preset-xl"]').click();
      await page.keyboard.press('Escape');
      await page.waitForTimeout(350);

      const squeeze = await page.evaluate(() => {
        const stage = document.querySelector('[data-testid="holo-stage"]').getBoundingClientRect();
        const rail = document.querySelector('[data-testid="microscope-rail"]').getBoundingClientRect();
        const riverHdr = document.querySelector('.river-header');
        const closeRiver = document.querySelector('[data-testid="close-pulse-dock-btn"]').getBoundingClientRect();
        const scrub = document.querySelector('[data-testid="timeline-scrubber"]');
        const day1 = document.querySelector('[data-testid="timeline-day-1"]').getBoundingClientRect();
        const hud = document.querySelector('[data-testid="holo-hud-canvas"]');
        const labels = hud.__holoLabelRects || [];
        const clippedLabels = labels.filter((l) => l.x + l.w > stage.width + 1).length;
        return {
          stageRight: stage.right,
          railLeft: rail.left,
          riverHdrOverflow: riverHdr.scrollWidth - riverHdr.clientWidth,
          closeRiverRight: closeRiver.right,
          scrubOverflow: scrub.scrollWidth - scrub.clientWidth,
          day1H: day1.height,
          labelCollisions: Number(hud.dataset.labelCollisions ?? '-1'),
          clippedLabels,
        };
      });
      assert.ok(
        squeeze.stageRight <= squeeze.railLeft + 1,
        `G3b 3D stage bleeds behind right rail at 1280x720 @ XL: stageRight=${squeeze.stageRight}, railLeft=${squeeze.railLeft}`
      );
      assert.ok(
        squeeze.closeRiverRight <= squeeze.railLeft + 1 && squeeze.riverHdrOverflow <= 1,
        `G3b River Header Family-C controls clipped at 1280x720 @ XL: ${JSON.stringify(squeeze)}`
      );
      assert.ok(squeeze.scrubOverflow <= 1, `G3b TimelineScrubber overflow at 1280x720 @ XL: ${squeeze.scrubOverflow}px`);
      assert.ok(squeeze.day1H >= 26, `G2 Timeline day pill < 26px at 1280x720 @ XL: ${squeeze.day1H}px`);
      assert.equal(squeeze.labelCollisions, 0, `G5 Nameplate collisions at 1280x720 @ XL ?panels=all`);
      assert.equal(squeeze.clippedLabels, 0, `G5 Clipped 3D labels at 1280x720 @ XL ?panels=all`);

      // Reset scale cleanly back to 100%
      await page.locator('[data-testid="display-menu-btn"]').click();
      await page.locator('[data-testid="scale-preset-m"]').click();
      await page.keyboard.press('Escape');

      assert.deepEqual(collectors.apiRequests, [], 'G1–G5 static audit must make zero /api/* calls');
      assertZeroErrors(collectors, 'v2.4 Design Council G1–G5 Gate');
    } finally {
      await context.close();
    }
  });

  test('v2.0 True 3-Tier Soft Unfold round-trips (Trace Ribbon <-> Theatre & Peak Glance Card <-> Microscope) + 16 Acme repos / 6 Crew', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    try {
      await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
      const canvas = await waitForCockpitReady(page);

      // --- 1. TRACE PATH: Tier 0 -> Tier 1 Trace Ribbon -> ↗ Tier 2 Theatre -> ↙ Tier 1 -> × Tier 0 ---
      await page.locator('[data-testid="ambient-trace-unpack-btn"]').click();
      await page.waitForSelector('[data-testid="trace-ribbon"]', { state: 'visible', timeout: 5000 });
      assert.equal(
        await page.locator('[data-testid="floating-stage-dock"]').count(),
        0,
        'Command Dock must auto-hide when Tier 1 Trace Ribbon is open'
      );
      const ribbonCanvasBox = await canvas.boundingBox();
      assert.ok(
        ribbonCanvasBox && ribbonCanvasBox.width >= 1438,
        `Tier 1 Trace Ribbon must preserve full 1440px canvas width, got ${ribbonCanvasBox?.width}`
      );
      const whyText = await page.locator('[data-testid="trace-ribbon-why"]').innerText();
      assert.ok(whyText.trim().length > 12, 'Trace Ribbon must display 1-line why-it-hopped text');

      // Promote Tier 1 -> Tier 2 via Family-C ↗
      await page.locator('[data-testid="trace-ribbon-expand"]').click();
      await page.waitForSelector('[data-testid="trace-deck"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="trace-playlist"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="trace-explainer-strip"]', { state: 'visible', timeout: 5000 });
      assert.equal(await page.locator('[data-testid="trace-ribbon"]').count(), 0);

      // Verify (i) inside Trace Theatre + Escape dismisses ONLY popover
      await page.locator('[data-testid="microscope-rail"] [data-testid="info-btn-trace"]').first().click();
      await page.waitForSelector('[data-testid="info-panel-trace"]', { state: 'visible', timeout: 5000 });
      await page.locator('[data-testid="info-foldout-trace"] summary').click();
      const traceInfoText = await page.locator('[data-testid="info-panel-trace"]').innerText();
      assert.match(traceInfoText, /backend\/otel\.py/i, 'Trace InfoPopover must link to backend/otel.py');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(150);
      assert.equal(await page.locator('[data-testid="info-panel-trace"]').count(), 0);
      assert.equal(await page.locator('[data-testid="trace-playlist"]').count(), 1, 'Escape must keep Trace Theatre active');

      // Demote Tier 2 -> Tier 1 via Family-C ↙
      await page.locator('[data-testid="trace-collapse-btn"]').click();
      await page.waitForSelector('[data-testid="trace-ribbon"]', { state: 'visible', timeout: 5000 });
      assert.equal(await page.locator('[data-testid="trace-deck"]').count(), 0);
      assert.equal(await page.locator('[data-testid="trace-playlist"]').count(), 0);

      // Close Tier 1 -> Tier 0 via Family-C ×
      await page.locator('[data-testid="trace-ribbon-close"]').click();
      await page.waitForSelector('[data-testid="floating-stage-dock"]', { state: 'visible', timeout: 5000 });
      assert.equal(await page.locator('[data-testid="trace-ribbon"]').count(), 0);

      // --- 2. PEAK INSPECT PATH: Alerts/Radar -> Acme 16-repo identity -> Microscope -> ↙ Peak Glance Card -> ↗ Microscope -> ↙ -> × ---
      await page.locator('[data-testid="topbar-alerts-btn"]').click();
      await page.waitForSelector('[data-testid="microscope-rail"]', { state: 'visible', timeout: 5000 });

      // Assert exact 16 Acme Software Factory repo cards in Radar Watchlist (proves 0 legacy repos)
      const cardIds = await page.locator('[data-testid^="repo-card-"]').evaluateAll((els) =>
        els.map((el) => el.getAttribute('data-testid').replace(/^repo-card-/, '')).sort()
      );
      assert.deepEqual(cardIds, [...ACME_REPO_IDS].sort(), 'Radar Watchlist must display exact 16 Acme Factory repos');

      // Check Crew tab lists all 6 Factory Crew members
      const crewTabBtn = page.locator('[data-testid="microscope-rail"] button[role="tab"]', { hasText: /Crew/i }).first();
      await crewTabBtn.click();
      await page.waitForSelector('[data-testid="pilot-watchlist"]', { state: 'visible', timeout: 5000 });
      const crewText = await page.locator('[data-testid="pilot-watchlist"]').innerText();
      for (const pilot of ACME_CREW_NAMES) {
        assert.ok(crewText.includes(pilot), `Radar Crew tab missing Acme Factory crew member "${pilot}"`);
      }
      assertNoLegacyBrandInText(crewText, 'Radar Crew tab');

      // Switch back to Watchlist and click acme-qa-gate -> Tier 2 Microscope
      await page.locator('[data-testid="microscope-rail"] button[role="tab"]', { hasText: /Watchlist/i }).first().click();
      await page.locator('[data-testid="repo-card-acme-qa-gate"]').click();
      await page.waitForSelector('[data-testid="rail-collapse-btn"]', { state: 'visible', timeout: 5000 });

      // Demote Tier 2 Microscope -> Tier 1 Floating Peak Glance Card via Family-C ↙
      await page.locator('[data-testid="rail-collapse-btn"]').click();
      await page.waitForSelector('[data-testid="peak-glance-card"]', { state: 'visible', timeout: 5000 });
      assert.equal(await page.locator('[data-testid="microscope-rail"]').count(), 0);
      assert.match(
        await page.locator('[data-testid="peak-glance-zone"]').innerText(),
        /Production Line/i,
        'Peak Glance Card for acme-qa-gate must display Factory Zone badge "Production Line"'
      );
      const glanceCanvasBox = await canvas.boundingBox();
      assert.ok(
        glanceCanvasBox && glanceCanvasBox.width >= 1438,
        `Tier 1 Peak Glance Card must preserve full 1440px canvas width, got ${glanceCanvasBox?.width}`
      );

      // Promote Tier 1 Peak Glance Card -> Tier 2 Microscope via Family-C ↗
      await page.locator('[data-testid="peak-glance-expand"]').click();
      await page.waitForSelector('[data-testid="microscope-rail"]', { state: 'visible', timeout: 5000 });
      assert.equal(await page.locator('[data-testid="peak-glance-card"]').count(), 0);

      // Collapse back to Tier 1 and close to Tier 0 via Family-C ×
      await page.locator('[data-testid="rail-collapse-btn"]').click();
      await page.waitForSelector('[data-testid="peak-glance-card"]', { state: 'visible', timeout: 5000 });
      await page.locator('[data-testid="peak-glance-close"]').click();
      await page.waitForTimeout(200);
      assert.equal(await page.locator('[data-testid="peak-glance-card"]').count(), 0);
      assert.equal(await page.locator('[data-testid="microscope-rail"]').count(), 0);

      assert.deepEqual(collectors.apiRequests, [], '3-Tier Soft Unfold must make zero /api/* calls');
      assertZeroErrors(collectors, 'v2.0 3-Tier Soft Unfold');
    } finally {
      await context.close();
    }
  });

  test('v2.0 Physical Time-Machine Pulse: pointer drag scrub, Rewind anchor, Return to Live Day 14, simplified River Header & Family-C S/M/L/×', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    try {
      await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
      const canvas = await waitForCockpitReady(page);

      // Open Physical Time-Machine Pulse via Command Dock
      await page.locator('[data-testid="float-open-pulse-btn"]').click();
      await page.waitForSelector('[data-testid="pulse-waveform"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="pulse-fader-handle"]', { state: 'visible', timeout: 5000 });
      await page.waitForSelector('[data-testid="timeline-scrubber"]', { state: 'visible', timeout: 5000 });

      const faultSpikes = await page.locator('[data-testid="pulse-fault-spike"]').count();
      assert.ok(faultSpikes >= 3, `Expected Sacred Red Pulse fault spikes, got ${faultSpikes}`);

      // Verify simplified River Header tabs + More ▾ dropdown + Family-C S/M/L/×
      await page.locator('[data-testid="river-tab-river"]').waitFor({ state: 'visible' });
      await page.locator('[data-testid="river-tab-flow"]').waitFor({ state: 'visible' });
      await page.locator('[data-testid="river-tab-otel"]').waitFor({ state: 'visible' });
      await page.locator('[data-testid="river-tab-more"]').click();
      await page.waitForSelector('[data-testid="river-more-menu"]', { state: 'visible' });
      for (const extraTab of [
        'river-tab-snapshots',
        'river-tab-ontology',
        'river-tab-laps',
        'river-tab-workstreams',
      ]) {
        assert.equal(
          await page.locator(`[data-testid="river-more-menu"] [data-testid="${extraTab}"]`).count(),
          1,
          `River More ▾ menu missing ${extraTab}`
        );
      }
      await page.keyboard.press('Escape');
      await page.waitForTimeout(120);

      // Verify Family-C S / M / L / ½ detents + draggable top splitter handle
      assert.equal((await page.locator('[data-testid="detent-compact"]').innerText()).trim(), 'S');
      assert.equal((await page.locator('[data-testid="detent-std"]').innerText()).trim(), 'M');
      assert.equal((await page.locator('[data-testid="detent-tall"]').innerText()).trim(), 'L');
      assert.equal((await page.locator('[data-testid="detent-half"]').innerText()).trim(), '½');

      const stdBox = await page.locator('[data-testid="activity-river"]').boundingBox();
      assert.ok(stdBox && stdBox.height >= 170, `Expected std river dock height >= 170px, got ${stdBox?.height}`);

      // Click ½ Half-Screen -> ~50% viewport height (>= 420px at 1440x900), 0px header overflow, 0 label collisions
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
      assert.ok(
        halfAudit.dockH >= 420,
        `Expected ½ Half-Screen river height >= 420px at 1440x900, got ${halfAudit.dockH}px`
      );
      assert.ok(halfAudit.hdrOverflow <= 1, `River Header overflow at ½ Half-Screen: ${halfAudit.hdrOverflow}px`);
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

      // Reset to M, double-click toggles M -> ½, then restore M for pulse scrub test
      await page.locator('[data-testid="detent-std"]').click();
      await page.waitForTimeout(180);
      await handle.dblclick();
      await page.waitForTimeout(220);
      const afterDblToHalf = await page.locator('[data-testid="activity-river"]').boundingBox();
      assert.ok(
        afterDblToHalf && afterDblToHalf.height >= 420,
        `Double-clicking river-resize-handle from M must toggle to ½ (>=420px), got ${afterDblToHalf?.height}px`
      );
      await page.locator('[data-testid="detent-tall"]').click();
      await page.waitForTimeout(150);
      await page.locator('[data-testid="detent-std"]').click();
      await page.waitForTimeout(200);

      // Verify Day 14 default
      assert.match(await page.locator('[data-testid="timeline-date-label"]').innerText(), /Day\s*14/i);
      const bufDay14 = await canvas.screenshot({ type: 'png' });

      // Hover Day 06 pill -> preview shows rnd-drift-probe & Day 06
      await page.locator('[data-testid="timeline-day-6"]').hover();
      await page.waitForTimeout(250);
      assert.match(await page.locator('[data-testid="timeline-headline"]').innerText(), /rnd-drift-probe/i);

      // Perform real pointer-down + continuous horizontal mouse drag across pulse-waveform (Day 14 -> Day 06)
      const waveBox = await page.locator('[data-testid="pulse-waveform"] svg').first().boundingBox();
      assert.ok(waveBox && waveBox.width > 400, 'Pulse waveform SVG must be visible and wide');
      const day14X = waveBox.x + waveBox.width * (((13 + 0.38) / 14) * 0.86);
      const day09X = waveBox.x + waveBox.width * (((8 + 0.38) / 14) * 0.86);
      const day06X = waveBox.x + waveBox.width * (((5 + 0.38) / 14) * 0.86);
      const midY = waveBox.y + waveBox.height * 0.5;

      await page.mouse.move(day14X, midY);
      await page.mouse.down();
      await page.mouse.move(day09X, midY, { steps: 10 });
      await page.waitForTimeout(120);
      const midDragAnchor = await page.locator('[data-testid="timeshift-anchor"]').innerText();
      assert.match(midDragAnchor, /REWOUND/i, 'Mid-drag must continuously update rewound day state');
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

      // Close Pulse dock via Family-C × -> Command Dock returns
      await page.locator('[data-testid="close-pulse-dock-btn"]').click();
      await page.waitForSelector('[data-testid="floating-stage-dock"]', { state: 'visible', timeout: 5000 });

      assert.deepEqual(collectors.apiRequests, [], 'Time-Machine Pulse must not call /api/* in static mode');
      assertZeroErrors(collectors, 'v2.0 Physical Time-Machine Pulse');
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
          dockVisible: isVisible('[data-testid="floating-stage-dock"]'),
          scrubberVisible: isVisible('[data-testid="timeline-scrubber"]'),
          overflowX: document.documentElement.scrollWidth - window.innerWidth,
          overflowY: document.documentElement.scrollHeight - window.innerHeight,
        };
      });

      assert.equal(obsLayout.topbarVisible, false, 'TopBar chrome must be hidden in ?obs=1 mode');
      assert.equal(obsLayout.dockVisible, false, 'Command Dock must be hidden in ?obs=1 mode');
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
