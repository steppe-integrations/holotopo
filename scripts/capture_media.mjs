#!/usr/bin/env node
/**
 * HoloTopo Live Media Capture Pipeline
 *
 * Launches a static preview server over built `frontend/dist/` (using the real
 * 14-day anonymized replay dataset) and records crisp, zero-mockup media from
 * the live HoloTopo UI via headless Chromium + Playwright ffmpeg:
 *   - 7 feature micro-video loops (800x450 VP9 .webm < 350 KB + .png posters)
 *   - Hero showcase loop (960x540 VP9 .webm + .png poster + optimized <= 4 MB GIF)
 *   - Branded 1200x630 OpenGraph social preview card using a real 3D Trace Theatre frame
 *
 * All outputs strip ffmpeg & PNG metadata tags so zero host metadata leaks.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REPO_ROOT,
  findFfmpegExecutable,
  findFullFfmpegExecutable,
  launchChromium,
  startVitePreview,
  stripPngTextChunks,
} from '../tests/e2e/chromium-helper.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PUBLIC_MEDIA_DIR = path.join(REPO_ROOT, 'frontend', 'public', 'media');
const DOCS_MEDIA_DIR = path.join(REPO_ROOT, 'docs', 'media');
const PUBLIC_OG_PATH = path.join(REPO_ROOT, 'frontend', 'public', 'social-preview-1200x630.png');
const DOCS_OG_PATH = path.join(DOCS_MEDIA_DIR, 'social-preview-1200x630.png');

const FEATURE_MAX_BYTES = 350 * 1024; // strictly < 350 KB per feature micro-video
const STORY_MAX_BYTES = 450 * 1024; // strictly < 450 KB per focused 3D story micro-video (860x484)
const HERO_GIF_MAX_BYTES = 4 * 1024 * 1024; // strictly <= 4 MB for GitHub README

function parseCliArgs(argv) {
  const opts = { verifyDir: null, only: null };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--verify-dir' && argv[i + 1]) {
      opts.verifyDir = path.resolve(argv[i + 1]);
      i += 1;
    } else if (argv[i] === '--only' && argv[i + 1]) {
      opts.only = new Set(argv[i + 1].split(',').map((s) => s.trim()).filter(Boolean));
      i += 1;
    }
  }
  return opts;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeCleanPng(filePath, pngBuffer) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, stripPngTextChunks(pngBuffer));
}

/**
 * Crops (optional) and high-quality Lanczos-resizes a PNG buffer via Pillow,
 * then strips all PNG text metadata chunks so zero host metadata leaks.
 */
function cropAndWritePng(pngBuffer, outputPath, { cropBox = null, outWidth = null, outHeight = null, tmpDir }) {
  ensureDir(path.dirname(outputPath));
  const rawTmp = path.join(tmpDir, `raw-${path.basename(outputPath)}-${Date.now()}.png`);
  fs.writeFileSync(rawTmp, pngBuffer);
  const py = `
import json, sys
from PIL import Image

src, dst, spec_json = sys.argv[1:4]
spec = json.loads(spec_json)
im = Image.open(src).convert("RGB")
w, h = im.size
box = spec.get("cropBox")
if box:
    x0 = max(0, min(w - 1, int(round(box["x"]))))
    y0 = max(0, min(h - 1, int(round(box["y"]))))
    x1 = max(x0 + 1, min(w, int(round(box["x"] + box["w"]))))
    y1 = max(y0 + 1, min(h, int(round(box["y"] + box["h"]))))
    im = im.crop((x0, y0, x1, y1))
ow, oh = spec.get("outWidth"), spec.get("outHeight")
if ow and oh:
    im = im.resize((int(ow), int(oh)), Image.Resampling.LANCZOS)
im.save(dst, format="PNG", optimize=True, compress_level=9)
`;
  const res = spawnSync(
    'python3',
    ['-c', py, rawTmp, outputPath, JSON.stringify({ cropBox, outWidth, outHeight })],
    { encoding: 'utf8', timeout: 30000 }
  );
  fs.rmSync(rawTmp, { force: true });
  if (res.status !== 0) {
    throw new Error(`cropAndWritePng (${path.basename(outputPath)}) failed: ${res.stderr || res.stdout}`);
  }
  const clean = stripPngTextChunks(fs.readFileSync(outputPath));
  fs.writeFileSync(outputPath, clean);
  console.log(
    `[capture] ${path.basename(outputPath)}: ${(clean.length / 1024).toFixed(1)} KB (${outWidth || 'raw'}x${outHeight || 'raw'})`
  );
}

function runFfmpeg(ffmpegBin, args, label) {
  const res = spawnSync(ffmpegBin, args, {
    encoding: 'utf8',
    timeout: 180000,
  });
  if (res.status !== 0) {
    throw new Error(
      `ffmpeg (${label}) failed with exit ${res.status}:\n${res.stderr || res.stdout}`
    );
  }
  return res;
}

/**
 * Transcodes raw Playwright recorded video into a clean, metadata-stripped VP9 .webm
 * meeting the target size budget.
 */
function transcodeWebm({
  ffmpegBin,
  inputPath,
  outputPath,
  width,
  height,
  trimStartSec,
  durationSec,
  fps = 20,
  maxBytes = null,
  crfLadder = [34, 38, 42, 46, 50],
}) {
  ensureDir(path.dirname(outputPath));
  const safeStart = Math.max(0, Number(trimStartSec.toFixed(2)));
  const safeDur = Math.max(1.5, Number(durationSec.toFixed(2)));

  let finalSize = 0;
  for (let i = 0; i < crfLadder.length; i += 1) {
    const crf = crfLadder[i];
    const targetFps = i >= 3 ? Math.max(12, fps - 4) : fps;
    const args = [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-ss',
      String(safeStart),
      '-i',
      inputPath,
      '-t',
      String(safeDur),
      '-vf',
      `scale=${width}:${height}:flags=lanczos`,
      '-r',
      String(targetFps),
      '-c:v',
      'libvpx-vp9',
      '-pix_fmt',
      'yuv420p',
      '-crf',
      String(crf),
      '-b:v',
      '0',
      '-deadline',
      'good',
      '-cpu-used',
      '2',
      '-row-mt',
      '1',
      '-an',
      '-map_metadata',
      '-1',
      '-fflags',
      '+bitexact',
      outputPath,
    ];
    runFfmpeg(ffmpegBin, args, `${path.basename(outputPath)} crf=${crf}`);
    finalSize = fs.statSync(outputPath).size;
    if (!maxBytes || finalSize < maxBytes) {
      break;
    }
  }
  return finalSize;
}

/**
 * Generates an optimized palette-quantized animated GIF (<= HERO_GIF_MAX_BYTES)
 * from the hero .webm using full ffmpeg palettegen/paletteuse when present, or
 * Playwright ffmpeg PNG frame extraction + Python Pillow global MEDIANCUT palette
 * + Floyd-Steinberg dithering with zero metadata comments.
 */
