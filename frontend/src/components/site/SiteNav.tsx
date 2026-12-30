import type { AppView } from '../../App';

export interface SiteNavProps {
  currentView: AppView;
  runtimeMode: 'live' | 'static-demo';
  theme: 'light' | 'dark';
  onToggleTheme: (next?: 'light' | 'dark') => void;
  onNavigate: (view: AppView, query?: string) => void;
}

export function SiteNav({
  currentView,
  runtimeMode,
  theme,
  onToggleTheme,
  onNavigate,
}: SiteNavProps) {
  const handleNavClick = (event: React.MouseEvent<HTMLAnchorElement>, view: AppView) => {
    event.preventDefault();
    onNavigate(view);
  };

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
              {runtimeMode === 'live' ? 'Live Local' : 'Public Hub'}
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
            {runtimeMode === 'live' ? 'Live 3D Cockpit' : 'Live 3D Demo'}
          </a>
          <a
            href="#/field-guide"
            className={`site-nav-link ${currentView === 'field-guide' ? 'is-active' : ''}`}
            aria-current={currentView === 'field-guide' ? 'page' : undefined}
            onClick={(e) => handleNavClick(e, 'field-guide')}
          >
            Field Guide
          </a>
          <a
            href="#/handbook"
            className={`site-nav-link ${currentView === 'handbook' ? 'is-active' : ''}`}
            aria-current={currentView === 'handbook' ? 'page' : undefined}
            onClick={(e) => handleNavClick(e, 'handbook')}
          >
            Textbook
          </a>
          <a
            href="#/otel"
            className={`site-nav-link ${currentView === 'otel' ? 'is-active' : ''}`}
            aria-current={currentView === 'otel' ? 'page' : undefined}
            onClick={(e) => handleNavClick(e, 'otel')}
          >
            OTel
          </a>
          <a
            href="#/ontology"
            className={`site-nav-link ${currentView === 'ontology' ? 'is-active' : ''}`}
            aria-current={currentView === 'ontology' ? 'page' : undefined}
            onClick={(e) => handleNavClick(e, 'ontology')}
          >
            Ontology
          </a>
          <a
            href="#/builder"
            className={`site-nav-link ${currentView === 'builder' ? 'is-active' : ''}`}
            aria-current={currentView === 'builder' ? 'page' : undefined}
            onClick={(e) => handleNavClick(e, 'builder')}
          >
            Builder
          </a>
          <a
            href="#/guide"
            className={`site-nav-link ${currentView === 'guide' ? 'is-active' : ''}`}
            aria-current={currentView === 'guide' ? 'page' : undefined}
            onClick={(e) => handleNavClick(e, 'guide')}
          >
            Guide
          </a>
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
