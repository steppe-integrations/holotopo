import { useState } from 'react';
import { trackClarityEvent } from '../../utils/analytics';

export interface CopyBlockProps {
  text: string;
  label?: string;
  copyButtonLabel?: string;
  nextStepMessage: string;
  variant?: 'cmd' | 'block';
  testId?: string;
  secondaryAction?: {
    label: string;
    onClick: () => void;
    testId?: string;
  };
}

async function writeToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function CopyBlock({
  text,
  label,
  copyButtonLabel = 'Copy',
  nextStepMessage,
  variant = 'block',
  testId,
  secondaryAction,
}: CopyBlockProps) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'fallback'>('idle');

  const handleCopy = async () => {
    const ok = await writeToClipboard(text);
    setStatus(ok ? 'copied' : 'fallback');
    if (ok && testId) {
      trackClarityEvent(`copy:${testId}`);
    }
  };

  if (variant === 'cmd') {
    return (
      <div className="site-copy-cmd-wrap">
        {label ? <div className="site-copy-label">{label}</div> : null}
        <div className="site-copy-cmd-row">
          <code className="site-copy-cmd-code">{text}</code>
          <div className="site-copy-actions">
            {secondaryAction ? (
              <button
                type="button"
                className="site-btn site-btn-secondary site-btn-sm"
                onClick={secondaryAction.onClick}
                data-testid={secondaryAction.testId}
              >
                {secondaryAction.label}
              </button>
            ) : null}
            <button
              type="button"
              className="site-btn site-btn-primary site-btn-sm"
              onClick={handleCopy}
              data-testid={testId}
            >
              {status === 'copied' ? 'Copied' : copyButtonLabel}
            </button>
          </div>
        </div>
        <div
          className={`site-copy-feedback ${status !== 'idle' ? 'is-visible' : ''}`}
          aria-live="polite"
          data-testid={testId ? `${testId}-feedback` : undefined}
        >
          {status === 'copied'
            ? nextStepMessage
            : status === 'fallback'
              ? 'Clipboard unavailable — select the text above and press Ctrl+C / Cmd+C.'
              : ''}
        </div>
      </div>
    );
  }

  return (
    <div className="site-copy-block">
      <div className="site-copy-block-head">
        {label ? <span className="site-copy-label">{label}</span> : <span />}
        <div className="site-copy-actions">
          {secondaryAction ? (
            <button
              type="button"
              className="site-btn site-btn-secondary site-btn-sm"
              onClick={secondaryAction.onClick}
              data-testid={secondaryAction.testId}
            >
              {secondaryAction.label}
            </button>
          ) : null}
          <button
            type="button"
            className="site-btn site-btn-primary site-btn-sm"
            onClick={handleCopy}
            data-testid={testId}
          >
            {status === 'copied' ? 'Copied' : copyButtonLabel}
          </button>
        </div>
      </div>
      <pre className="site-copy-pre">{text}</pre>
      <div
        className={`site-copy-feedback ${status !== 'idle' ? 'is-visible' : ''}`}
        aria-live="polite"
        data-testid={testId ? `${testId}-feedback` : undefined}
      >
        {status === 'copied'
          ? nextStepMessage
          : status === 'fallback'
            ? 'Clipboard unavailable — select the text block above and press Ctrl+C / Cmd+C.'
            : ''}
      </div>
    </div>
  );
}
