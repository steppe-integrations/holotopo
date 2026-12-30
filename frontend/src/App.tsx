import { useCallback, useEffect, useMemo, useState } from 'react';
import { resolveRuntimeMode } from './api';
import { CockpitView } from './components/cockpit/CockpitView';
import { SiteFooter } from './components/site/SiteFooter';
import { SiteNav } from './components/site/SiteNav';
import { BuilderPage } from './pages/BuilderPage';
import { FieldGuidePage } from './pages/FieldGuidePage';
import { GuidePage } from './pages/GuidePage';
import { HandbookPage } from './pages/HandbookPage';
import { LandingPage } from './pages/LandingPage';
import { OntologySpecPage } from './pages/OntologySpecPage';
import { OtelSpecPage } from './pages/OtelSpecPage';
import { setClarityTag, trackClarityEvent } from './utils/analytics';
import type { AppView } from './types';

export type { AppView };

const SITE_THEME_KEY = 'holotopo-site-theme-v1';

const ROUTE_ALIASES: Record<string, AppView> = {
  landing: 'landing',
  home: 'landing',
  demo: 'demo',
  cockpit: 'demo',
  'field-guide': 'field-guide',
  fieldguide: 'field-guide',
  overview: 'field-guide',
  handbook: 'handbook',
  textbook: 'handbook',
  grill: 'handbook',
  otel: 'otel',
  ontology: 'ontology',
  builder: 'builder',
  guide: 'guide',
};

function parseRouteToken(token: string): AppView | null {
  const clean = token.trim().toLowerCase().replace(/^\/+|\/+$/g, '');
  if (!clean) return null;
  return ROUTE_ALIASES[clean] ?? null;
}

function resolveViewFromLocation(
  runtimeMode: 'live' | 'static-demo',
  fallbackView?: AppView
): AppView {
  const searchParams = new URLSearchParams(window.location.search);

  // 1. ?obs=1 always opens the chrome-stripped 3D Cockpit immediately
  if (searchParams.get('obs') === '1') {
    return 'demo';
  }

  // 2. Explicit ?view= override
  const viewParam = searchParams.get('view');
  if (viewParam) {
    const parsed = parseRouteToken(viewParam);
    if (parsed) return parsed;
  }

  // 3. Hash routing: #/, #/demo, #/cockpit, #/builder, #/guide, #/landing
  const rawHash = window.location.hash || '';
  if (rawHash) {
    const withoutHash = rawHash.slice(1);
    const [hashPath, hashQuery] = withoutHash.split('?');
    if (hashQuery) {
      const hashParams = new URLSearchParams(hashQuery);
      if (hashParams.get('obs') === '1') return 'demo';
    }
    if (withoutHash.startsWith('/')) {
      const seg = hashPath.split('/').filter(Boolean)[0] ?? '';
      if (!seg) {
        return runtimeMode === 'live' ? 'demo' : 'landing';
      }
      const parsed = parseRouteToken(seg);
      if (parsed) return parsed;
    } else {
      const exactRoute = parseRouteToken(hashPath);
      if (exactRoute) return exactRoute;
      // Non-route in-page section anchor (e.g. #out-manifest): keep current view
      if (fallbackView) return fallbackView;
    }
  }

  // 4. Pathname routing (e.g., /demo, /builder, /guide or /holotopo/builder)
  const pathSegments = window.location.pathname.split('/').filter(Boolean);
  if (pathSegments.length > 0) {
    const lastSegment = pathSegments[pathSegments.length - 1];
    const parsed = parseRouteToken(lastSegment);
    if (parsed) return parsed;
  }

  // 5. Default root view per runtime mode
  return runtimeMode === 'live' ? 'demo' : 'landing';
}

function readInitialSiteTheme(): 'light' | 'dark' {
  try {
    const saved = window.localStorage.getItem(SITE_THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore restricted storage
  }
  return 'light';
}

export function App() {
  const runtimeMode = useMemo(() => resolveRuntimeMode(), []);
  const [view, setView] = useState<AppView>(() => resolveViewFromLocation(runtimeMode));
  const [siteTheme, setSiteTheme] = useState<'light' | 'dark'>(() => readInitialSiteTheme());

  // Sync <html data-surface> and <html data-site-theme> so CSS never clashes
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-surface', view === 'demo' ? 'cockpit' : 'site');
    root.setAttribute('data-site-theme', siteTheme);
    setClarityTag('holotopo_view', view);
    trackClarityEvent(`view:${view}`);
  }, [view, siteTheme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SITE_THEME_KEY, siteTheme);
    } catch {
      // Ignore restricted storage
    }
  }, [siteTheme]);

  useEffect(() => {
    const syncFromUrl = () => {
      setView((current) => resolveViewFromLocation(runtimeMode, current));
    };
    window.addEventListener('hashchange', syncFromUrl);
    window.addEventListener('popstate', syncFromUrl);
    return () => {
      window.removeEventListener('hashchange', syncFromUrl);
      window.removeEventListener('popstate', syncFromUrl);
    };
  }, [runtimeMode]);

  const handleNavigate = useCallback(
    (nextView: AppView, query?: string) => {
      const url = new URL(window.location.href);
      // Clear stale ?view= override so navigation sticks cleanly
      if (url.searchParams.has('view')) {
        url.searchParams.delete('view');
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      }

      const baseHash =
        nextView === 'landing'
          ? runtimeMode === 'live'
            ? '#/landing'
            : '#/'
          : `#/${nextView}`;
      const cleanQuery = query ? query.replace(/^\?/, '') : '';
      const targetHash = cleanQuery ? `${baseHash}?${cleanQuery}` : baseHash;

      // Update hash BEFORE setView so CockpitView reads deep-link query params on initial mount
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }

      setView(nextView);

      if (nextView !== 'demo') {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }
    },
    [runtimeMode]
  );

  const handleToggleSiteTheme = useCallback((next?: 'light' | 'dark') => {
    setSiteTheme((prev) => {
      const target = next ?? (prev === 'dark' ? 'light' : 'dark');
      trackClarityEvent(`theme:${target}`);
      return target;
    });
  }, []);

  if (view === 'demo') {
    return <CockpitView runtimeMode={runtimeMode} onNavigate={handleNavigate} />;
  }

  return (
    <div className="site-shell">
      <SiteNav
        currentView={view}
        runtimeMode={runtimeMode}
        theme={siteTheme}
        onToggleTheme={handleToggleSiteTheme}
        onNavigate={handleNavigate}
      />

      {view === 'landing' ? (
        <LandingPage runtimeMode={runtimeMode} onNavigate={handleNavigate} />
      ) : null}
      {view === 'field-guide' ? <FieldGuidePage onNavigate={handleNavigate} /> : null}
      {view === 'handbook' ? (
        <HandbookPage runtimeMode={runtimeMode} onNavigate={handleNavigate} />
      ) : null}
      {view === 'otel' ? <OtelSpecPage onNavigate={handleNavigate} /> : null}
      {view === 'ontology' ? <OntologySpecPage onNavigate={handleNavigate} /> : null}
      {view === 'builder' ? <BuilderPage /> : null}
      {view === 'guide' ? (
        <GuidePage runtimeMode={runtimeMode} onNavigate={handleNavigate} />
      ) : null}

      <SiteFooter onNavigate={handleNavigate} />
    </div>
  );
}

export default App;
