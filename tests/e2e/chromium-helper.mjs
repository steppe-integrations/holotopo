import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const REPO_ROOT = path.resolve(__dirname, '..', '..');

const REVISION_RE = /(\d+)$/;

function parseRevision(dirName) {
  const match = REVISION_RE.exec(dirName);
  return match ? Number.parseInt(match[1], 10) : -1;
}

function isExecutableFile(filePath) {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return false;
    fs.accessSync(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function getPlaywrightCacheRoots() {
  const roots = [];
  if (process.env.PLAYWRIGHT_BROWSERS_PATH && process.env.PLAYWRIGHT_BROWSERS_PATH !== '0') {
    roots.push(process.env.PLAYWRIGHT_BROWSERS_PATH);
  }
  roots.push(path.join(os.homedir(), '.cache', 'ms-playwright'));
  return [...new Set(roots)];
}

function collectCacheCandidates(cacheRoot, prefix, relativeSubpaths, extraSubdirScan = null) {
  if (!fs.existsSync(cacheRoot)) return [];
  let entries = [];
  try {
    entries = fs.readdirSync(cacheRoot, { withFileTypes: true });
  } catch {
    return [];
  }

  const matchingDirs = entries
    .filter((entry) => entry.isDirectory() && entry.name.startsWith(prefix))
    .map((entry) => ({
      name: entry.name,
      revision: parseRevision(entry.name),
      fullPath: path.join(cacheRoot, entry.name),
    }))
    .sort((a, b) => b.revision - a.revision || b.name.localeCompare(a.name));

  const found = [];
  for (const dir of matchingDirs) {
    for (const rel of relativeSubpaths) {
      const candidate = path.join(dir.fullPath, rel);
      if (isExecutableFile(candidate) && !found.includes(candidate)) {
        found.push(candidate);
      }
    }
    if (extraSubdirScan) {
      extraSubdirScan(dir.fullPath, found);
    }
  }
  return found;
}

function findExecutableOnPath(binaryName) {
  const pathEnv = process.env.PATH || '';
  for (const dir of pathEnv.split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, binaryName);
    if (isExecutableFile(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Dynamically discovers the newest locally cached Playwright Chromium binary
 * under ~/.cache/ms-playwright (or PLAYWRIGHT_BROWSERS_PATH) with zero hardcoded user paths.
 */
export function findChromiumExecutable() {
  const envOverride =
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || process.env.CHROMIUM_PATH;
  if (envOverride && isExecutableFile(envOverride)) {
    return envOverride;
  }

  const scanChromeSubdirs = (dirPath, found) => {
    let subEntries = [];
    try {
      subEntries = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch {
      return;
    }
    for (const sub of subEntries) {
      if (!sub.isDirectory()) continue;
      if (
        sub.name.startsWith('chrome-linux') ||
        sub.name.startsWith('chrome-headless-shell-linux')
      ) {
        for (const binName of ['chrome', 'chrome-headless-shell', 'headless_shell']) {
          const candidate = path.join(dirPath, sub.name, binName);
          if (isExecutableFile(candidate) && !found.includes(candidate)) {
            found.push(candidate);
          }
        }
      }
    }
  };

  for (const cacheRoot of getPlaywrightCacheRoots()) {
    const fullChromium = collectCacheCandidates(
      cacheRoot,
      'chromium-',
      [path.join('chrome-linux64', 'chrome'), path.join('chrome-linux', 'chrome')],
      scanChromeSubdirs
    );
    if (fullChromium.length > 0) {
      return fullChromium[0];
    }

    const headlessShell = collectCacheCandidates(
      cacheRoot,
      'chromium_headless_shell-',
      [
        path.join('chrome-headless-shell-linux64', 'chrome-headless-shell'),
        path.join('chrome-headless-shell-linux', 'chrome-headless-shell'),
        path.join('chrome-linux64', 'headless_shell'),
        path.join('chrome-linux', 'headless_shell'),
      ],
      scanChromeSubdirs
    );
    if (headlessShell.length > 0) {
      return headlessShell[0];
    }
  }

  for (const sysBin of [
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ]) {
    if (isExecutableFile(sysBin)) {
      return sysBin;
    }
  }

  throw new Error(
    'No cached Playwright Chromium executable found under ~/.cache/ms-playwright or standard system paths.'
  );
}

/**
 * Dynamically discovers Playwright's cached ffmpeg binary (e.g. ~/.cache/ms-playwright/ffmpeg-* /ffmpeg-linux)
 * or falls back to system ffmpeg on PATH, with zero hardcoded user paths.
 */
export function findFfmpegExecutable() {
  const envOverride = process.env.FFMPEG_PATH || process.env.PLAYWRIGHT_FFMPEG_PATH;
  if (envOverride && isExecutableFile(envOverride)) {
    return envOverride;
  }

  for (const cacheRoot of getPlaywrightCacheRoots()) {
    const cached = collectCacheCandidates(cacheRoot, 'ffmpeg-', [
      'ffmpeg-linux',
      'ffmpeg-linux64',
      'ffmpeg-mac',
      'ffmpeg',
    ]);
    if (cached.length > 0) {
      return cached[0];
    }
  }

  const sysFfmpeg = findExecutableOnPath('ffmpeg');
  if (sysFfmpeg) {
    return sysFfmpeg;
  }

  throw new Error(
    'No cached Playwright ffmpeg executable found under ~/.cache/ms-playwright or PATH.'
  );
}

/**
 * Returns a full system ffmpeg binary if available and capable of palettegen+gif encoding,
 * or null if only Playwright's minimal VP9/PNG ffmpeg build is present.
 */
export function findFullFfmpegExecutable() {
  const candidates = [];
  if (process.env.FULL_FFMPEG_PATH && isExecutableFile(process.env.FULL_FFMPEG_PATH)) {
    candidates.push(process.env.FULL_FFMPEG_PATH);
  }
  const sysFfmpeg = findExecutableOnPath('ffmpeg');
  if (sysFfmpeg && !candidates.includes(sysFfmpeg)) {
    candidates.push(sysFfmpeg);
  }

  for (const bin of candidates) {
    const enc = spawnSync(bin, ['-hide_banner', '-encoders'], {
      encoding: 'utf8',
      timeout: 5000,
    });
    const flt = spawnSync(bin, ['-hide_banner', '-filters'], {
      encoding: 'utf8',
      timeout: 5000,
    });
    if (
      enc.status === 0 &&
      flt.status === 0 &&
      /\bgif\b/.test(enc.stdout || '') &&
      /\bpalettegen\b/.test(flt.stdout || '') &&
      /\bpaletteuse\b/.test(flt.stdout || '')
    ) {
      return bin;
    }
  }
  return null;
}

export async function launchChromium(options = {}) {
  const executablePath = options.executablePath || findChromiumExecutable();
  const baseArgs = [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
  ];
  const extraArgs = Array.isArray(options.args) ? options.args : [];
  return chromium.launch({
    headless: true,
    ...options,
    executablePath,
    args: [...new Set([...baseArgs, ...extraArgs])],
  });
}

export function gitSafeEnv(extra = {}) {
  return {
    ...process.env,
    GIT_OPTIONAL_LOCKS: '0',
    ...extra,
  };
}

export async function getFreePort(host = '127.0.0.1') {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, host, () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      server.close((err) => {
        if (err) reject(err);
        else resolve(port);
      });
    });
  });
}

export async function waitForHttp(
  url,
  { timeoutMs = 20000, intervalMs = 200, acceptStatus = (code) => code >= 200 && code < 400 } = {}
) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { redirect: 'manual' });
      if (acceptStatus(res.status)) {
        return res;
      }
      lastError = new Error(`HTTP ${res.status} from ${url}`);
    } catch (err) {
      lastError = err;
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(
    `Timed out waiting for ${url} after ${timeoutMs}ms: ${lastError?.message || lastError}`
  );
}

