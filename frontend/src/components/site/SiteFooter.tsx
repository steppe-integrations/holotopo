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
                <a href="#/field-guide" onClick={(e) => go(e, 'field-guide')}>
                  Field Guide &amp; Visual Grammar
                </a>
              </li>
              <li>
                <a href="#/handbook" onClick={(e) => go(e, 'handbook')}>
                  B&amp;W Textbook &amp; Agent Self-Grill
                </a>
              </li>
              <li>
                <a href="#/otel" onClick={(e) => go(e, 'otel')}>
                  OpenTelemetry Spec (/otel)
                </a>
              </li>
              <li>
                <a href="#/ontology" onClick={(e) => go(e, 'ontology')}>
                  Applied Ontology Spec (/ontology)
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
            <h3>Machine-Readable &amp; Repo</h3>
            <ul>
              <li>
                <a href="./llms.txt" target="_blank" rel="noreferrer">
                  llms.txt (Agent Index)
                </a>
              </li>
              <li>
                <a href="./field-guide.md" target="_blank" rel="noreferrer">
                  field-guide.md (Field Guide &amp; v2.0 Grammar)
                </a>
              </li>
              <li>
                <a href="./agent-grill.md" target="_blank" rel="noreferrer">
                  agent-grill.md (Self-Grill Protocol)
                </a>
              </li>
              <li>
                <a href="./visual-grammar.md" target="_blank" rel="noreferrer">
                  visual-grammar.md (Shapes, Colors &amp; Arcs)
                </a>
              </li>
              <li>
                <a href="./otel.md" target="_blank" rel="noreferrer">
                  otel.md · Raw OTLP Spec
                </a>
              </li>
              <li>
                <a href="./ontology.md" target="_blank" rel="noreferrer">
                  ontology.md · Raw Ontology Spec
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
