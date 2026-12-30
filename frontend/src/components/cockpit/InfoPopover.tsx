import { useEffect, useRef, useState } from 'react';
import { VISUAL_GRAMMAR_TOPICS } from '../../data/visualGrammarRegistry';
import type { GrammarTopicId } from '../../data/visualGrammarRegistry';
import type { AppView } from '../../types';

interface InfoPopoverProps {
  topicId: GrammarTopicId;
  buttonLabel?: string;
  align?: 'left' | 'right' | 'up-left' | 'up-right';
  compact?: boolean;
  onOpenFieldGuide?: (view: AppView, query?: string) => void;
}

export function InfoPopover({
  topicId,
  buttonLabel,
  align = 'right',
  compact = true,
  onOpenFieldGuide,
}: InfoPopoverProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const topic = VISUAL_GRAMMAR_TOPICS[topicId];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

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

  return (
    <div className="info-pop-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`info-trigger-btn ${compact ? 'is-compact' : ''} ${open ? 'is-open' : ''}`}
        data-testid={`info-btn-${topicId}`}
        aria-expanded={open}
        aria-label={`Info: ${topic.eyebrow}`}
        title={`Info: ${topic.title} — meaning, base config & GitHub source`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        <span className="info-glyph" aria-hidden="true">
          i
        </span>
        {buttonLabel && <span>{buttonLabel}</span>}
      </button>

      {open && (
        <div
          className={`info-pop-panel align-${align}`}
          data-testid={`info-panel-${topicId}`}
          role="dialog"
          aria-label={topic.title}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="info-pop-head">
            <span className="info-pop-eyebrow mono">{topic.eyebrow}</span>
            <button
              type="button"
              className="info-pop-close"
              aria-label="Close info"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </div>

          <h4 className="info-pop-title">{topic.title}</h4>
          <p className="info-pop-lead">{topic.whatYouSee}</p>
          <p className="info-pop-why">{topic.whyItMatters}</p>

          <div className="info-pop-section">
            <div className="info-pop-subhead mono">HOW TO READ &amp; TRACE IT</div>
            <ul className="info-pop-list">
              {topic.howToTraceOrUse.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>

          <div className="info-pop-section">
            <div className="info-pop-subhead mono">BASE CONFIGURATION</div>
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
            <div className="info-pop-subhead mono">CUSTOMIZE WITH YOUR AI AGENT</div>
            <div className="info-pop-prompt-box">
              <p className="info-pop-prompt-text">{topic.customizePrompt}</p>
              <button
                type="button"
                className="ctrl-btn is-primary"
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
                className="info-pop-guide-btn mono"
                onClick={() => {
                  setOpen(false);
                  onOpenFieldGuide('field-guide', `topic=${topicId}`);
                }}
              >
                Full Field Guide →
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