export async function stopProcess(proc, timeoutMs = 4000) {
  if (!proc || proc.exitCode !== null || proc.killed) return;
  await new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    proc.once('exit', finish);
    try {
      proc.kill('SIGTERM');
    } catch {
      finish();
      return;
    }
    setTimeout(() => {
      if (!settled) {
        try {
          proc.kill('SIGKILL');
        } catch {
          // ignore
        }
        finish();
      }
    }, timeoutMs).unref();
  });
}

function attachLogRing(proc, maxLines = 120) {
  const lines = [];
  const push = (prefix, chunk) => {
    const text = chunk.toString('utf8');
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      lines.push(`${prefix}${line}`);
      if (lines.length > maxLines) lines.shift();
    }
  };
  proc.stdout?.on('data', (c) => push('[stdout] ', c));
  proc.stderr?.on('data', (c) => push('[stderr] ', c));
  return lines;
}

/**
 * Starts the real HoloTopo Python backend via `python3 holotopo.py` on an ephemeral port.
 */
export async function startHoloTopoBackend({
  port,
  manifestPath,
  workspaceRoot,
  seed = false,
  env = {},
  timeoutMs = 25000,
} = {}) {
  const resolvedPort = port || (await getFreePort());
  const baseEnv = gitSafeEnv({
    PYTHONUNBUFFERED: '1',
    HOLOTOPO_API_PORT: String(resolvedPort),
    HOLOTOPO_NO_BROWSER: '1',
    BROWSER: 'none',
    ...(manifestPath ? { HOLOTOPO_MANIFEST: manifestPath } : {}),
    ...(workspaceRoot ? { HOLOTOPO_WORKSPACE_ROOT: workspaceRoot } : {}),
    ...env,
  });

  if (seed) {
    const seedRes = spawnSync('python3', [path.join(REPO_ROOT, 'holotopo.py'), 'seed', '--reset'], {
      cwd: REPO_ROOT,
      env: baseEnv,
      encoding: 'utf8',
      timeout: 60000,
    });
    if (seedRes.status !== 0) {
      throw new Error(
        `holotopo.py seed --reset failed (exit ${seedRes.status}):\n${seedRes.stdout}\n${seedRes.stderr}`
      );
    }
  }

  const args = [path.join(REPO_ROOT, 'holotopo.py'), 'launch', '--port', String(resolvedPort)];
  if (manifestPath) {
    args.push('--manifest', manifestPath);
  }
  if (workspaceRoot) {
    args.push('--workspace', workspaceRoot);
  }

  const proc = spawn('python3', args, {
    cwd: REPO_ROOT,
    env: baseEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const logs = attachLogRing(proc);
  const url = `http://127.0.0.1:${resolvedPort}`;

  const earlyExit = new Promise((_, reject) => {
    proc.once('exit', (code, signal) => {
      reject(
        new Error(
          `holotopo.py exited prematurely (code=${code}, signal=${signal}). Logs:\n${logs.join('\n')}`
        )
      );
    });
  });

  try {
    await Promise.race([
      waitForHttp(`${url}/api/health`, { timeoutMs }),
      earlyExit,
    ]);
  } catch (err) {
    await stopProcess(proc);
    throw new Error(`${err.message}\nServer logs:\n${logs.join('\n')}`);
  }

  return {
    url,
    port: resolvedPort,
    proc,
    logs,
    stop: () => stopProcess(proc),
  };
}

/**
 * Starts `vite preview` serving the static `frontend/dist/` bundle on an ephemeral port (zero backend).
 */
export async function startVitePreview({ port, timeoutMs = 20000 } = {}) {
  const resolvedPort = port || (await getFreePort());
  const frontendDir = path.join(REPO_ROOT, 'frontend');
  const distIndex = path.join(frontendDir, 'dist', 'index.html');
  if (!fs.existsSync(distIndex)) {
    throw new Error(`Missing built frontend bundle at ${distIndex}. Run 'npm run build' first.`);
  }

  const viteBin = path.join(frontendDir, 'node_modules', '.bin', 'vite');
  const cmd = isExecutableFile(viteBin) ? viteBin : 'npx';
  const args = isExecutableFile(viteBin)
    ? ['preview', '--host', '127.0.0.1', '--port', String(resolvedPort), '--strictPort']
    : ['vite', 'preview', '--host', '127.0.0.1', '--port', String(resolvedPort), '--strictPort'];

  const proc = spawn(cmd, args, {
    cwd: frontendDir,
    env: gitSafeEnv(),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const logs = attachLogRing(proc);
  const url = `http://127.0.0.1:${resolvedPort}`;

  const earlyExit = new Promise((_, reject) => {
    proc.once('exit', (code, signal) => {
      reject(
        new Error(
          `vite preview exited prematurely (code=${code}, signal=${signal}). Logs:\n${logs.join('\n')}`
        )
      );
    });
  });

  try {
    await Promise.race([waitForHttp(`${url}/`, { timeoutMs }), earlyExit]);
  } catch (err) {
    await stopProcess(proc);
    throw new Error(`${err.message}\nVite preview logs:\n${logs.join('\n')}`);
  }

  return {
    url,
    port: resolvedPort,
    proc,
    logs,
    stop: () => stopProcess(proc),
  };
}

/**
 * Attaches console, pageerror, response (>=400), requestfailed, and /api/ probe trackers.
 */
export function attachPageCollectors(page) {
  const consoleErrors = [];
  const pageErrors = [];
  const httpErrors = [];
  const failedRequests = [];
  const apiRequests = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  page.on('pageerror', (err) => {
    pageErrors.push(err?.stack || err?.message || String(err));
  });

  page.on('request', (req) => {
    const reqUrl = req.url();
    if (/\/api(\/|$|\?)/.test(reqUrl) || /\/v1\/traces/.test(reqUrl)) {
      apiRequests.push(`${req.method()} ${reqUrl}`);
    }
  });

  page.on('response', (res) => {
    if (res.status() >= 400) {
      httpErrors.push(`${res.status()} ${res.request().method()} ${res.url()}`);
    }
  });

  page.on('requestfailed', (req) => {
    const errText = req.failure()?.errorText || 'unknown';
    // Ignore benign range aborts caused by <video> element buffering teardown on navigation
    if (errText === 'net::ERR_ABORTED' && /\.(webm|mp4)(\?|$)/i.test(req.url())) {
      return;
    }
    failedRequests.push(`${req.method()} ${req.url()} (${errText})`);
  });

  return {
    consoleErrors,
    pageErrors,
    httpErrors,
    failedRequests,
    apiRequests,
    reset() {
      consoleErrors.length = 0;
      pageErrors.length = 0;
      httpErrors.length = 0;
      failedRequests.length = 0;
      apiRequests.length = 0;
    },
    summary() {
      return {
        consoleErrors: [...consoleErrors],
        pageErrors: [...pageErrors],
        httpErrors: [...httpErrors],
        failedRequests: [...failedRequests],
        apiRequests: [...apiRequests],
      };
    },
  };
}

/**
 * Captures a Playwright compositor screenshot of a canvas/element (works reliably for WebGL2
 * regardless of preserveDrawingBuffer) and measures pixel richness in-page.
 */
export async function analyzeLocatorPixels(page, locator) {
  const pngBuffer = await locator.screenshot({ type: 'png' });
  const dataUrl = `data:image/png;base64,${pngBuffer.toString('base64')}`;

  const metrics = await page.evaluate(async (url) => {
    const img = new Image();
    img.src = url;
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
    });

    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, w, h);

    const stepX = Math.max(1, Math.floor(w / 96));
    const stepY = Math.max(1, Math.floor(h / 54));
    let sampled = 0;
    let nonDark = 0;
    let bright = 0;
    let lumaSum = 0;
    let redAccents = 0;
    const colorBuckets = new Set();

    let firstR = data[0];
    let firstG = data[1];
    let firstB = data[2];
    let differing = 0;

    for (let y = 0; y < h; y += stepY) {
      for (let x = 0; x < w; x += stepX) {
        const idx = (y * w + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        sampled += 1;
        const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        lumaSum += luma;
        if (luma > 18) nonDark += 1;
        if (luma > 48) bright += 1;
        if (r > 155 && r - g > 55 && r - b > 45) redAccents += 1;
        if (Math.abs(r - firstR) + Math.abs(g - firstG) + Math.abs(b - firstB) > 12) {
          differing += 1;
        }
        colorBuckets.add(`${r >> 4},${g >> 4},${b >> 4}`);
      }
    }

    return {
      width: w,
      height: h,
      sampledPixels: sampled,
      nonDarkRatio: sampled ? nonDark / sampled : 0,
      brightRatio: sampled ? bright / sampled : 0,
      differingRatio: sampled ? differing / sampled : 0,
      meanLuma: sampled ? lumaSum / sampled : 0,
      uniqueColorBuckets: colorBuckets.size,
      redAccents,
      hasNonBlankPixels: sampled > 0 && colorBuckets.size >= 8 && differing / sampled > 0.05,
    };
  }, dataUrl);

  return { ...metrics, pngBuffer };
}

/**
 * Compares two PNG Buffers via in-page 2D canvas pixel sampling.
 */
export async function compareScreenshotBuffers(page, bufA, bufB) {
  const urlA = `data:image/png;base64,${bufA.toString('base64')}`;
  const urlB = `data:image/png;base64,${bufB.toString('base64')}`;

  return page.evaluate(async ([a, b]) => {
    const loadImg = (src) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });
    const [imgA, imgB] = await Promise.all([loadImg(a), loadImg(b)]);
    const w = Math.min(imgA.naturalWidth, imgB.naturalWidth, 320);
    const h = Math.min(imgA.naturalHeight, imgB.naturalHeight, 180);

    const draw = (img) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      return ctx.getImageData(0, 0, w, h).data;
    };

    const dataA = draw(imgA);
    const dataB = draw(imgB);
    const total = w * h;
    let deltaSum = 0;
    let changed = 0;
    for (let i = 0; i < dataA.length; i += 4) {
      const diff =
        Math.abs(dataA[i] - dataB[i]) +
        Math.abs(dataA[i + 1] - dataB[i + 1]) +
        Math.abs(dataA[i + 2] - dataB[i + 2]);
      deltaSum += diff / 3;
      if (diff > 18) changed += 1;
    }

    return {
      meanDelta: total ? deltaSum / total : 0,
      changedPixelRatio: total ? changed / total : 0,
    };
  }, [urlA, urlB]);
}

/**
 * Strips ancillary text/metadata chunks (tEXt, zTXt, iTXt, tIME, eXIf) from a PNG buffer
 * so zero host/encoder metadata can leak into committed images.
 */
export function stripPngTextChunks(pngBuffer) {
  const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (pngBuffer.length < 8 || !pngBuffer.subarray(0, 8).equals(PNG_SIG)) {
    return pngBuffer;
  }
  const STRIP_TYPES = new Set(['tEXt', 'zTXt', 'iTXt', 'tIME', 'eXIf']);
  const chunks = [PNG_SIG];
  let offset = 8;
  while (offset + 12 <= pngBuffer.length) {
    const length = pngBuffer.readUInt32BE(offset);
    const type = pngBuffer.subarray(offset + 4, offset + 8).toString('ascii');
    const chunkEnd = offset + 12 + length;
    if (chunkEnd > pngBuffer.length) break;
    if (!STRIP_TYPES.has(type)) {
      chunks.push(pngBuffer.subarray(offset, chunkEnd));
    }
    offset = chunkEnd;
    if (type === 'IEND') break;
  }
  return Buffer.concat(chunks);
}