function buildOptimizedHeroGif({
  ffmpegBin,
  fullFfmpegBin,
  webmPath,
  gifPath,
  tmpDir,
}) {
  ensureDir(path.dirname(gifPath));

  const presets = [
    { width: 800, height: 450, fps: 10, colors: 127 },
    { width: 720, height: 405, fps: 9, colors: 111 },
    { width: 640, height: 360, fps: 8, colors: 95 },
    { width: 560, height: 315, fps: 7, colors: 79 },
  ];

  for (const preset of presets) {
    if (fullFfmpegBin) {
      const palettePath = path.join(tmpDir, `palette-${preset.width}.png`);
      runFfmpeg(
        fullFfmpegBin,
        [
          '-y',
          '-hide_banner',
          '-loglevel',
          'error',
          '-i',
          webmPath,
          '-vf',
          `fps=${preset.fps},scale=${preset.width}:${preset.height}:flags=lanczos,palettegen=max_colors=${preset.colors}:stats_mode=diff`,
          '-map_metadata',
          '-1',
          palettePath,
        ],
        'gif-palettegen'
      );
      runFfmpeg(
        fullFfmpegBin,
        [
          '-y',
          '-hide_banner',
          '-loglevel',
          'error',
          '-i',
          webmPath,
          '-i',
          palettePath,
          '-lavfi',
          `fps=${preset.fps},scale=${preset.width}:${preset.height}:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle`,
          '-loop',
          '0',
          '-map_metadata',
          '-1',
          gifPath,
        ],
        'gif-paletteuse'
      );
    } else {
      const frameDir = path.join(tmpDir, `gif-frames-${preset.width}`);
      fs.rmSync(frameDir, { recursive: true, force: true });
      ensureDir(frameDir);

      runFfmpeg(
        ffmpegBin,
        [
          '-y',
          '-hide_banner',
          '-loglevel',
          'error',
          '-i',
          webmPath,
          '-vf',
          `scale=${preset.width}:${preset.height}:flags=lanczos`,
          '-r',
          String(preset.fps),
          '-map_metadata',
          '-1',
          path.join(frameDir, 'frame_%04d.png'),
        ],
        'gif-extract-frames'
      );

      const pyScript = `
import glob, os, sys
import numpy as np
from PIL import Image

frame_dir, out_gif, fps_str, colors_str = sys.argv[1:5]
fps = float(fps_str)
colors = min(255, int(colors_str))
paths = sorted(glob.glob(os.path.join(frame_dir, "frame_*.png")))
if not paths:
    raise SystemExit("No frames extracted for hero GIF")

frames_rgb = [Image.open(p).convert("RGB") for p in paths]
w, h = frames_rgb[0].size

# Build a global palette from evenly sampled frames (equivalent to palettegen)
sample_step = max(1, len(frames_rgb) // 16)
samples = frames_rgb[::sample_step][:16]
cols = 4
rows = (len(samples) + cols - 1) // cols
tile_w, tile_h = w // 2, h // 2
sheet = Image.new("RGB", (cols * tile_w, rows * tile_h))
for idx, im in enumerate(samples):
    r, c = divmod(idx, cols)
    sheet.paste(im.resize((tile_w, tile_h), Image.Resampling.BILINEAR), (c * tile_w, r * tile_h))

palette_master = sheet.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
raw_palette = palette_master.getpalette() or []
# Reserve index 255 as transparency key for delta-frame compression
full_palette = (raw_palette + [0] * (768 - len(raw_palette)))[:768]
transparent_idx = 255

quantized_arrays = [
    np.array(im.quantize(palette=palette_master, dither=Image.Dither.NONE), dtype=np.uint8)
    for im in frames_rgb
]

# Delta-encode subsequent frames: unchanged pixels become transparent_idx (disposal=1 keeps canvas)
delta_frames = []
prev_arr = None
for i, arr in enumerate(quantized_arrays):
    if prev_arr is None:
        out_arr = arr
    else:
        out_arr = np.where(arr == prev_arr, transparent_idx, arr).astype(np.uint8)
    prev_arr = arr
    im_p = Image.fromarray(out_arr, mode="P")
    im_p.putpalette(full_palette)
    delta_frames.append(im_p)

duration_ms = max(50, int(round(1000.0 / fps)))
delta_frames[0].save(
    out_gif,
    save_all=True,
    append_images=delta_frames[1:],
    optimize=True,
    loop=0,
    duration=duration_ms,
    disposal=1,
    transparency=transparent_idx,
)
`;
      const pyRes = spawnSync(
        'python3',
        ['-c', pyScript, frameDir, gifPath, String(preset.fps), String(preset.colors)],
        { encoding: 'utf8', timeout: 180000 }
      );
      if (pyRes.status !== 0) {
        throw new Error(`Pillow GIF builder failed: ${pyRes.stderr || pyRes.stdout}`);
      }
    }

    const size = fs.statSync(gifPath).size;
    if (size <= HERO_GIF_MAX_BYTES) {
      return { size, ...preset };
    }
  }

  const finalSize = fs.statSync(gifPath).size;
  throw new Error(
    `Hero GIF exceeded ${HERO_GIF_MAX_BYTES} bytes after all presets (${finalSize} bytes)`
  );
}

async function waitForCockpitSettled(page) {
  await page.waitForFunction(
    () => document.documentElement.getAttribute('data-surface') === 'cockpit',
    null,
    { timeout: 15000 }
  );
  await page.locator('canvas').first().waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(900);
}

/**
 * Locates the exact screen coordinates of a named 3D peak using the live 2D HUD
 * label rects first (fast, exact on any docked viewport), falling back to a
 * hud-reticle mouse sweep if needed.
 */
async function findPeakScreenPoint(page, repoId, xRange = [0.14, 0.45], yRange = [0.28, 0.62]) {
  const box = await page.locator('[data-testid="holo-hud-canvas"]').boundingBox();
  if (!box) throw new Error('Canvas boundingBox unavailable when probing 3D peak');

  const direct = await page.evaluate((id) => {
    const hud = document.querySelector('[data-testid="holo-hud-canvas"]');
    const rect = hud?.getBoundingClientRect();
    const lr = (hud?.__holoLabelRects || []).find((x) => x.repoId === id);
    if (!rect || !lr) return null;
    return { x: rect.left + lr.x + lr.w * 0.5, y: rect.top + lr.y + lr.h * 0.5 };
  }, repoId);
  if (direct) {
    return { ...direct, box };
  }

  const needle = repoId.toLowerCase();
  const cols = 9;
  const rows = 8;
  for (let r = 0; r <= rows; r += 1) {
    const yf = yRange[0] + ((yRange[1] - yRange[0]) * r) / rows;
    for (let c = 0; c <= cols; c += 1) {
      const xf = xRange[0] + ((xRange[1] - xRange[0]) * c) / cols;
      const px = box.x + box.width * xf;
      const py = box.y + box.height * yf;
      await page.mouse.move(px, py);
      await page.waitForTimeout(35);
      const hit = await page.evaluate((target) => {
        const el = document.querySelector('[data-testid="hud-reticle"]');
        if (!el) return false;
        return el.textContent?.toLowerCase().includes(target) ?? false;
      }, needle);
      if (hit) {
        return { x: px, y: py, box };
      }
    }
  }
  throw new Error(`Unable to locate 3D peak "${repoId}" on canvas via hud-reticle probe`);
}

async function smoothOrbitCanvas(page, dxTotal, dyTotal, steps = 18, stepMs = 45) {
  const box = await page.locator('canvas').first().boundingBox();
  if (!box) return;
  const startX = box.x + box.width * 0.52;
  const startY = box.y + box.height * 0.48;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    // Ease in-out curve for smooth camera motion
    const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    await page.mouse.move(startX + dxTotal * ease, startY + dyTotal * ease);
    await page.waitForTimeout(stepMs);
  }
  await page.mouse.up();
}

/**
 * Helper to intercept /media/* from freshly captured frontend/public/media/*
 * so feat-07 (Landing -> Builder -> Guide) renders live thumbnails before npm run build.
 */
