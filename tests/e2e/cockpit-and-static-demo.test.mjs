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

function assertZeroErrors(collectors, label) {
  const s = collectors.summary();
  assert.deepEqual(s.consoleErrors, [], `${label}: unexpected console errors`);
  assert.deepEqual(s.pageErrors, [], `${label}: unexpected uncaught page errors`);
  assert.deepEqual(s.httpErrors, [], `${label}: unexpected HTTP 4xx/5xx responses`);
  assert.deepEqual(s.failedRequests, [], `${label}: unexpected failed network requests`);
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
  // Allow WebGL2 terrain frame loop to render settled initial geometry
  await page.waitForTimeout(700);
  return canvas;
}

describe('HoloTopo 3D Cockpit — Static Preview Mode & Live Local Mode', () => {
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

  test('Static Preview Mode (#/demo): zero /api/* calls, WebGL2 non-blank canvas, hotkeys 1-6/F/0/Esc', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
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

      // WebGL2 / Canvas non-blank pixel check & v1.5 full-bleed progressive-disclosure default
      const drape1Metrics = await analyzeLocatorPixels(page, canvas);
      assert.ok(
        drape1Metrics.width >= 1360 && drape1Metrics.height >= 780,
        `Default full-bleed map canvas too small at 1440x900: ${drape1Metrics.width}x${drape1Metrics.height}`
      );
      assert.equal(
        drape1Metrics.hasNonBlankPixels,
        true,
        `Canvas appears blank or flat: ${JSON.stringify({ ...drape1Metrics, pngBuffer: undefined })}`
      );

      // Progressive disclosure default: docks hidden until requested; floating Live Trace dock visible
      assert.equal(await page.locator('[data-testid="microscope-rail"]').count(), 0, 'Right rail should start hidden by default for full-bleed map');
      assert.equal(await page.locator('[data-testid="activity-river"]').count(), 0, 'Bottom Pulse dock should start hidden by default');
      await page.locator('[data-testid="ambient-trace-unpack-btn"]').waitFor({ state: 'visible', timeout: 5000 });

      // Click Live Trace unpack pill -> unfolds Trace Chronology Rail + contextual explainer + (i) InfoPopover
      await page.locator('[data-testid="ambient-trace-unpack-btn"]').click();
      await page.waitForSelector('[data-testid="trace-explainer-strip"]', { state: 'visible', timeout: 5000 });
      await page.locator('[data-testid="info-btn-trace"]').first().click();
      await page.waitForSelector('[data-testid="info-panel-trace"]', { state: 'visible', timeout: 5000 });
      const infoText = await page.locator('[data-testid="info-panel-trace"]').innerText();
      assert.match(infoText, /backend\/otel\.py/i, 'InfoPopover must link directly to GitHub source');
      await page.keyboard.press('Escape'); // Must dismiss ONLY popover, keeping Trace active
      await page.waitForTimeout(150);
      assert.equal(await page.locator('[data-testid="info-panel-trace"]').count(), 0);
      await page.locator('[data-testid="trace-exit-btn"]').click();
      await page.waitForTimeout(250);

      // Verify Pulse waveform & Flow Radar unfold cleanly on demand
      const pulseWaveform = page.locator('[data-testid="pulse-waveform"]');
      await pulseWaveform.waitFor({ state: 'visible', timeout: 5000 });
      const faultSpikes = await page.locator('[data-testid="pulse-fault-spike"]').count();
      assert.ok(faultSpikes >= 3, `Expected Sacred Red Pulse fault spikes on breach days, got ${faultSpikes}`);
      const railHeading = await page.locator('[data-testid="microscope-rail"]').innerText();
      assert.match(railHeading, /FLOW & ANOMALY RADAR|Estate Watchlist/i, 'Right rail should default to visual Flow & Anomaly Radar');

      // Ensure focus is on stage (not an input) before driving hotkeys
      await page.keyboard.press('1');
      await page.waitForTimeout(350);
      const bufDrape1 = await canvas.screenshot({ type: 'png' });

      await page.keyboard.press('2');
      await page.waitForTimeout(350);
      await page.keyboard.press('3');
      await page.waitForTimeout(350);
      await page.keyboard.press('4');
      await page.waitForTimeout(450);
      const bufDrape4 = await canvas.screenshot({ type: 'png' });

      const drapeDiff = await compareScreenshotBuffers(page, bufDrape1, bufDrape4);
      assert.ok(
        drapeDiff.changedPixelRatio > 0.002 || drapeDiff.meanDelta > 0.3,
        `Expected visible canvas update between Drape 1 and Drape 4, got ${JSON.stringify(drapeDiff)}`
      );

      // Hotkey 5: Structural Links
      await page.keyboard.press('5');
      await page.waitForTimeout(400);

      // Hotkey 6: Trace Theatre
      await page.keyboard.press('6');
      await page.waitForTimeout(500);
      const traceText = await page.locator('body').innerText();
      assert.match(
        traceText,
        /Trace Theatre|TRACE|Origin|Destination|Replay|Hop/i,
        'Pressing 6 should activate Trace Theatre controls'
      );

      // Hotkeys F (focus), 0 (reset camera), Esc (dismiss/reset)
      await page.keyboard.press('f');
      await page.waitForTimeout(250);
      await page.keyboard.press('0');
      await page.waitForTimeout(250);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);

      assert.deepEqual(
        collectors.apiRequests,
        [],
        'Hotkeys in Static Preview must never trigger /api/* requests'
      );
      assertZeroErrors(collectors, 'Static Preview Cockpit');
    } finally {
      await context.close();
    }
  });

  test('Static Preview Mode: 14-day Time Scrubber steps and plays across days with visual + headline delta', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    try {
      await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
      const canvas = await waitForCockpitReady(page);

      // Unfold bottom Time & Pulse scrubber via prominent progressive-disclosure control
      await page.locator('[data-testid="float-open-pulse-btn"]').click();
      await page.waitForTimeout(300);

      // Verify Day 14 default is loaded
      await page.waitForFunction(
        () => /Day\s*14/i.test(document.body.innerText),
        null,
        { timeout: 10000 }
      );

      const scrubber = page.locator('[data-testid="timeline-scrubber"]').first();
      await scrubber.waitFor({ state: 'visible', timeout: 10000 });

      const day14Text = await scrubber.innerText();
      const bufDay14 = await canvas.screenshot({ type: 'png' });

      // Click Day 01 node inside scrubber
      const day01Btn = scrubber.locator('button', { hasText: /^\s*0?1\s*$|Day\s*0?1/i }).first();
      const hasDirectDayBtn = (await day01Btn.count()) > 0;
      if (hasDirectDayBtn) {
        await day01Btn.click();
      } else {
        // Fallback: click Prev button multiple times
        const prevBtn = scrubber.locator('button[aria-label*="Prev" i], button:has-text("‹"), button:has-text("<")').first();
        for (let i = 0; i < 6; i += 1) {
          await prevBtn.click();
          await page.waitForTimeout(120);
        }
      }

      // Allow elevation interpolation & state headline to update
      await page.waitForTimeout(800);
      const earlierText = await scrubber.innerText();
      assert.notEqual(
        earlierText.trim(),
        day14Text.trim(),
        'Time Scrubber date/headline must update when stepping across days'
      );

      // Rewinding to an earlier day must display the top-center Time-Shift Anchor pill
      await page.waitForSelector('[data-testid="timeshift-anchor"]', { state: 'visible', timeout: 5000 });

      const bufEarlier = await canvas.screenshot({ type: 'png' });
      const dayDiff = await compareScreenshotBuffers(page, bufDay14, bufEarlier);
      assert.ok(
        dayDiff.changedPixelRatio > 0.001 || dayDiff.meanDelta > 0.2,
        `Expected terrain canvas change across 14-day scrubber days, got ${JSON.stringify(dayDiff)}`
      );

      // Test Play / Pause auto-stepping
      const playBtn = scrubber.locator('button', { hasText: /Play|▶/i }).first();
      if ((await playBtn.count()) > 0) {
        const beforePlay = await scrubber.innerText();
        await playBtn.click();
        await page.waitForTimeout(1900);
        const afterPlay = await scrubber.innerText();
        assert.notEqual(
          afterPlay.trim(),
          beforePlay.trim(),
          'Clicking Play on 14-day Time Scrubber must advance days automatically'
        );
        const pauseBtn = scrubber.locator('button', { hasText: /Pause|❚❚|⏸/i }).first();
        if ((await pauseBtn.count()) > 0) {
          await pauseBtn.click();
        }
      }

      assert.deepEqual(collectors.apiRequests, [], 'Time Scrubber must not call /api/* in static mode');
      assertZeroErrors(collectors, 'Static Time Scrubber');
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

      const threeAmBtn = page.locator('button', { hasText: /3\s*AM/i }).first();
      await threeAmBtn.waitFor({ state: 'visible', timeout: 10000 });
      await threeAmBtn.click();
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

  test('Static Preview Mode: ?obs=1 chrome-stripped 16:9 broadcast overlay', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    const collectors = attachPageCollectors(page);

    try {
      await page.goto(`${preview.url}/?obs=1&trace=1&speed=2`, { waitUntil: 'networkidle' });
      const canvas = await waitForCockpitReady(page);

      const obsLayout = await page.evaluate(() => {
        const c = document.querySelector('canvas');
        const rect = c ? c.getBoundingClientRect() : { width: 0, height: 0 };
        const topbar = document.querySelector('.topbar, [data-testid="cockpit-topbar"]');
        const scrubber = document.querySelector('.timeline-scrubber, [data-testid="timeline-scrubber"]');
        const isVisible = (el) => {
          if (!el) return false;
          const style = window.getComputedStyle(el);
          const box = el.getBoundingClientRect();
          return style.display !== 'none' && style.visibility !== 'hidden' && box.width > 0 && box.height > 0;
        };
        return {
          canvasWidth: rect.width,
          canvasHeight: rect.height,
          topbarVisible: isVisible(topbar),
          scrubberVisible: isVisible(scrubber),
          overflowX: document.documentElement.scrollWidth - window.innerWidth,
          overflowY: document.documentElement.scrollHeight - window.innerHeight,
        };
      });

      assert.equal(obsLayout.topbarVisible, false, 'TopBar chrome must be hidden in ?obs=1 mode');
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

  test('Live Local Mode (python3 holotopo.py): live meta injection, WebGL2 cockpit, hotkeys & 3 AM toggle', async () => {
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
      const threeAmBtn = page.locator('button', { hasText: /3\s*AM/i }).first();
      if ((await threeAmBtn.count()) > 0) {
        await threeAmBtn.click();
        await page.waitForTimeout(350);
        await threeAmBtn.click();
        await page.waitForTimeout(350);
      }

      assertZeroErrors(collectors, 'Live Local Mode Cockpit');
    } finally {
      await context.close();
    }
  });
});
