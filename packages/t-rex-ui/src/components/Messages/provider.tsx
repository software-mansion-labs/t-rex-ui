import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { fetchFeed } from './client';
import { createReporter, type Reporter } from './reporter';
import { assetBaseOf } from './sanitize';
import { selectVariant, timeBucket } from './selection';
import {
  endPreview,
  hasPreviewToken,
  readVisit,
  takePreviewToken,
  visitKey,
  writeVisit,
} from './storage';
import type { Feed, FeedVariant } from './types';
import { useIsoLayoutEffect } from './use-iso-layout-effect';

const sameFeed = (a: Feed | null, b: Feed | null) =>
  JSON.stringify(a) === JSON.stringify(b);

export interface MessagesContextValue {
  feed: Feed | null;
  variant: FeedVariant | null;
  settled: boolean; // this page's feed arrived, or failed with nothing to show
  resumed: boolean; // showing the previous page's feed for now
  visit: string | null;
  reporter: Reporter | null;
  assetBase: string; // the only origin for images in custom HTML
  previewing: boolean;
}

const MessagesContext = createContext<MessagesContextValue | null>(null);

export const useMessages = (): MessagesContextValue | null =>
  useContext(MessagesContext);

export interface MessagesProviderProps {
  site: string;
  endpoint: string;
  path?: string; // including the base path; defaults to location.pathname
  basePath?: string;
  feed?: Feed; // skips fetching
  staging?: boolean; // the campaign on staging, or the live one; no stats
  children: ReactNode;
}

// Until this page's feed arrives, shows the one from the visit's previous page.
export function MessagesProvider({
  site,
  endpoint,
  path,
  basePath,
  feed: fixedFeed,
  staging = false,
  children,
}: MessagesProviderProps) {
  const [feed, setFeed] = useState<Feed | null>(fixedFeed ?? null);
  const [settled, setSettled] = useState(Boolean(fixedFeed));
  const [resumed, setResumed] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [locationPath, setLocationPath] = useState<string | null>(null);
  // One random draw per page load, and the variant chosen with it.
  const seed = useRef(Math.random());
  const chosen = useRef<string | null>(null);
  const shown = useRef(feed);
  shown.current = feed;
  // The path whose feed is shown: a failed fetch leaves the previous one.
  const [settledPath, setSettledPath] = useState<string | null>(null);

  // After hydration, as the server can't know it, but before the browser
  // paints.
  useIsoLayoutEffect(() => {
    if (fixedFeed || hasPreviewToken()) return;
    const visit = readVisit(site, path ?? window.location.pathname, basePath);
    if (!visit) return;
    // Round robin goes by the clock, so its variant isn't kept.
    if (visit.feed.strategy !== 'ROUND_ROBIN') chosen.current = visit.variant;
    setFeed(visit.feed);
    setResumed(true);
  }, []);

  useEffect(() => {
    setPreview(takePreviewToken());
    if (path !== undefined) return;
    const update = () => setLocationPath(window.location.pathname);
    update();
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, [path]);

  const currentPath = path ?? locationPath;

  useEffect(() => {
    if (fixedFeed || currentPath === null) return;
    const controller = new AbortController();
    void fetchFeed({
      endpoint,
      site,
      path: currentPath,
      preview,
      staging,
      signal: controller.signal,
    }).then((result) => {
      if (controller.signal.aborted) return;
      // An expired or revoked preview falls back to normal traffic.
      if (preview && !result) {
        endPreview();
        setPreview(null);
        return;
      }
      // Offline or timed out: the banner already shown stays, the previous
      // page's included, uncounted.
      if (!result && shown.current) return;
      // The same content keeps its identity, so nothing re-renders or is
      // measured again.
      setFeed((shown) => (sameFeed(shown, result) ? shown : result));
      setSettled(true);
      setSettledPath(currentPath);
    });
    return () => controller.abort();
  }, [endpoint, site, currentPath, preview, staging, fixedFeed]);

  const variant = useMemo(() => {
    if (!feed) return null;
    const kept = feed.variants.find(
      (candidate) => candidate.id === chosen.current
    );
    const picked =
      kept ??
      selectVariant(
        feed.variants,
        feed.strategy,
        timeBucket(Date.now(), feed.slotMinutes),
        seed.current
      );
    chosen.current = picked?.id ?? chosen.current;
    return picked;
  }, [feed]);

  useEffect(() => {
    if (!settled || !feed || fixedFeed || preview || settledPath === null)
      return;
    writeVisit(
      site,
      settledPath,
      { feed, variant: variant?.id ?? null },
      basePath
    );
  }, [settled, feed, variant, fixedFeed, preview, site, settledPath, basePath]);

  const [reporter, setReporter] = useState<Reporter | null>(null);
  useEffect(() => {
    // Not for the previous page's feed, or each banner would count twice.
    if (!variant || !settled) return;
    const created = createReporter({
      endpoint,
      site,
      variant: variant.id,
      enabled: !preview && !fixedFeed && !staging,
    });
    setReporter(created);
    return () => created.dispose();
    // A new page view (`pv`) on every path, in-app navigation too: the server
    // counts an impression once per page view, and a top bar stays mounted.
    // Only once that path's feed is in, or the previous page's banners would
    // count under it too.
  }, [
    endpoint,
    site,
    variant,
    settled,
    preview,
    staging,
    fixedFeed,
    settledPath,
  ]);

  const visit =
    fixedFeed || preview || currentPath === null
      ? null
      : visitKey(site, currentPath, basePath);

  const value = useMemo<MessagesContextValue>(
    () => ({
      feed,
      variant,
      settled,
      resumed,
      visit,
      reporter,
      assetBase: assetBaseOf(endpoint),
      previewing: Boolean(preview),
    }),
    [feed, variant, settled, resumed, visit, reporter, endpoint, preview]
  );

  return (
    <MessagesContext.Provider value={value}>
      {children}
    </MessagesContext.Provider>
  );
}
