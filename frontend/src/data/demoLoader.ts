import { normalizeHudState } from '../api';
import type { DemoTimelineDay, DemoTimelineManifest, HudState } from '../types';

export const DEFAULT_DEMO_DAY_INDEX = 13; // Day 14 (0-indexed)

let cachedManifest: DemoTimelineManifest | null = null;
let manifestPromise: Promise<DemoTimelineManifest> | null = null;

const dayCache = new Map<number, HudState>();
const inFlightDays = new Map<number, Promise<HudState>>();

function dayFileUrl(dayIndex: number, manifest?: DemoTimelineManifest | null): string {
  const entry: DemoTimelineDay | undefined = manifest?.days.find((d) => d.dayIndex === dayIndex);
  if (entry?.stateFile) {
    const clean = entry.stateFile.replace(/^\.?\//, '');
    return `./demo-data/${clean}`;
  }
  const dayNum = String(dayIndex + 1).padStart(2, '0');
  return `./demo-data/days/day-${dayNum}.json`;
}

export async function loadDemoTimeline(): Promise<DemoTimelineManifest> {
  if (cachedManifest) return cachedManifest;
  if (manifestPromise) return manifestPromise;

  manifestPromise = (async () => {
    const res = await fetch('./demo-data/timeline.json', {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      manifestPromise = null;
      throw new Error(`Failed to load demo timeline (HTTP ${res.status}).`);
    }
    const raw = (await res.json()) as DemoTimelineManifest;
    if (!raw || !Array.isArray(raw.days) || raw.days.length === 0) {
      manifestPromise = null;
      throw new Error('Demo timeline manifest contains no day entries.');
    }
    cachedManifest = raw;
    return raw;
  })();

  return manifestPromise;
}

export function getCachedDemoDay(dayIndex: number): HudState | null {
  return dayCache.get(dayIndex) ?? null;
}

export async function loadDemoDay(
  dayIndex: number,
  manifest?: DemoTimelineManifest | null
): Promise<HudState> {
  const existing = dayCache.get(dayIndex);
  if (existing) return existing;

  const pending = inFlightDays.get(dayIndex);
  if (pending) return pending;

  const url = dayFileUrl(dayIndex, manifest ?? cachedManifest);
  const promise = (async () => {
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        throw new Error(`Failed to load demo day ${dayIndex + 1} (HTTP ${res.status}).`);
      }
      const raw: unknown = await res.json();
      const normalized = normalizeHudState(raw);
      dayCache.set(dayIndex, normalized);
      return normalized;
    } finally {
      inFlightDays.delete(dayIndex);
    }
  })();

  inFlightDays.set(dayIndex, promise);
  return promise;
}

/**
 * Smoothly preloads adjacent days first and then the remaining days in gentle
 * staggered steps without blocking first paint or interactivity.
 */
export function preloadDemoDays(
  manifest: DemoTimelineManifest,
  activeDayIndex: number
): () => void {
  let cancelled = false;
  const total = manifest.days.length;
  if (total <= 1) return () => {};

  const order: number[] = [];
  const seen = new Set<number>([activeDayIndex]);

  const pushIdx = (idx: number) => {
    if (idx < 0 || idx >= total || seen.has(idx)) return;
    seen.add(idx);
    order.push(idx);
  };

  // Immediate neighbors first for zero-latency step/scrubbing, then Day 1 for Play loop start
  pushIdx(activeDayIndex - 1);
  pushIdx(activeDayIndex + 1);
  pushIdx(0);
  for (let offset = 2; offset < total; offset++) {
    pushIdx(activeDayIndex - offset);
    pushIdx(activeDayIndex + offset);
  }

  let cursor = 0;
  let timerId: number | null = null;

  const scheduleNext = (delayMs: number) => {
    if (cancelled || cursor >= order.length) return;
    timerId = window.setTimeout(() => {
      if (cancelled) return;
      const batch: Promise<unknown>[] = [];
      for (let i = 0; i < 2 && cursor < order.length; i++) {
        const idx = order[cursor++];
        if (!dayCache.has(idx) && !inFlightDays.has(idx)) {
          batch.push(loadDemoDay(idx, manifest).catch(() => undefined));
        }
      }
      void Promise.all(batch).then(() => {
        scheduleNext(140);
      });
    }, delayMs);
  };

  scheduleNext(260);

  return () => {
    cancelled = true;
    if (timerId !== null) {
      window.clearTimeout(timerId);
    }
  };
}

export function clearDemoCache(): void {
  cachedManifest = null;
  manifestPromise = null;
  dayCache.clear();
  inFlightDays.clear();
}
