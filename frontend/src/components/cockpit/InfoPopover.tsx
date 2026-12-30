import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { VISUAL_GRAMMAR_TOPICS } from '../../data/visualGrammarRegistry';
import type { GrammarTopicId } from '../../data/visualGrammarRegistry';
import type { AppView } from '../../types';

interface InfoPopoverProps {
  topicId: GrammarTopicId;
  buttonLabel?: string;
  align?: 'left' | 'right' | 'up-left' | 'up-right';
  compact?: boolean;
  inDock?: boolean;
  onOpenFieldGuide?: (view: AppView, query?: string) => void;
}

interface PopoverCoords {
  top?: number;
  bottom?: number;
  left: number;
  maxHeight: number;
}

const VIEWPORT_MARGIN = 12;

function InfoIconSvg() {
  return (
    <svg
      className="info-icon-svg"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="10" cy="10" r="8" />
      <line x1="10" y1="9" x2="10" y2="14" />
      <circle cx="10" cy="6.25" r="0.65" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function InfoPopover({
  topicId,
  buttonLabel,
  align = 'right',
  compact = true,
  inDock = false,
  onOpenFieldGuide,
}: InfoPopoverProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [foldoutOpen, setFoldoutOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const topic = VISUAL_GRAMMAR_TOPICS[topicId];

  const computeCoords = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn || typeof window === 'undefined') return;

    const rect = btn.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const topStrip = document.querySelector('[data-testid="top-strip"]');
    const topClearance = topStrip
      ? Math.ceil(topStrip.getBoundingClientRect().bottom) + 8
      : 64;

    const measuredW = panelRef.current?.offsetWidth ?? 0;
    const panelW =
      measuredW > 0
        ? Math.min(measuredW, vw - VIEWPORT_MARGIN * 2)
        : Math.min(400, vw - VIEWPORT_MARGIN * 2);

    const preferLeft = align === 'left' || align === 'up-left';
    let left = preferLeft ? rect.left : rect.right - panelW;
    left = Math.max(VIEWPORT_MARGIN, Math.min(vw - panelW - VIEWPORT_MARGIN, left));

    const preferUp = align === 'up-left' || align === 'up-right';
    const spaceAbove = Math.max(160, rect.top - topClearance - 8);
    const spaceBelow = Math.max(160, vh - rect.bottom - VIEWPORT_MARGIN - 8);
    const measuredH = panelRef.current?.scrollHeight ?? 300;
    const needH = Math.min(measuredH, 540);

    const placeAbove =
      (preferUp && spaceAbove >= Math.min(needH, 260)) ||
      (!preferUp && spaceBelow < Math.min(needH, 260) && spaceAbove > spaceBelow);

    if (placeAbove) {
      setCoords({
        bottom: Math.max(VIEWPORT_MARGIN, vh - rect.top + 8),
        left,
        maxHeight: spaceAbove,
      });
    } else {
      setCoords({
        top: Math.max(topClearance, rect.bottom + 8),
        left,
        maxHeight: spaceBelow,
      });
    }
  }, [align]);

  useLayoutEffect(() => {
    if (!open) {
      setFoldoutOpen(false);
      return;
    }
    const shell = wrapRef.current?.closest('.cockpit-shell') as HTMLElement | null;
    setPortalHost(shell ?? document.body);
    computeCoords();
  }, [open, computeCoords]);

  // Second pass once portal mounts / resizes so exact measured offsetWidth & offsetHeight clamp 0px bleed
  useLayoutEffect(() => {
    if (!open || !panelRef.current) return;
    computeCoords();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => computeCoords());
    ro.observe(panelRef.current);
    return () => ro.disconnect();
  }, [open, portalHost, foldoutOpen, computeCoords]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (wrapRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen(false);
      }
    };
    const onViewportChange = () => computeCoords();

    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onViewportChange);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onViewportChange);
    };
  }, [open, computeCoords]);

  if (!topic) return null;

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(topic.customizePrompt);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = topic.customizePrompt;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 3200);
  };

  const panelNode =
    open && portalHost && coords ? (
      <div
        ref={panelRef}
        className={`info-pop-panel ${foldoutOpen ? 'is-expanded' : ''}`}
        data-testid={`info-panel-${topicId}`}
        role="dialog"
        aria-label={topic.title}
        style={{
          position: 'fixed',
          left: `${Math.round(coords.left)}px`,
          top: coords.top !== undefined ? `${Math.round(coords.top)}px` : undefined,
          bottom: coords.bottom !== undefined ? `${Math.round(coords.bottom)}px` : undefined,
          maxHeight: foldoutOpen ? `${Math.round(coords.maxHeight)}px` : undefined,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="info-pop-head">
          <span className="info-pop-eyebrow">{topic.eyebrow}</span>
          <div className="ui-fam-c-group">
            <button
              type="button"
              className="ui-fam-c ui-fam-c-close"
              aria-label="Close visual key"
              title="Close (Esc)"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </div>
        </div>

        <h4 className="info-pop-title">{topic.title}</h4>

        <dl className="info-pop-glance-list">
          <div className="info-pop-glance-row">
            <dt>WHAT IT SHOWS</dt>
            <dd>{topic.glanceWhat}</dd>
          </div>
          <div className="info-pop-glance-row">
            <dt>WHY IT HELPS</dt>
            <dd>{topic.glanceWhy}</dd>
          </div>
          <div className="info-pop-glance-row">
            <dt>TRY THIS</dt>
            <dd>{topic.glanceTry}</dd>
          </div>
        </dl>

        <details
          className="info-pop-foldout"
          data-testid={`info-foldout-${topicId}`}
          open={foldoutOpen}
          onToggle={(e) => {
            const isNowOpen = (e.currentTarget as HTMLDetailsElement).open;
            setFoldoutOpen(isNowOpen);
            window.requestAnimationFrame(() => computeCoords());
          }}
        >
          <summary className="info-pop-foldout-summary">
            <span className="info-foldout-caret" aria-hidden="true">
              {foldoutOpen ? '▾' : '▸'}
            </span>
            <span>Customize &amp; Source Code</span>
          </summary>

          <div className="info-pop-foldout-body">
            <div className="info-pop-section">
              <div className="info-pop-subhead">BASE CONFIGURATION</div>
              <div className="info-pop-config-grid">
                {topic.baseConfig.map((cfg) => (
                  <div key={cfg.key} className="info-pop-cfg-row">
                    <code className="mono">{cfg.key}</code>
                    <span className="info-pop-cfg-val mono">{cfg.defaultVal}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="info-pop-section">
              <div className="info-pop-subhead">CUSTOMIZE WITH YOUR AI AGENT</div>
              <div className="info-pop-prompt-box">
                <p className="info-pop-prompt-text">{topic.customizePrompt}</p>
                <button
                  type="button"
                  className="ui-fam-a is-primary info-pop-copy-btn"
                  data-testid={`info-copy-${topicId}`}
                  onClick={() => void handleCopyPrompt()}
                >
                  {copied ? 'Copied — paste into your coding agent' : 'Copy Agent Prompt'}
                </button>
              </div>
            </div>

            <div className="info-pop-footer">
              <div className="info-pop-repo-links">
                {topic.repoLinks.map((lnk) => (
                  <a
                    key={lnk.path}
                    href={lnk.url}
                    target="_blank"
                    rel="noreferrer"
                    className="info-pop-link mono"
                  >
                    {lnk.label} ↗
                  </a>
                ))}
              </div>
              {onOpenFieldGuide && (
                <button
                  type="button"
                  className="ui-fam-a info-pop-guide-btn"
                  onClick={() => {
                    setOpen(false);
                    onOpenFieldGuide('handbook');
                  }}
                >
                  Technical Manual →
                </button>
              )}
            </div>
          </div>
        </details>
      </div>
    ) : null;

  return (
    <div className="info-pop-wrap" ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`ui-fam-c ui-fam-c-info ${inDock ? 'is-dock-info' : ''} ${
          compact ? 'is-compact' : ''
        } ${open ? 'is-active' : ''}`}
        data-testid={`info-btn-${topicId}`}
        aria-expanded={open}
        aria-label={`Visual key: ${topic.eyebrow}`}
        title={`Visual key: ${topic.title}`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        <InfoIconSvg />
        {buttonLabel && <span>{buttonLabel}</span>}
      </button>

      {panelNode && portalHost ? createPortal(panelNode, portalHost) : null}
    </div>
  );
}