async function attachLocalMediaRoute(page) {
  await page.route('**/media/**', async (route) => {
    const reqUrl = new URL(route.request().url());
    const fileName = path.basename(reqUrl.pathname);
    const localFile = path.join(PUBLIC_MEDIA_DIR, fileName);
    if (fs.existsSync(localFile)) {
      const ext = path.extname(fileName).toLowerCase();
      const contentType =
        ext === '.png'
          ? 'image/png'
          : ext === '.webm'
            ? 'video/webm'
            : ext === '.gif'
              ? 'image/gif'
              : 'application/octet-stream';
      await route.fulfill({
        status: 200,
        contentType,
        body: fs.readFileSync(localFile),
      });
      return;
    }
    await route.continue();
  });
}

async function recordScenario({
  browser,
  ffmpegBin,
  tmpDir,
  name,
  viewport,
  outWidth,
  outHeight,
  webmPath,
  posterPath,
  maxBytes,
  fps = 20,
  crfLadder = [34, 38, 42, 46, 50],
  interceptLocalMedia = false,
  runAction,
}) {
  const recDir = path.join(tmpDir, `rec-${name}`);
  ensureDir(recDir);

  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    permissions: ['clipboard-read', 'clipboard-write'],
    recordVideo: {
      dir: recDir,
      size: viewport,
    },
  });

  const page = await context.newPage();
  const video = page.video();
  const recordStartedAt = Date.now();

  if (interceptLocalMedia) {
    await attachLocalMediaRoute(page);
  }

  let trimStartSec = 0;
  let durationSec = 4.5;
  let posterBuffer = null;

  try {
    const timing = await runAction(page, {
      markStart: () => {
        trimStartSec = Math.max(0, (Date.now() - recordStartedAt) / 1000);
      },
      capturePoster: async () => {
        posterBuffer = await page.screenshot({ type: 'png' });
      },
    });
    const endSec = (Date.now() - recordStartedAt) / 1000;
    durationSec = timing?.durationSec || Math.max(2.0, endSec - trimStartSec);
    if (!posterBuffer) {
      posterBuffer = await page.screenshot({ type: 'png' });
    }
  } finally {
    await page.close();
    const rawVideoPath = await video.path();
    await context.close();

    writeCleanPng(posterPath, posterBuffer);
    const webmBytes = transcodeWebm({
      ffmpegBin,
      inputPath: rawVideoPath,
      outputPath: webmPath,
      width: outWidth,
      height: outHeight,
      trimStartSec,
      durationSec,
      fps,
      maxBytes,
      crfLadder,
    });

    console.log(
      `[capture] ${name}: webm=${(webmBytes / 1024).toFixed(1)} KB (${outWidth}x${outHeight}, ${durationSec.toFixed(1)}s), poster=${(fs.statSync(posterPath).size / 1024).toFixed(1)} KB`
    );
  }
}

/**
 * Captures a real high-res 3D Trace Theatre + Links canvas frame and composites a
 * crisp 1200x630 branded OpenGraph card via headless Chromium.
 */
