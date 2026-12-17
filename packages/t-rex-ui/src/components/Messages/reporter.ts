// Sent as text/plain to skip the CORS preflight.

export type EventKind = 'i' | 'c' | 'd';

interface PendingEvent {
  t: EventKind;
  slot: string;
  msg: string;
}

export interface Reporter {
  report(kind: EventKind, slot: string, msgId: string): void;
  flush(): void;
  dispose(): void;
}

const MAX_BATCH = 20;
const FLUSH_DELAY_MS = 2_000;

const randomId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;

export const createReporter = (options: {
  endpoint: string;
  site: string;
  variant: string;
  enabled: boolean;
  send?: (url: string, body: string) => void;
}): Reporter => {
  const pageView = randomId();
  const url = new URL('/v1/seen', options.endpoint).href;
  const send =
    options.send ??
    ((target: string, body: string) => {
      const blob = new Blob([body], { type: 'text/plain' });
      if (!navigator.sendBeacon?.(target, blob)) {
        void fetch(target, {
          method: 'POST',
          body,
          keepalive: true,
          credentials: 'omit',
          headers: { 'Content-Type': 'text/plain' },
        }).catch(() => undefined);
      }
    });

  let pending: PendingEvent[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;

  const flush = () => {
    clearTimeout(timer);
    timer = undefined;
    while (pending.length > 0) {
      const events = pending.slice(0, MAX_BATCH);
      pending = pending.slice(MAX_BATCH);
      send(
        url,
        JSON.stringify({
          site: options.site,
          variant: options.variant,
          pv: pageView,
          events,
        })
      );
    }
  };

  const onHidden = () => {
    if (document.visibilityState === 'hidden') flush();
  };
  if (options.enabled && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', flush);
  }

  return {
    report(kind, slot, msg) {
      if (!options.enabled) return;
      pending.push({ t: kind, slot, msg });
      // Clicks usually navigate away: send them right away.
      if (kind === 'c' || pending.length >= MAX_BATCH) flush();
      else timer ??= setTimeout(flush, FLUSH_DELAY_MS);
    },
    flush,
    dispose() {
      flush();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onHidden);
        window.removeEventListener('pagehide', flush);
      }
    },
  };
};
