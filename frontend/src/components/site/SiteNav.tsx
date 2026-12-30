import { useEffect, useRef, useState } from 'react';
import type { AppView } from '../../App';

export interface SiteNavProps {
  currentView: AppView;
  runtimeMode: 'live' | 'static-demo';
  theme: 'light' | 'dark';
  onToggleTheme: (next?: 'light' | 'dark') => void;
  onNavigate: (view: AppView, query?: string) => void;
}

const REFERENCE_VIEWS: ReadonlySet<AppView> = new Set([
  'handbook',
  'guide',
  'otel',
  'ontology',
]);

export function SiteNav({
  currentView,
  runtimeMode,
  theme,
  onToggleTheme,
  onNavigate,
}: SiteNavProps) {
  const [refOpen, setRefOpen] = useState(false);
  const refWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!refOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (refWrapRef.current && !refWrapRef.current.contains(event.target as Node)) {
        setRefOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setRefOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [refOpen]);

  const handleNavClick = (event: React.MouseEvent<HTMLAnchorElement>, view: AppView) => {
    event.preventDefault();
    setRefOpen(false);
    onNavigate(view);
  };

  const isRefActive = REFERENCE_VIEWS.has(currentView);

  return (
    <header className="site-nav">
      <div className="site-nav-inner">
        <a
          href="#/"
          className="site-brand"
          onClick={(e) => handleNavClick(e, 'landing')}
        >
          <span className="site-brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
              <path
                d="M3 18L9 7L13.5 13.5L16.5 9L21 18H3Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <circle cx="9" cy="7" r="1.8" fill="currentColor" />
            </svg>
          </span>
          <span className="site-brand-text">
            <strong>HoloTopo</strong>
            <span className="site-brand-sub">
              {runtimeMode === 'live' ? 'Live Local' : '3D Repo Map'}
            </span>
          </span>
        </a>

        <nav className="site-nav-links" aria-label="Primary navigation">
          <a
            href="#/"
            className={`site-nav-link ${currentView === 'landing' ? 'is-active' : ''}`}
            aria-current={currentView === 'landing' ? 'page' : undefined}
            onClick={(e) => handleNavClick(e, 'landing')}
          >
            Overview
          </a>
          <a
            href="#/demo"
            className={`site-nav-link ${currentView === 'demo' ? 'is-active' : ''}`}
            aria-current={currentView === 'demo' ? 'page' : undefined}
            onClick={(e) => handleNavClick(e, 'demo')}
          >
            Try It
          </a>
          <a
            href="#/builder"
            className={`site-nav-link ${currentView === 'builder' ? 'is-active' : ''}`}
            aria-current={currentView === 'builder' ? 'page' : undefined}
            onClick={(e) => handleNavClick(e, 'builder')}
          >
            Set It Up
          </a>

          <div className="site-ref-wrap" ref={refWrapRef}>
            <button
              type="button"
              className={`site-nav-link site-ref-trigger ${isRefActive || refOpen ? 'is-active' : ''}`}
              aria-expanded={refOpen}
              aria-haspopup="menu"
              data-testid="site-ref-btn"
              onClick={() => setRefOpen((open) => !open)}
            >
              Reference <span aria-hidden="true">▾</span>
            </button>

            {refOpen ? (
              <div
                className="site-ref-menu"
                role="menu"
                aria-label="Technical reference"
                data-testid="site-ref-menu"
              >
                <a
                  href="#/handbook"
                  role="menuitem"
                  className={`site-ref-item ${currentView === 'handbook' ? 'is-active' : ''}`}
                  onClick={(e) => handleNavClick(e, 'handbook')}
                >
                  <strong>Technical Manual</strong>
                  <span>Cold start, hotkeys, and agent self-grill</span>
                </a>
                <a
                  href="#/guide"
                  role="menuitem"
                  className={`site-ref-item ${currentView === 'guide' ? 'is-active' : ''}`}
                  onClick={(e) => handleNavClick(e, 'guide')}
                >
                  <strong>Setup Checklist &amp; OBS</strong>
                  <span>Cutover checklist, 16:9 overlays, rollback</span>
                </a>
                <a
                  href="#/otel"
                  role="menuitem"
                  className={`site-ref-item ${currentView === 'otel' ? 'is-active' : ''}`}
                  onClick={(e) => handleNavClick(e, 'otel')}
                >
                  <strong>OpenTelemetry Spec</strong>
                  <span>OTLP/HTTP JSON wire contract &amp; validator</span>
                </a>
                <a
                  href="#/ontology"
                  role="menuitem"
                  className={`site-ref-item ${currentView === 'ontology' ? 'is-active' : ''}`}
                  onClick={(e) => handleNavClick(e, 'ontology')}
                >
                  <strong>Ontology Spec</strong>
                  <span>Practice rules, lifecycles &amp; governance markers</span>
                </a>

                <hr className="site-ref-sep" />

                <div className="site-ref-raw-label">Raw plain-text specs</div>
                <div className="site-ref-raw-row">
                  <a
                    href="./llms.txt"
                    target="_blank"
                    rel="noreferrer"
                    role="menuitem"
                    className="site-ref-raw"
                    onClick={() => setRefOpen(false)}
                  >
                    llms.txt ↗
                  </a>
                  <a
                    href="./agent-grill.md"
                    target="_blank"
                    rel="noreferrer"
                    role="menuitem"
                    className="site-ref-raw"
                    onClick={() => setRefOpen(false)}
                  >
                    agent-grill.md ↗
                  </a>
                  <a
                    href="./visual-grammar.md"
                    target="_blank"
                    rel="noreferrer"
                    role="menuitem"
                    className="site-ref-raw"
                    onClick={() => setRefOpen(false)}
                  >
                    visual-grammar.md ↗
                  </a>
                </div>
              </div>
            ) : null}
          </div>
        </nav>

        <div className="site-nav-actions">
          <div
            className="site-theme-switch"
            role="group"
            aria-label="Color theme"
            data-testid="site-theme-toggle"
          >
            <button
              type="button"
              className={`site-theme-opt ${theme === 'light' ? 'is-active' : ''}`}
              aria-pressed={theme === 'light'}
              onClick={() => onToggleTheme('light')}
              data-testid="theme-opt-light"
            >
              ☀ Light
            </button>
            <button
              type="button"
              className={`site-theme-opt ${theme === 'dark' ? 'is-active' : ''}`}
              aria-pressed={theme === 'dark'}
              onClick={() => onToggleTheme('dark')}
              data-testid="theme-opt-dark"
            >
              ☾ Dark
            </button>
          </div>
          <a
            href="https://github.com/steppe-integrations/holotopo"
            target="_blank"
            rel="noreferrer"
            className="site-btn site-btn-ghost site-btn-sm"
          >
            GitHub
          </a>
        </div>
      </div>
    </header>
  );
}
