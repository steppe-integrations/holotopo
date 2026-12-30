import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchHudState,
  getEffectiveSearchParams,
  isSimulatedOffline,
  postFaultAction,
  postMode,
  postQuarantineClone,
  postQuarantineDiff,
  postQuarantineDiscard,
  postQuarantineFix,
  postSandboxReset,
  postSelfcapFix,
  postSnapshot,
  postVerdict,
} from '../../api';
import {
  DEFAULT_DEMO_DAY_INDEX,
  getCachedDemoDay,
  loadDemoDay,
  loadDemoTimeline,
  preloadDemoDays,
} from '../../data/demoLoader';
import type { PileKind } from '../../engine/terrainMath';
import '../../styles/cockpit.css';
import type {
  ActionReceipt,
  AppMode,
  CockpitViewProps,
  DemoTimelineManifest,
  DrapeMode,
  HudState,
  QuarantineDiffExport,
  RadarTab,
  RepoTelemetry,
  RiverDetent,
  RiverLens,
  ThemeMode,
  TopographyFilter,
} from '../../types';
import { trackClarityEvent } from '../../utils/analytics';
import { TRACE_SPEEDS, buildTraceTheatreHops } from '../../utils/traceTheatre';
import type {
  TracePlaybackSpeed,
  TraceSourceFilter,
  TraceTimeWindow,
} from '../../utils/traceTheatre';
import { ActivityRiver } from './ActivityRiver';
import { BRIEFING_BEATS, GuidedBriefingOverlay } from './GuidedBriefingOverlay';
import { HoloStage } from './HoloStage';
import type { HoloStageHandle } from './HoloStage';
import { MicroscopeRail } from './MicroscopeRail';
import { TopBar } from './TopBar';
import { TracePlaylistRail } from './TracePlaylistRail';

const DEMO_LOCK_BANNER =
  '3 AM LOCK (DEMO PREVIEW) — Read-only replay mode; in live local mode the backend enforces HTTP 423 Locked on every mutation.';

const TEXT_SCALE_KEY = 'holotopo-text-scale-v1';
const TEXT_SCALE_STEPS = [0.9, 1.0, 1.15, 1.3] as const;

function readInitialTextScale(): number {
  if (typeof window === 'undefined') return 1.0;
  try {
    const raw = window.localStorage.getItem(TEXT_SCALE_KEY);
    if (!raw) return 1.0;
    const parsed = Number.parseFloat(raw);
    if (!Number.isFinite(parsed)) return 1.0;
    if (parsed >= 1.4) return 1.3;
    let nearest: number = TEXT_SCALE_STEPS[1];
    let bestDist = Number.POSITIVE_INFINITY;
    for (const step of TEXT_SCALE_STEPS) {
      const dist = Math.abs(step - parsed);
      if (dist < bestDist) {
        bestDist = dist;
        nearest = step;
      }
    }
    return nearest;
  } catch {
    return 1.0;
  }
}

function readInitialUrlOptions(): {
  drape: DrapeMode;
  showLinks: boolean;
  showTrace: boolean;
  initialRadarTab: RadarTab;
  initialHop1Based: number | null;
  initialPaused: boolean;
  initialSpeed: TracePlaybackSpeed;
  initialDay1Based: number | null;
  obsMode: boolean;
  initialBriefing: boolean;
  minimalPanels: boolean;
} {
  if (typeof window === 'undefined') {
    return {
      drape: 'drift',
      showLinks: false,
      showTrace: false,
      initialRadarTab: 'watchlist',
      initialHop1Based: null,
      initialPaused: false,
      initialSpeed: 1,
      initialDay1Based: null,
      obsMode: false,
      initialBriefing: false,
      minimalPanels: false,
    };
  }
  const params = getEffectiveSearchParams();
  const drapeParam = (params.get('drape') || params.get('lens') || '').toLowerCase();
  let drape: DrapeMode = 'drift';
  if (drapeParam === '2' || drapeParam === 'entropy' || drapeParam === 'buildup') drape = 'entropy';
  else if (drapeParam === '3' || drapeParam === 'ontology' || drapeParam === 'zones')
    drape = 'ontology';
  else if (drapeParam === '4' || drapeParam === 'similarity') drape = 'similarity';

  const tabParam = (params.get('tab') || '').toLowerCase();
  let initialRadarTab: RadarTab = 'watchlist';
  if (tabParam === 'flow' || tabParam === 'crew' || tabParam === 'workstreams') {
    initialRadarTab = 'crew';
  } else if (
    tabParam === 'otel' ||
    tabParam === 'ontology' ||
    tabParam === 'laps' ||
    tabParam === 'snapshots'
  ) {
    initialRadarTab = 'otel';
  }

  const hopRaw = params.get('hop');
  const hopNum = hopRaw ? Number.parseInt(hopRaw, 10) : Number.NaN;
  const initialHop1Based = Number.isFinite(hopNum) && hopNum >= 1 ? hopNum : null;

  const dayRaw = params.get('day');
  const dayNum = dayRaw ? Number.parseInt(dayRaw, 10) : Number.NaN;
  const initialDay1Based = Number.isFinite(dayNum) && dayNum >= 1 ? dayNum : null;

  const speedRaw = Number.parseFloat(params.get('speed') || '1');
  const initialSpeed: TracePlaybackSpeed =
    speedRaw === 0.5 || speedRaw === 1 || speedRaw === 2 || speedRaw === 4 ? speedRaw : 1;

  const obsRaw = params.get('obs');
  const obsMode = params.has('obs') && obsRaw !== '0' && obsRaw !== 'false';
  const briefingRaw = params.get('briefing');
  const initialBriefing = !obsMode && (briefingRaw === '1' || briefingRaw === 'true');

  const panelsRaw = (params.get('panels') || '').toLowerCase();
  const minimalPanels =
    obsMode || panelsRaw === 'minimal' || panelsRaw === 'none' || panelsRaw === '0';

  return {
    drape,
    showLinks: params.get('links') === '1',
    showTrace: params.get('trace') === '1',
    initialRadarTab,
    initialHop1Based,
    initialPaused: params.get('paused') === '1',
    initialSpeed,
    initialDay1Based,
    obsMode,
    initialBriefing,
    minimalPanels,
  };
}

