declare global {
  interface Window {
    clarity?: (command: string, ...args: unknown[]) => void;
  }
}

/**
 * Emits a lightweight, zero-PII custom event to Microsoft Clarity when running
 * on the public GitHub Pages site. Pure no-op on local self-hosted instances,
 * offline file:// views, and ?obs=1 broadcast overlays where Clarity is never loaded.
 */
export function trackClarityEvent(eventName: string): void {
  if (typeof window === 'undefined' || typeof window.clarity !== 'function') return;
  try {
    window.clarity('event', eventName);
  } catch {
    // Non-blocking telemetry
  }
}

export function setClarityTag(key: string, value: string): void {
  if (typeof window === 'undefined' || typeof window.clarity !== 'function') return;
  try {
    window.clarity('set', key, value);
  } catch {
    // Non-blocking telemetry
  }
}
