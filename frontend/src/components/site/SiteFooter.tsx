import type { AppView } from '../../App';

export interface SiteFooterProps {
  onNavigate: (view: AppView, query?: string) => void;
}

export function SiteFooter({ onNavigate }: SiteFooterProps) {
  const go = (event: React.MouseEvent<HTMLAnchorElement>, view: AppView) => {
    event.preventDefault();
    onNavigate(view);
  };

  return (
    <footer className="site-footer">
      <div className="site-container site-footer-inner">
        <div className="site-footer-brand">
          <div className="site-footer-mark">
            <span className="site-brand-dot" aria-hidden="true" />
            <strong>HOLOTOPO</strong>
            <span className="site-footer-badge">APACHE 2.0</span>
          </div>
          <p>
            Live 3D relief map for multi-repo workspaces and AI agents. Local-only,
            read-only by default, zero GPU contention.
          </p>
          <p className="site-footer-attribution">
            Published by{' '}
            <a
              href="https://steppeintegrations.com"
              target="_blank"
              rel="noreferrer"
            >
              Steppe Integrations
            </a>{' '}
            · Created by{' '}
            <a
              href="https://steppeintegrations.com/about/"
              target="_blank"
              rel="noreferrer"
            >
              Derek Ciula
            </a>
          </p>
        </div>

        <div className="site-footer-cols">
          <div className="site-footer-col">
            <h3>Explore</h3>
            <ul>
              <li>
                <a href="#/" onClick={(e) => go(e, 'landing')}>
                  Overview
                </a>
              </li>
              <li>
                <a href="#/demo" onClick={(e) => go(e, 'demo')}>
                  Try It (Live 3D Map)
                </a>
              </li>
              <li>
                <a href="#/builder" onClick={(e) => go(e, 'builder')}>
                  Set It Up (Builder)
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/steppe-integrations/holotopo"
                  target="_blank"
                  rel="noreferrer"
                >
                  GitHub Repository
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/steppe-integrations/holotopo/blob/main/LICENSE"
                  target="_blank"
                  rel="noreferrer"
                >
                  Apache 2.0 License
                </a>
              </li>
            </ul>
          </div>

          <div className="site-footer-col">
            <h3>Reference</h3>
            <ul>
              <li>
                <a
                  href="#/handbook"
                  data-testid="landing-open-handbook"
                  onClick={(e) => go(e, 'handbook')}
                >
                  Technical Manual
                </a>
              </li>
              <li>
                <a href="#/guide" onClick={(e) => go(e, 'guide')}>
                  Setup Checklist &amp; OBS
                </a>
              </li>
              <li>
                <a
                  href="#/otel"
                  data-testid="landing-open-otel"
                  onClick={(e) => go(e, 'otel')}
                >
                  OTel Spec
                </a>
              </li>
              <li>
                <a
                  href="#/ontology"
                  data-testid="landing-open-ontology"
                  onClick={(e) => go(e, 'ontology')}
                >
                  Ontology Spec
                </a>
              </li>
              <li>
                <a href="./llms.txt" target="_blank" rel="noreferrer">
                  llms.txt
                </a>
              </li>
              <li>
                <a href="./agent-grill.md" target="_blank" rel="noreferrer">
                  agent-grill.md
                </a>
              </li>
              <li>
                <a href="./visual-grammar.md" target="_blank" rel="noreferrer">
                  visual-grammar.md
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