async function captureSocialPreviewCard(browser, baseUrl) {
  const ctx3d = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page3d = await ctx3d.newPage();
  let stagePngB64 = '';

  try {
    await page3d.goto(`${baseUrl}/?obs=1&links=1&trace=1&speed=1`, { waitUntil: 'load' });
    await waitForCockpitSettled(page3d);
    await smoothOrbitCanvas(page3d, 95, -22, 12, 35);
    await page3d.waitForTimeout(550);
    // Capture the pure WebGL2 3D stage canvas so no bottom Trace Deck text bleeds under the card footer
    const stagePng = await page3d.locator('canvas').first().screenshot({ type: 'png' });
    stagePngB64 = stagePng.toString('base64');
  } finally {
    await ctx3d.close();
  }

  const ctxCard = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  const cardPage = await ctxCard.newPage();
  try {
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1200px;
    height: 630px;
    overflow: hidden;
    background: #070b14;
    font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #f3f7ff;
  }
  .card {
    position: relative;
    width: 1200px;
    height: 630px;
    overflow: hidden;
  }
  .bg-3d {
    position: absolute;
    inset: 0;
    width: 1200px;
    height: 630px;
    object-fit: cover;
    object-position: center 45%;
    filter: saturate(1.16) contrast(1.06) brightness(0.92);
  }
  .scrim-left {
    position: absolute;
    inset: 0;
    background:
      linear-gradient(96deg, rgba(6, 10, 19, 0.94) 0%, rgba(6, 10, 19, 0.80) 42%, rgba(6, 10, 19, 0.28) 72%, rgba(6, 10, 19, 0.14) 100%),
      linear-gradient(180deg, rgba(6, 10, 19, 0.35) 0%, rgba(6, 10, 19, 0.0) 35%, rgba(6, 10, 19, 0.72) 100%);
  }
  .frame-border {
    position: absolute;
    inset: 22px;
    border: 1px solid rgba(56, 189, 248, 0.28);
    border-radius: 16px;
    pointer-events: none;
  }
  .content {
    position: relative;
    z-index: 2;
    height: 100%;
    padding: 56px 64px 52px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .kicker-row {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #38bdf8;
    box-shadow: 0 0 16px #38bdf8;
  }
  .kicker {
    font-size: 14px;
    font-weight: 700;
    letter-spacing: 0.18em;
    text-transform: uppercase;
    color: #7dd3fc;
  }
  .hero-block {
    max-width: 630px;
  }
  h1 {
    font-size: 74px;
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.02;
    color: #ffffff;
    margin-bottom: 18px;
    text-shadow: 0 4px 28px rgba(0, 0, 0, 0.55);
  }
  h1 span {
    background: linear-gradient(90deg, #38bdf8 0%, #34d399 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }
  .tagline {
    font-size: 25px;
    line-height: 1.38;
    color: #d7e3f4;
    font-weight: 450;
    margin-bottom: 26px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .chip {
    padding: 8px 14px;
    border-radius: 999px;
    background: rgba(12, 22, 38, 0.82);
    border: 1px solid rgba(125, 211, 252, 0.34);
    font-size: 14px;
    font-weight: 600;
    color: #e0f2fe;
    letter-spacing: 0.01em;
  }
  .chip.accent {
    border-color: rgba(229, 72, 77, 0.55);
    color: #fecdd3;
  }
  .footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-top: 1px solid rgba(148, 163, 184, 0.24);
    padding-top: 20px;
  }
  .repo-url {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 19px;
    font-weight: 600;
    color: #93c5fd;
    letter-spacing: 0.01em;
  }
  .meta-right {
    font-size: 15px;
    color: #cbd5e1;
    font-weight: 500;
  }
</style>
</head>
<body>
  <div class="card">
    <img class="bg-3d" src="data:image/png;base64,${stagePngB64}" alt="" />
    <div class="scrim-left"></div>
    <div class="frame-border"></div>
    <div class="content">
      <div class="kicker-row">
        <span class="dot"></span>
        <span class="kicker">Open-Source Multi-Repo Command Topography</span>
      </div>
      <div class="hero-block">
        <h1>Holo<span>Topo</span></h1>
        <p class="tagline">3D WebGL2 holographic terrain, 3-Tier Soft Unfold Trace Theatre, and 3-tier safety for multi-repo software factories.</p>
        <div class="chips">
          <span class="chip">Zero-Pip Python 3 Stdlib</span>
          <span class="chip">4 Factory Zones + 5 Links + 6 Trace</span>
          <span class="chip accent">3 AM HTTP 423 Lock</span>
          <span class="chip">À La Carte Builder</span>
        </div>
      </div>
      <div class="footer">
        <div class="repo-url">github.com/steppe-integrations/holotopo</div>
        <div class="meta-right">Steppe Integrations · Apache 2.0 License</div>
      </div>
    </div>
  </div>
</body>
</html>`;
    await cardPage.setContent(html, { waitUntil: 'load' });
    await cardPage.waitForTimeout(200);
    const ogPng = await cardPage.screenshot({ type: 'png' });
    writeCleanPng(DOCS_OG_PATH, ogPng);
    // Losslessly optimize PNG deflate stream (smaller file + clean chunk layout)
    const optRes = spawnSync(
      'python3',
      [
        '-c',
        'import sys; from PIL import Image; p=sys.argv[1]; im=Image.open(p).convert("RGB"); im.save(p, format="PNG", optimize=True, compress_level=9)',
        DOCS_OG_PATH,
      ],
      { encoding: 'utf8', timeout: 30000 }
    );
    if (optRes.status !== 0) {
      throw new Error(`PNG optimize failed: ${optRes.stderr || optRes.stdout}`);
    }
    const cleanOg = stripPngTextChunks(fs.readFileSync(DOCS_OG_PATH));
    fs.writeFileSync(DOCS_OG_PATH, cleanOg);
    fs.writeFileSync(PUBLIC_OG_PATH, cleanOg);
    console.log(
      `[capture] social-preview-1200x630.png: ${(fs.statSync(PUBLIC_OG_PATH).size / 1024).toFixed(1)} KB`
    );
  } finally {
    await ctxCard.close();
  }
}

async function captureVerifyScreenshots(browser, baseUrl, verifyDir) {
  ensureDir(verifyDir);
  const targets = [
    {
      file: 'verify-landing.png',
      url: `${baseUrl}/`,
      viewport: { width: 1440, height: 900 },
      prep: async (page) => {
        await page.waitForTimeout(600);
      },
    },
    {
      file: 'verify-builder.png',
      url: `${baseUrl}/#/builder`,
      viewport: { width: 1440, height: 900 },
      prep: async (page) => {
        await page.waitForTimeout(600);
      },
    },
    {
      file: 'verify-cockpit-drape1.png',
      url: `${baseUrl}/#/demo`,
      viewport: { width: 1440, height: 900 },
      prep: async (page) => {
        await waitForCockpitSettled(page);
        await page.keyboard.press('1');
        await page.waitForTimeout(600);
      },
    },
    {
      file: 'verify-cockpit-drape3-zones.png',
      url: `${baseUrl}/#/demo`,
      viewport: { width: 1440, height: 900 },
      prep: async (page) => {
        await waitForCockpitSettled(page);
        await page.keyboard.press('3');
        await page.waitForTimeout(600);
      },
    },
    {
      file: 'verify-cockpit-multilens.png',
      url: `${baseUrl}/#/demo`,
      viewport: { width: 1440, height: 900 },
      prep: async (page) => {
        await waitForCockpitSettled(page);
        await page.locator('[data-testid="river-lens-crew"]').click();
        await page.locator('[data-testid="river-lens-zones"]').click();
        await page.locator('[data-testid="repo-card-acme-qa-gate"]').click();
        await page.waitForSelector('[data-testid="pulse-spotlight-pill"]', { state: 'visible' });
        await page.waitForTimeout(600);
      },
    },
    {
      file: 'verify-cockpit-trace-theatre.png',
      url: `${baseUrl}/#/demo`,
      viewport: { width: 1440, height: 900 },
      prep: async (page) => {
        await waitForCockpitSettled(page);
        await page.keyboard.press('5');
        await page.waitForTimeout(300);
        await page.keyboard.press('6');
        await page.waitForTimeout(900);
      },
    },
    {
      file: 'verify-obs-mode.png',
      url: `${baseUrl}/#/demo?obs=1&trace=1&speed=2`,
      viewport: { width: 1280, height: 720 },
      prep: async (page) => {
        await waitForCockpitSettled(page);
        await page.waitForTimeout(700);
      },
    },
  ];

  for (const t of targets) {
    const ctx = await browser.newContext({ viewport: t.viewport, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await attachLocalMediaRoute(page);
    try {
      await page.goto(t.url, { waitUntil: 'load', timeout: 25000 });
      await page.waitForFunction(
        () =>
          Array.from(document.querySelectorAll('img')).every(
            (img) => img.complete && img.naturalWidth > 0
          ),
        null,
        { timeout: 15000 }
      );
      await t.prep(page);
      const buf = await page.screenshot({ type: 'png' });
      writeCleanPng(path.join(verifyDir, t.file), buf);
      console.log(`[verify] saved ${path.join(verifyDir, t.file)}`);
    } finally {
      await ctx.close();
    }
  }

  if (fs.existsSync(PUBLIC_OG_PATH)) {
    fs.copyFileSync(PUBLIC_OG_PATH, path.join(verifyDir, 'social-preview-1200x630.png'));
    console.log(`[verify] copied ${path.join(verifyDir, 'social-preview-1200x630.png')}`);
  }
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  const shouldRun = (id) => !opts.only || opts.only.has(id);

  ensureDir(PUBLIC_MEDIA_DIR);
  ensureDir(DOCS_MEDIA_DIR);

  const ffmpegBin = findFfmpegExecutable();
  const fullFfmpegBin = findFullFfmpegExecutable();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'holotopo-media-'));

  console.log(`[capture] Using ffmpeg: ${ffmpegBin} (full gif ffmpeg: ${fullFfmpegBin || 'pillow-fallback'})`);

  const preview = await startVitePreview();
  const browser = await launchChromium();

  try {
    // 1. feat-01-core-topography: 3D terrain orbit + Drapes 1->2->3->4
    if (shouldRun('feat-01')) {
      await recordScenario({
        browser,
        ffmpegBin,
        tmpDir,
        name: 'feat-01-core-topography',
        viewport: { width: 1280, height: 720 },
        outWidth: 800,
        outHeight: 450,
        webmPath: path.join(PUBLIC_MEDIA_DIR, 'feat-01-core-topography.webm'),
        posterPath: path.join(PUBLIC_MEDIA_DIR, 'feat-01-core-topography.png'),
        maxBytes: FEATURE_MAX_BYTES,
        fps: 18,
        runAction: async (page, { markStart, capturePoster }) => {
          await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
          await waitForCockpitSettled(page);
          await page.keyboard.press('1');
          await page.waitForTimeout(300);

          markStart();
          await smoothOrbitCanvas(page, 130, -18, 16, 40);
          await capturePoster();
          await page.keyboard.press('2');
          await page.waitForTimeout(950);
          await page.keyboard.press('3');
          await page.waitForTimeout(950);
          await page.keyboard.press('4');
          await page.waitForTimeout(1050);
          await smoothOrbitCanvas(page, -95, 12, 12, 35);
          return { durationSec: 4.8 };
        },
      });
    }

    // 2. feat-02-similarity-links: Drape 4 + Key 5 Links + rnd-telemetry-v2 (78% copy-fork of acme-telemetry-bus) in docked Microscope
    if (shouldRun('feat-02')) {
      await recordScenario({
        browser,
        ffmpegBin,
        tmpDir,
        name: 'feat-02-similarity-links',
        viewport: { width: 1280, height: 720 },
        outWidth: 800,
        outHeight: 450,
        webmPath: path.join(PUBLIC_MEDIA_DIR, 'feat-02-similarity-links.webm'),
        posterPath: path.join(PUBLIC_MEDIA_DIR, 'feat-02-similarity-links.png'),
        maxBytes: FEATURE_MAX_BYTES,
        fps: 18,
        runAction: async (page, { markStart, capturePoster }) => {
          await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
          await waitForCockpitSettled(page);
          await page.keyboard.press('4');
          await page.waitForTimeout(350);

          markStart();
          await page.waitForTimeout(450);
          await page.keyboard.press('5');
          await page.waitForTimeout(850);

          // Switch to Build-Up tab -> click rnd-telemetry-v2 (78% copy-fork of acme-telemetry-bus) -> Golden Arcs + Microscope + Spotlight
          await page.locator('[data-testid="radar-tab-buildup"]').click();
          const forkCard = page.locator('[data-testid="radar-buildup-list"] [data-testid="repo-card-rnd-telemetry-v2"]');
          if ((await forkCard.count()) > 0 && (await forkCard.isVisible())) {
            await forkCard.click();
            await page.waitForSelector('[data-testid="back-to-radar-btn"]', { state: 'visible', timeout: 5000 });
            await page.waitForTimeout(650);
          }
          await smoothOrbitCanvas(page, -95, -12, 14, 40);
          await capturePoster();
          await page.waitForTimeout(850);
          return { durationSec: 4.6 };
        },
      });
    }

    // 3. feat-03-trace-theatre: Key 6 Trace Theatre -> Right Trace Playlist + Bottom Origin->Destination TraceDeck + comet replay
    if (shouldRun('feat-03')) {
      await recordScenario({
        browser,
        ffmpegBin,
        tmpDir,
        name: 'feat-03-trace-theatre',
        viewport: { width: 1280, height: 720 },
        outWidth: 800,
        outHeight: 450,
        webmPath: path.join(PUBLIC_MEDIA_DIR, 'feat-03-trace-theatre.webm'),
        posterPath: path.join(PUBLIC_MEDIA_DIR, 'feat-03-trace-theatre.png'),
        maxBytes: FEATURE_MAX_BYTES,
        fps: 18,
        runAction: async (page, { markStart, capturePoster }) => {
          await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
          await waitForCockpitSettled(page);

          markStart();
          await page.waitForTimeout(550);
          await page.locator('[data-testid="toggle-trace-btn"]').click();
          await page.waitForSelector('[data-testid="trace-deck"]', { state: 'visible', timeout: 5000 });
          await page.waitForSelector('[data-testid="trace-playlist"]', { state: 'visible', timeout: 5000 });
          await page.waitForTimeout(1050);
          await capturePoster();
          await page.locator('[data-testid="trace-next-btn"]').click();
          await page.waitForTimeout(950);
          await page.locator('[data-testid="trace-next-btn"]').click();
          await page.waitForTimeout(950);
          await smoothOrbitCanvas(page, 70, -10, 10, 38);
          return { durationSec: 4.8 };
        },
      });
    }

    // 4. feat-04-safety-quarantine: TopBar DRIFT alerts -> rnd-drift-probe Code tab (Guardrails + Quarantine + Verdict) + 3 AM lock toggle
    if (shouldRun('feat-04')) {
      await recordScenario({
        browser,
        ffmpegBin,
        tmpDir,
        name: 'feat-04-safety-quarantine',
        viewport: { width: 1280, height: 720 },
        outWidth: 800,
        outHeight: 450,
        webmPath: path.join(PUBLIC_MEDIA_DIR, 'feat-04-safety-quarantine.webm'),
        posterPath: path.join(PUBLIC_MEDIA_DIR, 'feat-04-safety-quarantine.png'),
        maxBytes: FEATURE_MAX_BYTES,
        fps: 18,
        runAction: async (page, { markStart, capturePoster }) => {
          await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
          await waitForCockpitSettled(page);

          // Open DRIFT alerts -> focus rnd-drift-probe -> switch Microscope to Code tab (Guardrails, Quarantine & Verdict)
          await page.locator('[data-testid="topbar-alerts-btn"]').click();
          await page.waitForSelector('[data-testid="repo-card-rnd-drift-probe"]', { state: 'visible', timeout: 5000 });
          await page.locator('[data-testid="repo-card-rnd-drift-probe"]').click();
          await page.waitForSelector('[data-testid="plot-tab-code"]', { state: 'visible', timeout: 5000 });
          await page.locator('[data-testid="plot-tab-code"]').click();
          await page.waitForSelector('[data-testid="plot-code-panel"]', { state: 'visible', timeout: 5000 });
          await page.waitForTimeout(550);

          markStart();
          await page.waitForTimeout(550);
          const threeAmBtn = page.locator('[data-testid="mode-toggle"]');
          if ((await threeAmBtn.count()) > 0) {
            await threeAmBtn.click();
            await page.waitForTimeout(1450);
            await capturePoster();
            await page.waitForTimeout(950);
            await threeAmBtn.click();
            await page.waitForTimeout(1000);
          } else {
            await capturePoster();
            await page.waitForTimeout(2800);
          }
          return { durationSec: 4.5 };
        },
      });
    }

    // 5. feat-05-crew-flow: Dot-Toggle Fleet River (Pulse + Crew) + Symmetric Crew/Flow Radar + Day 06 hover beacon
    if (shouldRun('feat-05')) {
      await recordScenario({
        browser,
        ffmpegBin,
        tmpDir,
        name: 'feat-05-crew-flow',
        viewport: { width: 1280, height: 720 },
        outWidth: 800,
        outHeight: 450,
        webmPath: path.join(PUBLIC_MEDIA_DIR, 'feat-05-crew-flow.webm'),
        posterPath: path.join(PUBLIC_MEDIA_DIR, 'feat-05-crew-flow.png'),
        maxBytes: FEATURE_MAX_BYTES,
        fps: 18,
        runAction: async (page, { markStart, capturePoster }) => {
          await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
          await waitForCockpitSettled(page);

          markStart();
          await page.waitForTimeout(350);

          // Overlay Crew multi-line curves onto Fleet River (Crew tab is already open on Right Rail!)
          await page.locator('[data-testid="river-lens-crew"]').click();
          await page.waitForSelector('[data-testid="pilot-watchlist"]', { state: 'visible', timeout: 5000 });
          await page.waitForTimeout(650);

          // Hover integrated D06 tick to illuminate the 3D cyan hover beacon on rnd-drift-probe
          await page.locator('[data-testid="day-btn-6"]').hover();
          await page.waitForTimeout(950);
          await capturePoster();
          await page.locator('[data-testid="radar-tab-flow"]').click();
          await smoothOrbitCanvas(page, 95, -14, 14, 42);
          await page.waitForTimeout(950);
          return { durationSec: 4.6 };
        },
      });
    }

    // 6. feat-06-broadcast-obs: ?obs=1 pure chrome-stripped 16:9 full-bleed topography
    if (shouldRun('feat-06')) {
      await recordScenario({
        browser,
        ffmpegBin,
        tmpDir,
        name: 'feat-06-broadcast-obs',
        viewport: { width: 1280, height: 720 },
        outWidth: 800,
        outHeight: 450,
        webmPath: path.join(PUBLIC_MEDIA_DIR, 'feat-06-broadcast-obs.webm'),
        posterPath: path.join(PUBLIC_MEDIA_DIR, 'feat-06-broadcast-obs.png'),
        maxBytes: FEATURE_MAX_BYTES,
        fps: 20,
        runAction: async (page, { markStart, capturePoster }) => {
          await page.goto(`${preview.url}/#/demo?obs=1&links=1`, { waitUntil: 'networkidle' });
          await waitForCockpitSettled(page);

          markStart();
          await smoothOrbitCanvas(page, 115, -16, 18, 45);
          await capturePoster();
          await page.waitForTimeout(1800);
          await smoothOrbitCanvas(page, -80, 10, 14, 42);
          await page.waitForTimeout(900);
          return { durationSec: 4.8 };
        },
      });
    }

    // 8. Cohesive v3.0 2-Column Cockpit Hero showcase loop (~10s, 960x540 crisp) + README GIF (<= 4 MB) + posters
    if (shouldRun('hero')) {
      const heroWebmPath = path.join(PUBLIC_MEDIA_DIR, 'holotopo-hero.webm');
      const heroPosterPublic = path.join(PUBLIC_MEDIA_DIR, 'holotopo-hero-poster.png');
      const heroPosterDocs = path.join(DOCS_MEDIA_DIR, 'holotopo-hero-poster.png');
      const heroGifDocs = path.join(DOCS_MEDIA_DIR, 'holotopo-hero.gif');

      await recordScenario({
        browser,
        ffmpegBin,
        tmpDir,
        name: 'holotopo-hero',
        viewport: { width: 1440, height: 810 },
        outWidth: 960,
        outHeight: 540,
        webmPath: heroWebmPath,
        posterPath: heroPosterPublic,
        maxBytes: 1800 * 1024,
        fps: 20,
        crfLadder: [30, 34, 38, 42],
        runAction: async (page, { markStart, capturePoster }) => {
          await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
          await waitForCockpitSettled(page);
          await page.keyboard.press('1');
          await page.waitForTimeout(350);

          const hit = await findPeakScreenPoint(page, 'acme-qa-gate');
          await page.mouse.move(16, hit.box.y + hit.box.height * 0.85);
          await page.waitForTimeout(450);

          markStart();
          // Beat 1 (~2.5s): Dead-calm serene v3.1 obsidian cockpit (1 Weariness + Crew Radar + dot-toggle Fleet River + D01..D14)
          await page.waitForTimeout(900);
          await capturePoster();
          await page.waitForTimeout(1600);

          // Beat 2 (~1.8s): Multi-toggle Crew + Zones/R&D splines + 2 Build-Up + Δ historical ghost delta
          await page.locator('[data-testid="river-lens-crew"]').click();
          await page.locator('[data-testid="river-lens-zones"]').click();
          await page.locator('[data-testid="toggle-ghost-delta-btn"]').click();
          await page.keyboard.press('2');
          await page.waitForTimeout(1800);

          // Beat 3 (~2.2s): Return to 1 Weariness & click acme-qa-gate -> radiating Golden Selection Arcs + Live Microscope + Spotlight
          await page.locator('[data-testid="toggle-ghost-delta-btn"]').click();
          await page.keyboard.press('1');
          await page.waitForTimeout(250);
          await page.mouse.move(hit.x, hit.y, { steps: 10 });
          await page.mouse.click(hit.x, hit.y);
          await page.waitForSelector('[data-testid="back-to-radar-btn"]', { state: 'visible', timeout: 5000 });
          await page.mouse.move(16, hit.box.y + hit.box.height * 0.85);
          await page.waitForTimeout(1950);

          // Beat 4 (~1.8s): Switch to 4 Similarity + 5 Links showing 6 communities & glowing golden FORK 78% bridge
          await page.keyboard.press('4');
          await page.keyboard.press('5');
          await page.waitForTimeout(1800);

          // Beat 5 (~1.8s): Turn off Links, return to Overview Radar, solo Pulse, 1 Weariness & glide back cleanly
          await page.keyboard.press('5');
          await page.keyboard.press('1');
          await page.locator('[data-testid="crumb-overview-btn"]').click();
          await page.locator('[data-testid="river-lens-pulse"]').dblclick();
          await page.keyboard.press('0');
          await page.waitForTimeout(1800);

          return { durationSec: 10.2 };
        },
      });

      fs.copyFileSync(heroPosterPublic, heroPosterDocs);
      const gifInfo = buildOptimizedHeroGif({
        ffmpegBin,
        fullFfmpegBin,
        webmPath: heroWebmPath,
        gifPath: heroGifDocs,
        tmpDir,
      });
      console.log(
        `[capture] docs/media/holotopo-hero.gif: ${(gifInfo.size / (1024 * 1024)).toFixed(2)} MB (${gifInfo.width}x${gifInfo.height} @ ${gifInfo.fps}fps, ${gifInfo.colors} colors)`
      );
    }

    // 7. feat-07-self-tap-guide: Landing -> Builder Loadout Bay -> Guide checklist walkthrough
    // Captured AFTER hero + feat-01..06 so Landing & Builder show live media posters!
    if (shouldRun('feat-07')) {
      await recordScenario({
        browser,
        ffmpegBin,
        tmpDir,
        name: 'feat-07-self-tap-guide',
        viewport: { width: 1280, height: 720 },
        outWidth: 800,
        outHeight: 450,
        webmPath: path.join(PUBLIC_MEDIA_DIR, 'feat-07-self-tap-guide.webm'),
        posterPath: path.join(PUBLIC_MEDIA_DIR, 'feat-07-self-tap-guide.png'),
        maxBytes: FEATURE_MAX_BYTES,
        fps: 18,
        interceptLocalMedia: true,
        runAction: async (page, { markStart, capturePoster }) => {
          await page.goto(`${preview.url}/`, { waitUntil: 'networkidle' });
          await page.waitForTimeout(550);

          markStart();
          await page.waitForTimeout(850);

          // Navigate to Builder
          const builderNav = page.locator('[data-testid="cta-open-builder"]').first();
          if ((await builderNav.count()) > 0 && (await builderNav.isVisible())) {
            await builderNav.click();
          } else {
            await page.goto(`${preview.url}/#/builder`, { waitUntil: 'networkidle' });
          }
          await page.waitForTimeout(950);

          // Click persona preset on Builder to show live manifest/prompt update
          const obsPreset = page.locator('[data-testid="preset-agent-observability"]').first();
          if ((await obsPreset.count()) > 0 && (await obsPreset.isVisible())) {
            await obsPreset.click();
            await page.waitForTimeout(750);
          }
          await capturePoster();

          // Navigate to Guide and toggle a checklist item
          const guideNav = page.locator('header a, header button', { hasText: /^Guide$/i }).first();
          if ((await guideNav.count()) > 0 && (await guideNav.isVisible())) {
            await guideNav.click();
          } else {
            await page.goto(`${preview.url}/#/guide`, { waitUntil: 'networkidle' });
          }
          await page.waitForTimeout(800);
          const check = page.locator('input[type="checkbox"]').first();
          if ((await check.count()) > 0 && (await check.isVisible())) {
            await check.click();
            await page.waitForTimeout(750);
          }
          return { durationSec: 4.8 };
        },
      });
    }

    // 9. OpenGraph Social Preview Card (1200x630)
    if (shouldRun('og')) {
      await captureSocialPreviewCard(browser, preview.url);
    }

    // 10. story-01-spot-trouble: Docked 2-column factory floor -> click glowing red acme-qa-gate peak -> Plot Microscope + Spotlight curve
    if (shouldRun('story-01') || shouldRun('stories')) {
      await recordScenario({
        browser,
        ffmpegBin,
        tmpDir,
        name: 'story-01-spot-trouble',
        viewport: { width: 1440, height: 810 },
        outWidth: 860,
        outHeight: 484,
        webmPath: path.join(PUBLIC_MEDIA_DIR, 'story-01-spot-trouble.webm'),
        posterPath: path.join(PUBLIC_MEDIA_DIR, 'story-01-spot-trouble.png'),
        maxBytes: STORY_MAX_BYTES,
        fps: 20,
        crfLadder: [32, 36, 40, 44, 48],
        runAction: async (page, { markStart, capturePoster }) => {
          await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
          await waitForCockpitSettled(page);

          // Probe exact 3D summit coordinates for acme-qa-gate before recording starts
          const hit = await findPeakScreenPoint(page, 'acme-qa-gate');
          await page.mouse.move(16, hit.box.y + hit.box.height * 0.85);
          await page.waitForTimeout(400);

          markStart();
          // Hold 1.2s on calm docked 3D factory floor so viewer contrasts cool flat plains vs 3 glowing red peaks
          await page.waitForTimeout(1200);

          // Smoothly glide cursor onto the glowing red acme-qa-gate peak and click directly on the 3D summit
          await page.mouse.move(hit.x, hit.y, { steps: 10 });
          await page.waitForTimeout(180);
          await page.mouse.click(hit.x, hit.y);

          // Right Rail drills into Plot Microscope + white dashed Spotlight curve appears in Bottom River
          await page.waitForSelector('[data-testid="back-to-radar-btn"]', { state: 'visible', timeout: 5000 });
          await page.mouse.move(16, hit.box.y + hit.box.height * 0.85);
          await page.waitForTimeout(1250);
          await capturePoster();
          await page.waitForTimeout(1450);
          return { durationSec: 4.5 };
        },
      });
    }

    // 11. story-02-follow-motion: Glowing light arcs -> click 6 Trace -> Right Trace Playlist + Bottom Origin->Destination TraceDeck
    if (shouldRun('story-02') || shouldRun('stories')) {
      await recordScenario({
        browser,
        ffmpegBin,
        tmpDir,
        name: 'story-02-follow-motion',
        viewport: { width: 1440, height: 810 },
        outWidth: 860,
        outHeight: 484,
        webmPath: path.join(PUBLIC_MEDIA_DIR, 'story-02-follow-motion.webm'),
        posterPath: path.join(PUBLIC_MEDIA_DIR, 'story-02-follow-motion.png'),
        maxBytes: STORY_MAX_BYTES,
        fps: 20,
        crfLadder: [32, 36, 40, 44, 48],
        runAction: async (page, { markStart, capturePoster }) => {
          await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
          await waitForCockpitSettled(page);

          markStart();
          // Let viewer watch glowing light arcs & fading ghost filaments cross the meridian (~1.3s)
          await page.waitForTimeout(1300);

          // Click 6 Trace to open Right Trace Playlist + Bottom Origin->Destination TraceDeck
          await page.locator('[data-testid="toggle-trace-btn"]').click();
          await page.waitForSelector('[data-testid="trace-deck"]', { state: 'visible', timeout: 5000 });
          await page.waitForSelector('[data-testid="trace-playlist"]', { state: 'visible', timeout: 5000 });
          await page.waitForTimeout(1150);

          // Step one hop so the viewer watches the glowing comet arc jump between repos
          await page.locator('[data-testid="trace-next-btn"]').click();
          await page.waitForTimeout(1150);
          await capturePoster();
          await page.waitForTimeout(900);
          return { durationSec: 4.5 };
        },
      });
    }

    // 12. story-03-rewind-time: Always-open multi-line River -> hover Day 06 (3D cyan beacon on rnd-drift-probe) -> drag Day 14 -> Day 06 morph
    if (shouldRun('story-03') || shouldRun('stories')) {
      await recordScenario({
        browser,
        ffmpegBin,
        tmpDir,
        name: 'story-03-rewind-time',
        viewport: { width: 1440, height: 810 },
        outWidth: 860,
        outHeight: 484,
        webmPath: path.join(PUBLIC_MEDIA_DIR, 'story-03-rewind-time.webm'),
        posterPath: path.join(PUBLIC_MEDIA_DIR, 'story-03-rewind-time.png'),
        maxBytes: STORY_MAX_BYTES,
        fps: 20,
        crfLadder: [32, 36, 40, 44, 48],
        runAction: async (page, { markStart, capturePoster }) => {
          await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
          await waitForCockpitSettled(page);

          // Overlay OTel curve on the already-open Fleet River so span & fault spikes stand out clearly
          await page.waitForSelector('[data-testid="river-timeline-svg"]', { state: 'visible', timeout: 5000 });
          await page.locator('[data-testid="river-lens-otel"]').click();
          await page.waitForTimeout(350);

          const waveBox = await page.locator('[data-testid="river-timeline-svg"]').boundingBox();
          if (!waveBox) throw new Error('Pulse waveform SVG boundingBox missing');
          const day06X = waveBox.x + waveBox.width * (((5 + 0.38) / 14) * 0.86);
          const day14X = waveBox.x + waveBox.width * (((13 + 0.38) / 14) * 0.86);
          const midY = waveBox.y + waveBox.height * 0.5;

          markStart();
          await page.waitForTimeout(350);

          // Hover Day 06 spike (~1.25s) so the bright 3D vertical cyan beacon shoots up through rnd-drift-probe
          await page.mouse.move(day06X, midY, { steps: 8 });
          await page.waitForTimeout(1250);

          // Glide to Day 14 playhead, press down, and smoothly pointer-drag left from Day 14 -> Day 06
          await page.mouse.move(day14X, midY, { steps: 6 });
          await page.waitForTimeout(120);
          await page.mouse.down();
          const dragSteps = 20;
          for (let i = 1; i <= dragSteps; i += 1) {
            const t = i / dragSteps;
            const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
            const curX = day14X + (day06X - day14X) * ease;
            await page.mouse.move(curX, midY);
            await page.waitForTimeout(48);
          }
          await page.mouse.up();

          // Hold on morphed Day 06 landscape with REWOUND pill + 3D cyan beacon still illuminating rnd-drift-probe
          await page.waitForSelector('[data-testid="timeshift-anchor"]', { state: 'visible', timeout: 5000 });
          await page.waitForTimeout(1050);
          await capturePoster();
          await page.waitForTimeout(1150);
          return { durationSec: 5.0 };
        },
      });
    }

    // 13. Bespoke v3.2 Obsidian Field Manual high-res plates (7 visually distinct macro & tactical plates)
    if (shouldRun('plates')) {
      const DPR = 2;

      // 13a. plate-macro-plinth.png (1280x720): zoomed 2x-retina macro of acme-build-line showing all 5 miniatures
      {
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: DPR });
        const page = await ctx.newPage();
        try {
          await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
          await waitForCockpitSettled(page);

          // Select acme-build-line (5 BR red-capped crates, 4 dirty slabs, ↑1 coin, commit pins + gold monolith spires, Forge-Bot pylon + micro-bar)
          await page.locator('[data-testid="repo-card-acme-build-line"]').click();
          await page.waitForSelector('[data-testid="back-to-radar-btn"]', { state: 'visible', timeout: 5000 });
          await page.locator('[data-testid="rail-collapse-btn"]').click();
          await page.locator('[data-testid="river-collapse-btn"]').click();
          await page.waitForTimeout(350);

          // Trigger Close-Up (KeyF -> dist=3.8) and wheel in gently to minimum close-up dist=3.6
          await page.keyboard.press('f');
          await page.waitForTimeout(1050);
          const stageBox = await page.locator('[data-testid="holo-stage"]').boundingBox();
          await page.mouse.move(stageBox.x + stageBox.width * 0.5, stageBox.y + stageBox.height * 0.5);
          await page.mouse.wheel(0, -180);
          await page.mouse.move(2, 2);
          await page.waitForTimeout(900);

          // Measure acme-build-line nameplate so the 16:9 macro crop centers heroically on its summit & miniatures
          const labelPos = await page.evaluate(() => {
            const hud = document.querySelector('[data-testid="holo-hud-canvas"]');
            const box = hud.getBoundingClientRect();
            const lr = (hud.__holoLabelRects || []).find((r) => r.repoId === 'acme-build-line');
            return {
              stageLeft: box.left,
              stageTop: box.top,
              stageW: box.width,
              stageH: box.height,
              lr: lr || null,
            };
          });
          const cropW = 768;
          const cropH = 432; // exact 16:9 -> 1536x864 retina pixels resized to 1280x720
          const centerX = labelPos.lr
            ? labelPos.stageLeft + labelPos.lr.x + labelPos.lr.w * 0.52
            : labelPos.stageLeft + labelPos.stageW * 0.5;
          const centerY = labelPos.lr
            ? labelPos.stageTop + labelPos.lr.y + labelPos.lr.h + 108
            : labelPos.stageTop + labelPos.stageH * 0.5;
          const cropX = Math.max(labelPos.stageLeft + 10, Math.min(labelPos.stageLeft + labelPos.stageW - cropW - 10, centerX - cropW * 0.5));
          const cropY = Math.max(labelPos.stageTop + 56, Math.min(labelPos.stageTop + labelPos.stageH - cropH - 24, centerY - cropH * 0.5));

          const png = await page.screenshot({ type: 'png' });
          cropAndWritePng(png, path.join(PUBLIC_MEDIA_DIR, 'plate-macro-plinth.png'), {
            cropBox: { x: cropX * DPR, y: cropY * DPR, w: cropW * DPR, h: cropH * DPR },
            outWidth: 1280,
            outHeight: 720,
            tmpDir,
          });
        } finally {
          await ctx.close();
        }
      }

      // 13b–13e. The 4 Tactical Lens Plates (960x540 full-width 16:9 3D stage crops, zero UI bars, zero clipped side labels)
      {
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 896 }, deviceScaleFactor: DPR });
        const page = await ctx.newPage();
        try {
          await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
          await waitForCockpitSettled(page);
          await page.locator('[data-testid="rail-collapse-btn"]').click();
          await page.locator('[data-testid="river-collapse-btn"]').click();
          await page.keyboard.press('0');
          await page.mouse.move(2, 2);
          await page.waitForTimeout(850);

          const stageBox = await page.locator('[data-testid="holo-stage"]').boundingBox();
          // Hide peripheral UI bars strictly for the 4 clean full-bleed tactical lens plates (after toggling Δ via DOM)
          const hideChromeCss =
            '.stage-overlay-tl, .stage-legend, .stage-hint-br, .stage-rail-reopen-btn { opacity: 0 !important; pointer-events: none !important; }';
          await page.addStyleTag({ content: hideChromeCss });
          await page.waitForTimeout(150);

          // Exact full-width 16:9 terrain window (1440x810) inside holo-stage -> zero side clipping on all 16 repos!
          const lensW = Math.min(stageBox.width, 1440);
          const lensH = Math.min(stageBox.height, Math.round((lensW * 9) / 16));
          const lensCrop = {
            x: (stageBox.x + (stageBox.width - lensW) * 0.5) * DPR,
            y: (stageBox.y + Math.max(0, (stageBox.height - lensH) * 0.5)) * DPR,
            w: lensW * DPR,
            h: lensH * DPR,
          };

          // Plate 2: 1 Weariness
          await page.keyboard.press('1');
          await page.waitForTimeout(550);
          cropAndWritePng(await page.screenshot({ type: 'png' }), path.join(PUBLIC_MEDIA_DIR, 'plate-lens-weariness.png'), {
            cropBox: lensCrop,
            outWidth: 960,
            outHeight: 540,
            tmpDir,
          });

          // Plate 3: 2 Build-Up + Δ Ghost Delta ON
          await page.keyboard.press('2');
          await page.evaluate(() => document.querySelector('[data-testid="toggle-ghost-delta-btn"]')?.click());
          await page.mouse.move(2, 2);
          await page.waitForTimeout(650);
          cropAndWritePng(await page.screenshot({ type: 'png' }), path.join(PUBLIC_MEDIA_DIR, 'plate-lens-buildup-delta.png'), {
            cropBox: lensCrop,
            outWidth: 960,
            outHeight: 540,
            tmpDir,
          });
          await page.evaluate(() => document.querySelector('[data-testid="toggle-ghost-delta-btn"]')?.click());

          // Plate 4: 3 Zones / R&D
          await page.keyboard.press('3');
          await page.mouse.move(2, 2);
          await page.waitForTimeout(550);
          cropAndWritePng(await page.screenshot({ type: 'png' }), path.join(PUBLIC_MEDIA_DIR, 'plate-lens-zones.png'), {
            cropBox: lensCrop,
            outWidth: 960,
            outHeight: 540,
            tmpDir,
          });

          // Plate 5: 4 Similarity + 5 Links ON
          await page.keyboard.press('4');
          await page.keyboard.press('5');
          await page.mouse.move(2, 2);
          await page.waitForTimeout(650);
          cropAndWritePng(await page.screenshot({ type: 'png' }), path.join(PUBLIC_MEDIA_DIR, 'plate-lens-similarity.png'), {
            cropBox: lensCrop,
            outWidth: 960,
            outHeight: 540,
            tmpDir,
          });
        } finally {
          await ctx.close();
        }
      }

      // 13f. plate-golden-arcs.png (1120x630): acme-qa-gate selected -> golden arcs + Drill Breadcrumb + Right Live Rail
      {
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: DPR });
        const page = await ctx.newPage();
        try {
          await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
          await waitForCockpitSettled(page);
          await page.locator('[data-testid="river-collapse-btn"]').click();
          await page.locator('[data-testid="repo-card-acme-qa-gate"]').click();
          await page.waitForSelector('[data-testid="drill-breadcrumb"]', { state: 'visible', timeout: 5000 });
          await page.mouse.move(2, 2);
          await page.waitForTimeout(950);

          const tbH = await page.locator('[data-testid="top-strip"]').evaluate((el) => Math.round(el.getBoundingClientRect().height));
          // Exact 16:9 crop of the 3D Golden Arcs stage + Right Live Rail below the TopBar (zero duplicate River)
          cropAndWritePng(await page.screenshot({ type: 'png' }), path.join(PUBLIC_MEDIA_DIR, 'plate-golden-arcs.png'), {
            cropBox: { x: 0, y: tbH * DPR, w: 1440 * DPR, h: 810 * DPR },
            outWidth: 1120,
            outHeight: 630,
            tmpDir,
          });
        } finally {
          await ctx.close();
        }
      }

      // 13g. plate-fleet-river.png (1120x460): Pulse + Crew + Zones/R&D overlaid + Spotlight: acme-qa-gate + D01..D14 + 22px Source Strip + live 3D relief above
      {
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: DPR });
        const page = await ctx.newPage();
        try {
          await page.goto(`${preview.url}/#/demo`, { waitUntil: 'networkidle' });
          await waitForCockpitSettled(page);
          await page.locator('[data-testid="repo-card-acme-qa-gate"]').click();
          await page.waitForSelector('[data-testid="pulse-spotlight-pill"]', { state: 'visible', timeout: 5000 });
          await page.locator('[data-testid="rail-collapse-btn"]').click();
          await page.locator('[data-testid="river-lens-crew"]').click();
          await page.locator('[data-testid="river-lens-zones"]').click();
          await page.locator('[data-testid="detent-tall"]').click();
          await page.mouse.move(2, 2);
          await page.waitForTimeout(900);

          // Crop lower 592px of 1440x900 (exact 1120:460 aspect) = crisp wide Tall Fleet River + live 3D relief crown!
          const cropH = 592;
          cropAndWritePng(await page.screenshot({ type: 'png' }), path.join(PUBLIC_MEDIA_DIR, 'plate-fleet-river.png'), {
            cropBox: { x: 0, y: (900 - cropH) * DPR, w: 1440 * DPR, h: cropH * DPR },
            outWidth: 1120,
            outHeight: 460,
            tmpDir,
          });
        } finally {
          await ctx.close();
        }
      }
    }

    // Optional full-window verification screenshots for Phase 2 inspection
    if (opts.verifyDir) {
      await captureVerifyScreenshots(browser, preview.url, opts.verifyDir);
    }
  } finally {
    await browser.close();
    await preview.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[capture] FATAL:', err);
  process.exit(1);
});