export function CockpitView({ runtimeMode, onNavigate }: CockpitViewProps) {
  const initialOpts = useMemo(() => readInitialUrlOptions(), []);
  const isStaticDemo = runtimeMode === 'static-demo';
  const obsMode = initialOpts.obsMode;

  const [state, setState] = useState<HudState | null>(null);
  const [online, setOnline] = useState<boolean>(!isSimulatedOffline());
  const [offlineReason, setOfflineReason] = useState<string | null>(
    isSimulatedOffline()
      ? 'Simulated offline mode (?simulateOffline=1) — telemetry intentionally withheld.'
      : null
  );
  const [drapeMode, setDrapeMode] = useState<DrapeMode>(initialOpts.drape);
  const [filterMode, setFilterMode] = useState<TopographyFilter>('all');
  const [showLinks, setShowLinks] = useState<boolean>(initialOpts.showLinks);

  // 14-Day Historical Time Scrubber state (static-demo mode)
  const [demoManifest, setDemoManifest] = useState<DemoTimelineManifest | null>(null);
  const [demoDayIndex, setDemoDayIndex] = useState<number>(
    initialOpts.initialDay1Based
      ? Math.max(0, initialOpts.initialDay1Based - 1)
      : DEFAULT_DEMO_DAY_INDEX
  );
  const [timelinePlaying, setTimelinePlaying] = useState<boolean>(false);
  const [loadingDemoDay, setLoadingDemoDay] = useState<boolean>(false);
  const dayRequestSeqRef = useRef<number>(0);

  // Proven 2-Column Docked Cockpit State (OPEN BY DEFAULT unless ?obs=1 or ?panels=minimal)
  const [railOpen, setRailOpen] = useState<boolean>(!initialOpts.minimalPanels);
  const [railMode, setRailMode] = useState<'radar' | 'microscope'>('radar');
  const [radarTab, setRadarTab] = useState<RadarTab>(initialOpts.initialRadarTab);
  const [riverCollapsed, setRiverCollapsed] = useState<boolean>(initialOpts.minimalPanels);
  const [activeLenses, setActiveLenses] = useState<RiverLens[]>(['pulse']);
  const [riverDetent, setRiverDetent] = useState<RiverDetent>('std');
  const [customRiverHeightPx, setCustomRiverHeightPx] = useState<number | null>(null);

  // Trace Theatre (Key 6) state
  const [traceActive, setTraceActive] = useState<boolean>(initialOpts.showTrace);
  const [traceSourceFilter, setTraceSourceFilter] = useState<TraceSourceFilter>('all');
  const [traceTimeWindow, setTraceTimeWindow] = useState<TraceTimeWindow>('all');
  const [tracePaused, setTracePaused] = useState<boolean>(initialOpts.initialPaused);
  const [traceSpeed, setTraceSpeed] = useState<TracePlaybackSpeed>(initialOpts.initialSpeed);
  const [traceStepIndex, setTraceStepIndex] = useState<number>(
    initialOpts.initialHop1Based ? initialOpts.initialHop1Based - 1 : 0
  );
  const initialHopAppliedRef = useRef<boolean>(false);

  const [selectedRepoId, setSelectedRepoId] = useState<string | null>(null);
  const [focusedPile, setFocusedPile] = useState<PileKind | null>(null);
  const [focusedRuleId, setFocusedRuleId] = useState<string | null>(null);
  const [quarantineDiff, setQuarantineDiff] = useState<QuarantineDiffExport | null>(null);

  const [theme, setTheme] = useState<ThemeMode>('graphite');
  const [textScale, setTextScale] = useState<number>(() => readInitialTextScale());
  const [localMode, setLocalMode] = useState<AppMode>('observe');
  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ActionReceipt | null>(null);
  const [sharedUrlNotice, setSharedUrlNotice] = useState<string | null>(null);
  const [briefingActive, setBriefingActive] = useState<boolean>(initialOpts.initialBriefing);
  const [briefingStep, setBriefingStep] = useState<number>(0);
  const initialBriefingAppliedRef = useRef<boolean>(false);

  const stageHandleRef = useRef<HoloStageHandle | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(TEXT_SCALE_KEY, String(textScale));
    } catch {
      // Ignore restricted storage
    }
  }, [textScale]);

  const handleDecreaseTextScale = useCallback(() => {
    setTextScale((cur) => {
      const idx = TEXT_SCALE_STEPS.findIndex((s) => Math.abs(s - cur) < 0.01);
      const safeIdx = idx >= 0 ? idx : 1;
      return TEXT_SCALE_STEPS[Math.max(0, safeIdx - 1)];
    });
  }, []);

  const handleIncreaseTextScale = useCallback(() => {
    setTextScale((cur) => {
      const idx = TEXT_SCALE_STEPS.findIndex((s) => Math.abs(s - cur) < 0.01);
      const safeIdx = idx >= 0 ? idx : 1;
      return TEXT_SCALE_STEPS[Math.min(TEXT_SCALE_STEPS.length - 1, safeIdx + 1)];
    });
  }, []);

  const handleResetTextScale = useCallback(() => {
    setTextScale(1.0);
  }, []);

  // Multi-toggle Activity River lenses (always keep >= 1 active)
  const handleToggleLens = useCallback((lens: RiverLens) => {
    setRiverCollapsed(false);
    setActiveLenses((prev) => {
      if (prev.includes(lens)) {
        if (prev.length <= 1) return prev;
        return prev.filter((l) => l !== lens);
      }
      return [...prev, lens];
    });
  }, []);

  const handleSoloLens = useCallback((lens: RiverLens) => {
    setRiverCollapsed(false);
    setActiveLenses([lens]);
  }, []);

  const handleSetRiverDetent = useCallback((next: RiverDetent) => {
    setRiverCollapsed(false);
    setCustomRiverHeightPx(null);
    setRiverDetent(next);
  }, []);

  const handleToggleRiverCollapse = useCallback(() => {
    setRiverCollapsed((prev) => !prev);
  }, []);

  const handleCustomRiverResize = useCallback((rawHeightPx: number) => {
    const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
    const maxH = Math.max(220, Math.min(Math.round(vh * 0.72), vh - 280));
    const clamped = Math.max(90, Math.min(maxH, Math.round(rawHeightPx)));
    setRiverCollapsed(false);
    setCustomRiverHeightPx(clamped);
  }, []);

  const handleShareView = useCallback(async () => {
    if (typeof window === 'undefined') return;
    const drapeNum =
      drapeMode === 'entropy'
        ? '2'
        : drapeMode === 'ontology'
        ? '3'
        : drapeMode === 'similarity'
        ? '4'
        : '1';
    const params = new URLSearchParams();
    params.set('drape', drapeNum);
    if (showLinks) params.set('links', '1');
    if (traceActive) {
      params.set('trace', '1');
      if (traceSpeed !== 1) params.set('speed', String(traceSpeed));
    }
    if (isStaticDemo) {
      params.set('day', String(demoDayIndex + 1));
    }
    if (radarTab !== 'watchlist') {
      params.set('tab', radarTab);
    }
    const cleanHash = `#/demo?${params.toString()}`;
    const shareUrl = `${window.location.origin}${window.location.pathname}${cleanHash}`;
    try {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}${cleanHash}`
      );
    } catch {
      // Ignore restricted history APIs
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = shareUrl;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    trackClarityEvent('share:cockpit-view');
    setSharedUrlNotice(shareUrl);
    window.setTimeout(() => {
      setSharedUrlNotice((curr) => (curr === shareUrl ? null : curr));
    }, 5500);
  }, [drapeMode, showLinks, traceActive, traceSpeed, isStaticDemo, demoDayIndex, radarTab]);

  const effectiveMode: AppMode = isStaticDemo ? localMode : state ? state.mode : localMode;
  const is3am = effectiveMode === '3am';
  const readOnlyExternal = Boolean(state?.workspace.readOnlyExternal);
  const mutationsLocked = isStaticDemo || !online || is3am || readOnlyExternal || busyAction !== null;

  const traceTheatreHops = useMemo(
    () => buildTraceTheatreHops(state, traceSourceFilter, traceTimeWindow),
    [state, traceSourceFilter, traceTimeWindow]
  );

  // Clamp traceStepIndex whenever filtered hop list changes
  useEffect(() => {
    const len = traceTheatreHops.length;
    if (len === 0) {
      setTraceStepIndex(0);
      return;
    }
    if (!initialHopAppliedRef.current) {
      initialHopAppliedRef.current = true;
      if (initialOpts.initialHop1Based !== null) {
        setTraceStepIndex(Math.max(0, Math.min(len - 1, initialOpts.initialHop1Based - 1)));
        return;
      }
      const firstCrossOtel = traceTheatreHops.findIndex((h) => h.isOtel && h.isCrossRepo);
      if (firstCrossOtel >= 0) {
        setTraceStepIndex(firstCrossOtel);
        return;
      }
      const firstCross = traceTheatreHops.findIndex((h) => h.isCrossRepo);
      if (firstCross >= 0) {
        setTraceStepIndex(firstCross);
        return;
      }
    }
    setTraceStepIndex((prev) => Math.max(0, Math.min(len - 1, prev)));
  }, [traceTheatreHops, initialOpts.initialHop1Based]);

  // Clear 3D hover beacon whenever River collapses
  useEffect(() => {
    if (riverCollapsed) {
      stageHandleRef.current?.setHoverBeaconRepoId(null);
    }
  }, [riverCollapsed]);

  const handleHoverBeaconRepo = useCallback((repoId: string | null) => {
    stageHandleRef.current?.setHoverBeaconRepoId(repoId);
  }, []);

  const applyNewState = useCallback(
    (next: HudState, resetSelection = false) => {
      setState(next);
      if (!isStaticDemo) {
        setLocalMode(next.mode);
      }
      setOnline(true);
      setOfflineReason(null);
      setSelectedRepoId((prev) => {
        if (!resetSelection && prev && next.repos.some((r) => r.id === prev)) {
          return prev;
        }
        return next.portfolio.highestRiskRepoId ?? next.repos[0]?.id ?? null;
      });
      if (resetSelection) {
        setQuarantineDiff(null);
        setFocusedPile(null);
        setFocusedRuleId(null);
        setRailMode('radar');
        stageHandleRef.current?.resetCamera();
      }
    },
    [isStaticDemo]
  );

  const selectDemoDay = useCallback(
    async (targetIdx: number, manifestOverride?: DemoTimelineManifest | null) => {
      const activeManifest = manifestOverride ?? demoManifest;
      const total = activeManifest?.days.length ?? 14;
      const clamped = Math.max(0, Math.min(total - 1, targetIdx));
      setDemoDayIndex(clamped);

      const cached = getCachedDemoDay(clamped);
      if (cached) {
        setLoadingDemoDay(false);
        applyNewState(cached, false);
        return;
      }

      const seq = ++dayRequestSeqRef.current;
      setLoadingDemoDay(true);
      try {
        const loaded = await loadDemoDay(clamped, activeManifest);
        if (seq !== dayRequestSeqRef.current) return;
        applyNewState(loaded, false);
      } catch (err) {
        if (seq !== dayRequestSeqRef.current) return;
        setOnline(false);
        setOfflineReason(
          err instanceof Error ? err.message : 'Unable to load static replay dataset.'
        );
      } finally {
        if (seq === dayRequestSeqRef.current) {
          setLoadingDemoDay(false);
        }
      }
    },
    [demoManifest, applyNewState]
  );

  const refreshState = useCallback(async () => {
    if (isSimulatedOffline()) {
      setOnline(false);
      setState(null);
      setOfflineReason(
        'Simulated offline mode (?simulateOffline=1) — telemetry intentionally withheld.'
      );
      return;
    }

    if (isStaticDemo) {
      try {
        const manifest = await loadDemoTimeline();
        setDemoManifest(manifest);
        const total = manifest.days.length;
        const startIdx =
          initialOpts.initialDay1Based !== null
            ? Math.max(0, Math.min(total - 1, initialOpts.initialDay1Based - 1))
            : Math.max(0, Math.min(total - 1, DEFAULT_DEMO_DAY_INDEX));
        await selectDemoDay(startIdx, manifest);
      } catch (err) {
        setOnline(false);
        setState(null);
        setOfflineReason(
          err instanceof Error ? err.message : 'Static demo dataset could not be loaded.'
        );
      }
      return;
    }

    const result = await fetchHudState();
    setOnline(result.online);
    setOfflineReason(result.error);
    if (result.state) {
      applyNewState(result.state);
    } else {
      setState(null);
    }
  }, [isStaticDemo, initialOpts.initialDay1Based, selectDemoDay, applyNewState]);

  useEffect(() => {
    void refreshState();
  }, [refreshState]);

  useEffect(() => {
    if (!isStaticDemo || !demoManifest || !online) return;
    return preloadDemoDays(demoManifest, demoDayIndex);
  }, [isStaticDemo, demoManifest, online]); // eslint-disable-line react-hooks/exhaustive-deps

  // 14-Day timeline auto-play stepping (every 1.4s, loops Day 1 -> Day 14)
  useEffect(() => {
    if (!isStaticDemo || !timelinePlaying || !demoManifest || !online || traceActive) {
      return;
    }
    const total = demoManifest.days.length;
    if (total <= 1) return;

    const timer = window.setInterval(() => {
      setDemoDayIndex((prev) => {
        const next = (prev + 1) % total;
        void selectDemoDay(next, demoManifest);
        return next;
      });
    }, 1400);

    return () => window.clearInterval(timer);
  }, [isStaticDemo, timelinePlaying, demoManifest, online, traceActive, selectDemoDay]);

  const handleSelectDay = useCallback(
    (idx: number) => {
      setTimelinePlaying(false);
      void selectDemoDay(idx);
    },
    [selectDemoDay]
  );

  const handlePrevDay = useCallback(() => {
    if (!demoManifest || demoManifest.days.length === 0) return;
    setTimelinePlaying(false);
    const total = demoManifest.days.length;
    const prev = (demoDayIndex - 1 + total) % total;
    void selectDemoDay(prev);
  }, [demoManifest, demoDayIndex, selectDemoDay]);

  const handleNextDay = useCallback(() => {
    if (!demoManifest || demoManifest.days.length === 0) return;
    setTimelinePlaying(false);
    const total = demoManifest.days.length;
    const next = (demoDayIndex + 1) % total;
    void selectDemoDay(next);
  }, [demoManifest, demoDayIndex, selectDemoDay]);

  const handleToggleTimelinePlay = useCallback(() => {
    if (!demoManifest || demoManifest.days.length === 0) return;
    setTimelinePlaying((wasPlaying) => {
      const nextPlaying = !wasPlaying;
      if (nextPlaying && demoDayIndex >= demoManifest.days.length - 1) {
        void selectDemoDay(0, demoManifest);
      }
      return nextPlaying;
    });
  }, [demoManifest, demoDayIndex, selectDemoDay]);

  // Key 6 / TopBar 6 Trace -> toggle Trace Playlist (Right) + Origin->Dest TraceDeck (Bottom)
  const handleToggleTrace = useCallback(() => {
    setTraceActive((prev) => {
      if (prev) {
        stageHandleRef.current?.resetCamera();
        return false;
      }
      setTimelinePlaying(false);
      setRailOpen(true);
      setRiverCollapsed(false);
      const hops = buildTraceTheatreHops(state, traceSourceFilter, traceTimeWindow);
      const firstOtelIdx = hops.findIndex((h) => h.isOtel && h.isCrossRepo);
      const fallbackOtel = hops.findIndex((h) => h.isOtel);
      setTraceStepIndex(firstOtelIdx >= 0 ? firstOtelIdx : fallbackOtel >= 0 ? fallbackOtel : 0);
      setTracePaused(false);
      initialHopAppliedRef.current = true;
      return true;
    });
  }, [state, traceSourceFilter, traceTimeWindow]);

  const handleClickTraceArc = useCallback((hopIdx: number) => {
    setTimelinePlaying(false);
    setRailOpen(true);
    setRiverCollapsed(false);
    setTraceStepIndex(hopIdx);
    setTracePaused(false);
    setTraceActive(true);
  }, []);

  const handleExitTrace = useCallback(() => {
    setTraceActive(false);
    stageHandleRef.current?.resetCamera();
  }, []);

  const handleTracePrev = useCallback(() => {
    setTraceStepIndex((prev) => {
      const len = traceTheatreHops.length;
      if (len === 0) return 0;
      return (prev - 1 + len) % len;
    });
  }, [traceTheatreHops.length]);

  const handleTraceNext = useCallback(() => {
    setTraceStepIndex((prev) => {
      const len = traceTheatreHops.length;
      if (len === 0) return 0;
      return (prev + 1) % len;
    });
  }, [traceTheatreHops.length]);

  const handleCycleTraceSpeed = useCallback(() => {
    setTraceSpeed((prev) => {
      const i = TRACE_SPEEDS.indexOf(prev);
      return TRACE_SPEEDS[(i + 1) % TRACE_SPEEDS.length];
    });
  }, []);

  const handleSetTraceSourceFilter = useCallback((src: TraceSourceFilter) => {
    setTraceSourceFilter(src);
    setTraceStepIndex(0);
  }, []);

  const handleSetTraceTimeWindow = useCallback((win: TraceTimeWindow) => {
    setTraceTimeWindow(win);
    setTraceStepIndex(0);
  }, []);

  // Single-click 3D peak / plinth pile -> glide camera + drill Right Rail straight into Peak Microscope
  const handleSelectPeakCanvas = useCallback((repoId: string, pileKind?: PileKind) => {
    setTraceActive(false);
    setSelectedRepoId(repoId);
    setFocusedPile(pileKind ?? null);
    setFocusedRuleId(null);
    setRailOpen(true);
    setRailMode('microscope');
    stageHandleRef.current?.flyToRepo(repoId, false);
  }, []);

  // Double-click 3D peak -> close-up fly + Peak Microscope
  const handleDoubleClickPeakCanvas = useCallback((repoId: string) => {
    setTraceActive(false);
    setSelectedRepoId(repoId);
    setFocusedPile(null);
    setFocusedRuleId(null);
    setRailOpen(true);
    setRailMode('microscope');
    stageHandleRef.current?.flyToRepo(repoId, true);
  }, []);

  // Clicking a repo inside Radar / River / TraceDeck -> Peak Microscope
  const handleInspectRepo = useCallback((repoId: string, ruleId?: string) => {
    setTraceActive(false);
    setSelectedRepoId(repoId);
    setFocusedPile(null);
    setFocusedRuleId(ruleId ?? null);
    setRailOpen(true);
    setRailMode('microscope');
    stageHandleRef.current?.flyToRepo(repoId, false);
  }, []);

  // TopBar Alerts pill -> open/focus Radar Watchlist
  const handleOpenAlerts = useCallback(() => {
    setTraceActive(false);
    setRailMode('radar');
    setRadarTab('watchlist');
    setRailOpen(true);
  }, []);

  const handleReturnToRadar = useCallback(() => {
    setConfirmReset(false);
    setFocusedPile(null);
    setFocusedRuleId(null);
    setRailMode('radar');
    setRailOpen(true);
    stageHandleRef.current?.resetCamera();
  }, []);

  const handleCollapseRail = useCallback(() => {
    setConfirmReset(false);
    setRailOpen(false);
  }, []);

  const handleToggleRail = useCallback(() => {
    setRailOpen((prev) => !prev);
  }, []);

  // Global cockpit hotkeys
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (traceActive) {
        if (e.key === ' ' || e.code === 'Space') {
          e.preventDefault();
          setTracePaused((p) => !p);
          return;
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handleTracePrev();
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          handleTraceNext();
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          handleExitTrace();
          return;
        }
        if (e.key === '6') {
          e.preventDefault();
          handleToggleTrace();
          return;
        }
      } else if (isStaticDemo && !obsMode && demoManifest && online) {
        if (e.key === ' ' || e.code === 'Space') {
          e.preventDefault();
          handleToggleTimelinePlay();
          return;
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handlePrevDay();
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          handleNextDay();
          return;
        }
      }

      if (e.key === '1') setDrapeMode('drift');
      else if (e.key === '2') setDrapeMode('entropy');
      else if (e.key === '3') setDrapeMode('ontology');
      else if (e.key === '4') setDrapeMode('similarity');
      else if (e.key === '5') setShowLinks((prev) => !prev);
      else if (e.key === '6') handleToggleTrace();
      else if (e.key === '0') stageHandleRef.current?.resetCamera();
      else if (e.key === 'f' || e.key === 'F') {
        stageHandleRef.current?.toggleCloseUp(selectedRepoId);
      } else if (e.key === 'Escape') {
        if (railMode === 'microscope') {
          handleReturnToRadar();
        } else {
          stageHandleRef.current?.resetCamera();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    traceActive,
    railMode,
    isStaticDemo,
    obsMode,
    demoManifest,
    online,
    selectedRepoId,
    handleToggleTrace,
    handleExitTrace,
    handleTracePrev,
    handleTraceNext,
    handleToggleTimelinePlay,
    handlePrevDay,
    handleNextDay,
    handleReturnToRadar,
  ]);

  const sortedRepos = useMemo(() => {
    if (!state) return [];
    return [...state.repos].sort(
      (a, b) => b.riskScore - a.riskScore || a.name.localeCompare(b.name)
    );
  }, [state]);

  const selectedRepo: RepoTelemetry | null = useMemo(() => {
    if (!state || state.repos.length === 0) return null;
    return (
      state.repos.find((r) => r.id === selectedRepoId) ??
      state.repos.find((r) => r.id === state.portfolio.highestRiskRepoId) ??
      state.repos[0]
    );
  }, [state, selectedRepoId]);

  const repoVerdicts = useMemo(() => {
    if (!state || !selectedRepo) return [];
    return state.verdicts.filter((v) => v.repoId === selectedRepo.id);
  }, [state, selectedRepo]);

  const repoOtelSpans = useMemo(() => {
    if (!state || !selectedRepo) return [];
    return state.otel.recentSpans.filter((s) => s.repoId === selectedRepo.id);
  }, [state, selectedRepo]);

  const handleToggleMode = async () => {
    const nextMode: AppMode = effectiveMode === 'observe' ? '3am' : 'observe';
    if (isStaticDemo || !online) {
      setLocalMode(nextMode);
      return;
    }
    setConfirmReset(false);
    setBusyAction('mode');
    const res = await postMode(nextMode);
    setReceipt(res.receipt);
    if (res.state) applyNewState(res.state);
    else if (res.ok) await refreshState();
    setBusyAction(null);
  };

  const handleTakeSnapshot = async () => {
    if (isStaticDemo) return;
    setBusyAction('snapshot');
    const res = await postSnapshot();
    setReceipt(res.receipt);
    if (res.state) applyNewState(res.state);
    else if (res.ok) await refreshState();
    setBusyAction(null);
  };

  const handleResetSandbox = async () => {
    if (isStaticDemo) return;
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setConfirmReset(false);
    setBusyAction('reset');
    const res = await postSandboxReset();
    setReceipt(res.receipt);
    if (res.state) applyNewState(res.state, true);
    else if (res.ok) await refreshState();
    setBusyAction(null);
  };

  const handleApplyFix = async (repoId: string, action: string) => {
    if (isStaticDemo) return;
    setBusyAction(action);
    const res = await postSelfcapFix(repoId, action);
    setReceipt(res.receipt);
    if (res.state) applyNewState(res.state);
    else if (res.ok) await refreshState();
    setBusyAction(null);
  };

  const handleQuarantineClone = async (repoId: string) => {
    if (isStaticDemo) return;
    setBusyAction(`quarantine:clone:${repoId}`);
    const res = await postQuarantineClone(repoId);
    setReceipt(res.receipt);
    setQuarantineDiff(null);
    if (res.state) applyNewState(res.state);
    else if (res.ok) await refreshState();
    setBusyAction(null);
  };

  const handleQuarantineFix = async (repoId: string, action: string) => {
    if (isStaticDemo) return;
    setBusyAction(`quarantine:fix:${action}`);
    const res = await postQuarantineFix(repoId, action);
    setReceipt(res.receipt);
    if (res.state) applyNewState(res.state);
    else if (res.ok) await refreshState();
    setBusyAction(null);
  };

  const handleQuarantineDiff = async (repoId: string) => {
    if (isStaticDemo) return;
    setBusyAction(`quarantine:diff:${repoId}`);
    const res = await postQuarantineDiff(repoId);
    setReceipt(res.receipt);
    if (res.ok && res.diff) {
      setQuarantineDiff(res.diff);
    }
    setBusyAction(null);
  };

  const handleQuarantineDiscard = async (repoId: string) => {
    if (isStaticDemo) return;
    setBusyAction(`quarantine:discard:${repoId}`);
    const res = await postQuarantineDiscard(repoId);
    setReceipt(res.receipt);
    setQuarantineDiff(null);
    if (res.state) applyNewState(res.state);
    else if (res.ok) await refreshState();
    setBusyAction(null);
  };

  const handleInjectFault = async (repoId: string, faultType: string) => {
    if (isStaticDemo) return;
    setBusyAction('fault:inject');
    const res = await postFaultAction({ op: 'inject', repoId, faultType });
    setReceipt(res.receipt);
    if (res.state) applyNewState(res.state);
    else if (res.ok) await refreshState();
    setBusyAction(null);
  };

  const handleResolveFault = async (
    repoId: string,
    faultType: string,
    workerStopped: boolean,
    rationale: string
  ) => {
    if (isStaticDemo) return;
    setBusyAction('fault:resolve');
    const res = await postFaultAction({
      op: 'resolve',
      repoId,
      faultType,
      workerStopped,
      rationale,
    });
    setReceipt(res.receipt);
    if (res.state) applyNewState(res.state);
    else if (res.ok) await refreshState();
    setBusyAction(null);
  };

  const handleRecordVerdict = async (params: {
    repoId: string;
    action: string;
    rationale: string;
    supersedesId: number | null;
  }): Promise<boolean> => {
    if (isStaticDemo) return false;
    setBusyAction('verdict');
    const res = await postVerdict(params);
    setReceipt(res.receipt);
    if (res.state) applyNewState(res.state);
    else if (res.ok) await refreshState();
    setBusyAction(null);
    return res.ok;
  };

  const showScrubber = isStaticDemo && !obsMode && online;

  // Live 4-step walkthrough tuned for the v3.0 2-column docked cockpit
  const applyBriefingBeat = useCallback(
    (rawIdx: number) => {
      const idx = Math.max(0, Math.min(BRIEFING_BEATS.length - 1, rawIdx));
      setBriefingStep(idx);
      trackClarityEvent(`briefing:step-${idx + 1}`);

      const lastDay = demoManifest ? demoManifest.days.length - 1 : DEFAULT_DEMO_DAY_INDEX;
      if (idx === 0) {
        setTimelinePlaying(false);
        setTraceActive(false);
        setRailMode('radar');
        setRadarTab('watchlist');
        setRailOpen(true);
        setRiverCollapsed(false);
        setActiveLenses(['pulse']);
        setShowLinks(false);
        setDrapeMode('drift');
        if (isStaticDemo && demoManifest) void selectDemoDay(lastDay);
        stageHandleRef.current?.setHoverBeaconRepoId(null);
        stageHandleRef.current?.resetCamera();
      } else if (idx === 1) {
        setTimelinePlaying(false);
        setTraceActive(false);
        setRailOpen(true);
        setRiverCollapsed(false);
        setShowLinks(false);
        setDrapeMode('drift');
        if (isStaticDemo && demoManifest) void selectDemoDay(lastDay);
        setSelectedRepoId('acme-qa-gate');
        setRailMode('microscope');
        stageHandleRef.current?.setHoverBeaconRepoId(null);
        stageHandleRef.current?.flyToRepo('acme-qa-gate', false);
      } else if (idx === 2) {
        setTimelinePlaying(false);
        setRailOpen(true);
        setRiverCollapsed(false);
        setShowLinks(false);
        setDrapeMode('drift');
        if (isStaticDemo && demoManifest) void selectDemoDay(lastDay);
        const crossIdx = traceTheatreHops.findIndex((h) => h.isCrossRepo && h.isOtel);
        const fallbackCross = traceTheatreHops.findIndex((h) => h.isCrossRepo);
        if (crossIdx >= 0) setTraceStepIndex(crossIdx);
        else if (fallbackCross >= 0) setTraceStepIndex(fallbackCross);
        setTraceSpeed(1);
        setTracePaused(false);
        setTraceActive(true);
        stageHandleRef.current?.setHoverBeaconRepoId(null);
        stageHandleRef.current?.resetCamera();
      } else if (idx === 3) {
        setTimelinePlaying(false);
        setTraceActive(false);
        setRailMode('radar');
        setRadarTab('watchlist');
        setRailOpen(true);
        setShowLinks(false);
        setDrapeMode('drift');
        setRiverCollapsed(false);
        setActiveLenses(['pulse', 'health']);
        if (isStaticDemo && demoManifest) {
          void selectDemoDay(Math.min(5, lastDay));
        }
        stageHandleRef.current?.setHoverBeaconRepoId('rnd-drift-probe');
        stageHandleRef.current?.resetCamera();
      }
    },
    [demoManifest, isStaticDemo, selectDemoDay, traceTheatreHops]
  );

  useEffect(() => {
    if (briefingActive && state && !initialBriefingAppliedRef.current) {
      initialBriefingAppliedRef.current = true;
      applyBriefingBeat(0);
    }
  }, [briefingActive, state, applyBriefingBeat]);

  useEffect(() => {
    const onHashSync = () => {
      const params = getEffectiveSearchParams();
      const b = params.get('briefing');
      if (!obsMode && (b === '1' || b === 'true')) {
        initialBriefingAppliedRef.current = true;
        setBriefingActive(true);
        applyBriefingBeat(0);
      }
    };
    window.addEventListener('hashchange', onHashSync);
    return () => window.removeEventListener('hashchange', onHashSync);
  }, [obsMode, applyBriefingBeat]);

  const handleStartBriefing = useCallback(() => {
    initialBriefingAppliedRef.current = true;
    setBriefingActive(true);
    applyBriefingBeat(0);
  }, [applyBriefingBeat]);

  const handleCloseBriefing = useCallback(() => {
    setTimelinePlaying(false);
    setBriefingActive(false);
    stageHandleRef.current?.setHoverBeaconRepoId(null);
    trackClarityEvent('briefing:closed');
  }, []);

  const showStatusStrip = Boolean(
    !obsMode &&
      (sharedUrlNotice ||
        !online ||
        (isStaticDemo && is3am) ||
        receipt !== null ||
        is3am ||
        (!isStaticDemo && readOnlyExternal))
  );

  const effectiveShowRail = !obsMode && (traceActive || railOpen);
  const effectiveShowRiver = !obsMode || traceActive;
  const effectiveRiverCollapsed = riverCollapsed && !traceActive;
  const ambientTraceActive = Boolean(
    online && !traceActive && !briefingActive && traceTheatreHops.length > 0
  );
  const activeDemoDay =
    isStaticDemo && demoManifest ? demoManifest.days[demoDayIndex] ?? null : null;
  const isLatestDemoDay =
    !demoManifest || demoDayIndex >= Math.max(0, demoManifest.days.length - 1);

  return (
    <div
      className={`cockpit-shell ${showStatusStrip ? 'has-status-strip' : ''}`}
      style={{ '--user-scale': String(textScale) } as React.CSSProperties}
      data-surface="cockpit"
      data-theme={theme}
      data-mode={effectiveMode}
      data-runtime={runtimeMode}
      data-text-scale={String(Math.round(textScale * 100))}
      data-obs={obsMode ? 'true' : undefined}
      data-obs-trace={obsMode && traceActive ? 'true' : undefined}
      data-testid={obsMode ? 'obs-broadcast-shell' : 'cockpit-shell'}
    >
      <TopBar
        state={state}
        online={online}
        runtimeMode={runtimeMode}
        effectiveMode={effectiveMode}
        theme={theme}
        drapeMode={drapeMode}
        showLinks={showLinks}
        traceActive={traceActive}
        railOpen={effectiveShowRail}
        riverCollapsed={effectiveRiverCollapsed}
        briefingActive={briefingActive}
        readOnlyExternal={readOnlyExternal}
        mutationsLocked={mutationsLocked}
        busyAction={busyAction}
        confirmReset={confirmReset}
        shareCopied={sharedUrlNotice !== null}
        textScale={textScale}
        canDecreaseTextScale={textScale > TEXT_SCALE_STEPS[0] + 0.001}
        canIncreaseTextScale={textScale < TEXT_SCALE_STEPS[TEXT_SCALE_STEPS.length - 1] - 0.001}
        onNavigate={onNavigate}
        onSetDrape={setDrapeMode}
        onToggleLinks={() => setShowLinks((prev) => !prev)}
        onToggleTrace={handleToggleTrace}
        onOpenAlerts={handleOpenAlerts}
        onToggleRail={handleToggleRail}
        onToggleRiver={handleToggleRiverCollapse}
        onToggleBriefing={briefingActive ? handleCloseBriefing : handleStartBriefing}
        onToggleMode={() => void handleToggleMode()}
        onToggleTheme={() => setTheme((prev) => (prev === 'graphite' ? 'light' : 'graphite'))}
        onResetCamera={() => stageHandleRef.current?.resetCamera()}
        onShareView={() => void handleShareView()}
        onTakeSnapshot={() => void handleTakeSnapshot()}
        onResetSandbox={() => void handleResetSandbox()}
        onCancelReset={() => setConfirmReset(false)}
        onSetTextScale={setTextScale}
        onDecreaseTextScale={handleDecreaseTextScale}
        onIncreaseTextScale={handleIncreaseTextScale}
        onResetTextScale={handleResetTextScale}
      />

      {showStatusStrip && (
        <div className="status-strip">
          {sharedUrlNotice ? (
            <div className="demo-info-banner" data-testid="share-url-banner" role="status">
              <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                <span className="demo-info-pill">LINK COPIED</span>
                <span>
                  Paste into X, Discord, or Slack: <code>{sharedUrlNotice}</code>
                </span>
              </div>
              <button
                type="button"
                className="ui-fam-c ui-fam-c-close"
                onClick={() => setSharedUrlNotice(null)}
                aria-label="Dismiss link copied notice"
              >
                ×
              </button>
            </div>
          ) : !online ? (
            <div className="offline-banner" data-testid="offline-banner" role="alert">
              <div className="offline-banner-left">
                <span className="offline-pill">OFFLINE · ctx ?</span>
                <span>{offlineReason ?? 'Collector offline — retrying…'}</span>
              </div>
              <button type="button" className="ui-fam-a" onClick={() => void refreshState()}>
                Retry
              </button>
            </div>
          ) : isStaticDemo && is3am ? (
            <div className="demo-lock-banner" data-testid="demo-lock-banner" role="status">
              <span>{DEMO_LOCK_BANNER}</span>
              <button
                type="button"
                className="ui-fam-a"
                onClick={() => setLocalMode('observe')}
              >
                Exit 3 AM
              </button>
            </div>
          ) : (
            <div className="receipt-bar" data-testid="action-receipt" role="status">
              {receipt ? (
                <>
                  <div
                    style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  >
                    <span className={`receipt-status is-${receipt.status}`}>{receipt.status}</span>
                    <span className="mono">{receipt.action}</span>
                    {receipt.intentId != null && (
                      <span className="muted mono"> · intent #{String(receipt.intentId)}</span>
                    )}
                    <span> — {receipt.summary}</span>
                  </div>
                  <button
                    type="button"
                    className="ui-fam-c ui-fam-c-close"
                    onClick={() => setReceipt(null)}
                    aria-label="Clear receipt"
                  >
                    ×
                  </button>
                </>
              ) : (
                <div
                  className="muted small"
                  style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                >
                  <span className="receipt-status is-idle">
                    {is3am ? '3am lock' : 'read-only tier a'}
                  </span>
                  <span>
                    {is3am
                      ? 'Mutations locked in 3 AM posture (HTTP 423 enforced; passive OTLP ingest active).'
                      : 'External workspace mounted read-only (Tier A) — direct writes return HTTP 403; use Tier-B Quarantine to test fixes.'}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <GuidedBriefingOverlay
        active={briefingActive && !obsMode && online}
        stepIndex={briefingStep}
        onStepChange={applyBriefingBeat}
        onClose={handleCloseBriefing}
        onNavigate={onNavigate}
      />

      <main className={`cockpit-grid ${effectiveShowRail ? 'has-rail' : 'is-fullbleed'}`}>
        <section
          className={`instrument-column ${
            effectiveShowRiver ? 'has-pulse' : 'is-map-only'
          } ${effectiveRiverCollapsed ? 'is-river-collapsed' : ''}`}
          data-detent={riverDetent}
          style={
            effectiveShowRiver && !effectiveRiverCollapsed && customRiverHeightPx !== null
              ? ({
                  '--river-h': `clamp(90px, ${customRiverHeightPx}px, calc(100vh - 280px))`,
                } as React.CSSProperties)
              : undefined
          }
        >
          <HoloStage
            state={state}
            online={online}
            offlineReason={offlineReason}
            drapeMode={drapeMode}
            filterMode={filterMode}
            showLinks={showLinks}
            traceActive={traceActive}
            ambientTraceActive={ambientTraceActive}
            traceHops={traceTheatreHops}
            traceStepIndex={traceStepIndex}
            tracePaused={tracePaused}
            traceSpeed={traceSpeed}
            traceSourceFilter={traceSourceFilter}
            traceTimeWindow={traceTimeWindow}
            selectedRepo={selectedRepo}
            inspectingRepo={railMode === 'microscope'}
            mode3am={is3am}
            theme={theme}
            textScale={textScale}
            obsMode={obsMode}
            showRail={effectiveShowRail}
            riverCollapsed={effectiveRiverCollapsed}
            isStaticDemo={isStaticDemo}
            activeDemoDay={activeDemoDay}
            isLatestDemoDay={isLatestDemoDay}
            stageHandleRef={stageHandleRef}
            onSetFilter={setFilterMode}
            onSetTraceSourceFilter={handleSetTraceSourceFilter}
            onSetTraceTimeWindow={handleSetTraceTimeWindow}
            onTraceStepAdvance={setTraceStepIndex}
            onClickTraceArc={handleClickTraceArc}
            onSelectRepo={handleSelectPeakCanvas}
            onDoubleClickRepo={handleDoubleClickPeakCanvas}
            onRetryTelemetry={() => void refreshState()}
            onOpenRail={() => setRailOpen(true)}
            onJumpLatestDay={() => {
              if (demoManifest) handleSelectDay(demoManifest.days.length - 1);
            }}
          />

          {effectiveShowRiver && (
            <ActivityRiver
              state={state}
              online={online}
              activeLenses={activeLenses}
              detent={riverDetent}
              collapsed={effectiveRiverCollapsed}
              selectedRepoId={railMode === 'microscope' ? selectedRepo?.id ?? null : null}
              traceActive={traceActive}
              traceHops={traceTheatreHops}
              traceStepIndex={traceStepIndex}
              tracePaused={tracePaused}
              traceSpeed={traceSpeed}
              showScrubber={showScrubber}
              demoManifest={demoManifest}
              demoDayIndex={demoDayIndex}
              timelinePlaying={timelinePlaying}
              loadingDemoDay={loadingDemoDay}
              onSelectDay={handleSelectDay}
              onPrevDay={handlePrevDay}
              onNextDay={handleNextDay}
              onToggleTimelinePlay={handleToggleTimelinePlay}
              onHoverRepo={handleHoverBeaconRepo}
              onToggleLens={handleToggleLens}
              onSoloLens={handleSoloLens}
              onSetDetent={handleSetRiverDetent}
              onToggleCollapse={handleToggleRiverCollapse}
              customHeightPx={customRiverHeightPx}
              onCustomResizeHeight={handleCustomRiverResize}
              onFocusRepo={handleInspectRepo}
              onInspectFromTrace={handleInspectRepo}
              onNavigate={onNavigate}
            />
          )}
        </section>

        {effectiveShowRail &&
          (traceActive && online ? (
            <TracePlaylistRail
              hops={traceTheatreHops}
              stepIndex={traceStepIndex}
              paused={tracePaused}
              speed={traceSpeed}
              timeWindow={traceTimeWindow}
              onPrev={handleTracePrev}
              onNext={handleTraceNext}
              onTogglePause={() => setTracePaused((p) => !p)}
              onCycleSpeed={handleCycleTraceSpeed}
              onJumpToHop={(i) => setTraceStepIndex(i)}
              onExitTrace={handleExitTrace}
              onNavigate={onNavigate}
            />
          ) : (
            <MicroscopeRail
              state={state}
              online={online}
              runtimeMode={runtimeMode}
              mode={effectiveMode}
              readOnlyExternal={readOnlyExternal}
              mutationsLocked={mutationsLocked}
              busyAction={busyAction}
              sortedRepos={sortedRepos}
              selectedRepo={selectedRepo}
              progressFeed={state?.progressFeed ?? null}
              railMode={railMode}
              radarTab={radarTab}
              focusedPile={focusedPile}
              focusedRuleId={focusedRuleId}
              repoVerdicts={repoVerdicts}
              repoOtelSpans={repoOtelSpans}
              quarantineDiff={quarantineDiff}
              onSetRadarTab={setRadarTab}
              onSelectRepo={handleInspectRepo}
              onShowRadar={handleReturnToRadar}
              onToggleCloseUp={() => stageHandleRef.current?.toggleCloseUp(selectedRepo?.id ?? null)}
              onCollapseRail={handleCollapseRail}
              onNavigate={onNavigate}
              onApplyFix={(id, act) => void handleApplyFix(id, act)}
              onQuarantineClone={(id) => void handleQuarantineClone(id)}
              onQuarantineFix={(id, act) => void handleQuarantineFix(id, act)}
              onQuarantineDiff={(id) => void handleQuarantineDiff(id)}
              onQuarantineDiscard={(id) => void handleQuarantineDiscard(id)}
              onInjectFault={(id, ft) => void handleInjectFault(id, ft)}
              onResolveFault={(id, ft, ws, rat) => void handleResolveFault(id, ft, ws, rat)}
              onRecordVerdict={handleRecordVerdict}
            />
          ))}
      </main>
    </div>
  );
}

export default CockpitView;
