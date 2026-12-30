import type { AppView } from '../../App';

export interface SiteFooterProps {
  onNavigate: (view: AppView) => void;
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
          <strong>HoloTopo</strong>
          <p>
            Open-source 3D holographic topography, Trace Theatre, and modular onboarding
            cockpit for multi-repository estates. MIT Licensed.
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
                <a href="#/demo" onClick={(e) => go(e, 'demo')}>
                  Live 3D Demo (14-Day Replay)
                </a>
              </li>
              <li>
                <a href="#/builder" onClick={(e) => go(e, 'builder')}>
                  À La Carte Feature Builder
                </a>
              </li>
              <li>
                <a href="#/guide" onClick={(e) => go(e, 'guide')}>
                  Interactive Cutover Guide
                </a>
              </li>
            </ul>
          </div>

          <div className="site-footer-col">
            <h3>Repository &amp; Docs</h3>
            <ul>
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
                  href="https://github.com/steppe-integrations/holotopo/blob/main/docs/ARCHITECTURE.md"
                  target="_blank"
                  rel="noreferrer"
                >
                  Architecture &amp; Contracts
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/steppe-integrations/holotopo/blob/main/docs/EXTENDING.md"
                  target="_blank"
                  rel="noreferrer"
                >
                  OTLP &amp; Progress Feed Contracts
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/steppe-integrations/holotopo/blob/main/LICENSE"
                  target="_blank"
                  rel="noreferrer"
                >
                  MIT License
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
